import type { SemfioPage, SemfioView } from '@gamefamily/shared';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import SemfioScreen from '../../src/games/semfio/SemfioScreen';
import { SemfioSettingsForm } from '../../src/games/semfio/SettingsForm';
import type { GameScreenProps } from '../../src/games/types';
import { roomView } from '../helpers';

const score = (playerId: string, name: string) => ({ playerId, name, connected: true, score: 0, turnPoints: 0 });
const view = (patch: Partial<SemfioView> = {}): SemfioView => ({
  gameId: 'semfio',
  phase: 'phrase',
  settings: { drawSeconds: 90, rounds: 1 },
  round: 1,
  totalRounds: 1,
  stepId: 4,
  deadline: Date.now() + 60_000,
  serverNow: Date.now(),
  page: 0,
  totalPages: 3,
  task: { given: null, text: '', ready: false },
  waitingFor: ['Ana', 'Bia'],
  book: null,
  scores: [score('ana', 'Ana'), score('bia', 'Bia'), score('caio', 'Caio')],
  ...patch,
});

function setup(patch: Partial<SemfioView> = {}, more: Partial<GameScreenProps> = {}) {
  let listener: (event: unknown) => void = () => {};
  const props: GameScreenProps = {
    view: view(patch),
    room: roomView({ status: 'playing', gameId: 'semfio' }),
    playerId: 'ana',
    online: true,
    now: Date.now,
    send: vi.fn(() => true),
    onStream: vi.fn((next) => {
      listener = next;
      return () => {};
    }),
    onRestart: vi.fn(),
    onBackToLobby: vi.fn(),
    onLeave: vi.fn(),
    ...more,
  };
  const result = render(<SemfioScreen {...props} />);
  return {
    props,
    ...result,
    stream: (event: unknown) => act(() => listener(event)),
    update: (next: Partial<SemfioView>, again: Partial<GameScreenProps> = {}) => result.rerender(<SemfioScreen {...props} {...again} view={view(next)} />),
  };
}

test('frase: cada tecla vai ao servidor e Enter termina', async () => {
  const { props } = setup();
  expect(screen.getByRole('button', { name: 'Pronto' })).toBeDisabled();
  await userEvent.type(screen.getByLabelText(/Quanto mais maluca/), 'oi{Enter}');
  expect(props.send).toHaveBeenCalledWith({ type: 'write', stepId: 4, text: 'o' });
  expect(props.send).toHaveBeenCalledWith({ type: 'write', stepId: 4, text: 'oi' });
  expect(props.send).toHaveBeenLastCalledWith({ type: 'ready', stepId: 4, ready: true });
});

test('sortear preenche o campo; sugestão de outra etapa é ignorada', async () => {
  const { props, stream } = setup();
  await userEvent.click(screen.getByRole('button', { name: 'Sortear' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'suggest', stepId: 4 });
  stream({ type: 'suggestion', stepId: 3, text: 'antiga' });
  expect(screen.getByLabelText(/Quanto mais maluca/)).toHaveValue('');
  stream({ type: 'suggestion', stepId: 4, text: 'um pinguim' });
  expect(screen.getByLabelText(/Quanto mais maluca/)).toHaveValue('um pinguim');
  expect(screen.getByRole('button', { name: 'Pronto' })).toBeEnabled();
});

test('o que se digitou sem conexão é reenviado na volta', async () => {
  const { props, update } = setup();
  update({}, { online: false });
  await userEvent.type(screen.getByLabelText(/Quanto mais maluca/), 'oi');
  vi.mocked(props.send).mockClear();
  update({});
  expect(props.send).toHaveBeenCalledWith({ type: 'write', stepId: 4, text: 'oi' });
});

test('desenho: mostra a frase, avisa se a folha está vazia e termina com traços', async () => {
  const { props, stream } = setup({ phase: 'drawing', page: 1, task: { given: { text: 'um pinguim' }, text: '', ready: false } });
  expect(screen.getByRole('heading', { name: /um pinguim/ })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }));
  expect(props.send).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Desenhe alguma coisa primeiro.');
  stream({ type: 'sync', turnId: 4, ops: [['b', 0, 1, 5, 5]] });
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'ready', stepId: 4, ready: true });
});

test('pronto: some o estojo, mostra quem falta e deixa voltar', async () => {
  const { props } = setup({ phase: 'drawing', page: 1, task: { given: { text: 'x' }, text: '', ready: true }, waitingFor: ['Bia'] });
  expect(screen.queryByRole('toolbar')).toBeNull();
  expect(screen.getByText('Falta terminar: Bia')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Mexer mais um pouco' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'ready', stepId: 4, ready: false });
});

test('descrição: desenho recebido, ou convite para inventar; sem sortear', () => {
  const { unmount } = setup({ phase: 'describing', page: 2, task: { given: { drawing: '1-0-1', author: 'Bia' }, text: '', ready: false } });
  expect(screen.getByRole('img', { name: 'Desenho que você recebeu' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sortear' })).toBeNull();
  unmount();
  setup({ phase: 'describing', page: 2, task: { given: { drawing: null, author: 'Bia' }, text: '', ready: false } });
  expect(screen.getByText('Bia não desenhou. Invente o que era!')).toBeVisible();
});

const person = (id: string) => ({ id, name: id[0]!.toUpperCase() + id.slice(1) });
const pages: SemfioPage[] = [
  { author: person('ana'), kind: 'text', text: 'um pinguim', drawing: null, fromGame: false, votes: null },
  { author: person('bia'), kind: 'drawing', text: null, drawing: '1-0-1', fromGame: false, votes: null },
  { author: person('caio'), kind: 'text', text: 'uma garrafa brava', drawing: null, fromGame: false, votes: null },
];
const book = { index: 0, count: 3, owner: 'Ana', pages, myVote: null, canVote: true };

test('apresentação: página atual com a anterior, e só o anfitrião passa', async () => {
  const showing: Partial<SemfioView> = { phase: 'showing', deadline: null, task: null, page: 1, waitingFor: [], book: { ...book, pages: pages.slice(0, 2) } };
  const { props, unmount } = setup(showing);
  expect(screen.getByRole('heading', { name: 'Bia desenhou' })).toBeVisible();
  expect(within(screen.getByRole('group', { name: 'Página anterior' })).getByText('um pinguim')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'next', stepId: 4 });
  unmount();
  setup(showing, { playerId: 'bia' });
  expect(screen.queryByRole('button', { name: 'Próxima página' })).toBeNull();
});

test('votação: não oferece as próprias, nem sorteadas, nem em branco', async () => {
  const more: SemfioPage[] = [...pages, { ...pages[1]!, drawing: null }, { ...pages[2]!, fromGame: true }];
  const { props } = setup({ phase: 'voting', deadline: null, task: null, page: 4, waitingFor: ['Ana'], book: { ...book, pages: more } });
  const options = within(screen.getByRole('list', { name: 'Votação' })).getAllByRole('button');
  expect(options.map((option) => option.getAttribute('aria-label'))).toEqual(['Votar: Bia desenhou', 'Votar: Caio escreveu, uma garrafa brava']);
  await userEvent.click(options[1]!);
  expect(props.send).toHaveBeenCalledWith({ type: 'vote', stepId: 4, page: 2 });
  expect(screen.getByText('Falta votar: Ana')).toBeVisible();
});

test('resultado: votos, pontos e o próximo caderno', () => {
  const counted = pages.map((page, i) => ({ ...page, votes: [0, 2, 1][i]! }));
  const { update } = setup({ phase: 'tally', deadline: null, task: null, page: 2, waitingFor: [], book: { ...book, pages: counted } });
  expect(screen.getByText('2 votos · +20')).toBeVisible();
  expect(screen.getByText('1 voto · +10')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Próximo caderno' })).toBeEnabled();
  update({ phase: 'tally', deadline: null, task: null, page: 2, waitingFor: [], book: { ...book, index: 2, pages: counted } });
  expect(screen.getByRole('button', { name: 'Ver o pódio' })).toBeEnabled();
});

test('quem chegou no meio espera', () => {
  setup({ task: null }, { playerId: 'duda' });
  expect(screen.getByText('Os cadernos estão passando…')).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
});

test('configuração: tempo e rodadas', async () => {
  const onChange = vi.fn();
  render(<SemfioSettingsForm settings={{ drawSeconds: 90, rounds: 1 }} editable onChange={onChange} />);
  await userEvent.click(screen.getByRole('radio', { name: '120 s' }));
  expect(onChange).toHaveBeenCalledWith({ drawSeconds: 120, rounds: 1 });
});
