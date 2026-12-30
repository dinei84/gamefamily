import type { StopReviewAnswer, StopView } from '@gamefamily/shared';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { StopSettingsForm } from '../../src/games/stop/SettingsForm';
import StopScreen from '../../src/games/stop/StopScreen';
import type { GameScreenProps } from '../../src/games/types';
import { roomView } from '../helpers';

const score = (playerId: string, name: string, patch = {}) => ({ playerId, name, connected: true, score: 0, turnPoints: 0, filled: 0, ...patch });
const stopView = (patch: Partial<StopView> = {}): StopView => ({
  gameId: 'stop',
  phase: 'writing',
  settings: { rounds: 3, writeSeconds: 90, categories: ['name', 'animal', 'food', 'object'] },
  round: 1,
  totalRounds: 3,
  stepId: 2,
  letter: 'B',
  deadline: Date.now() + 60_000,
  paused: false,
  serverNow: Date.now(),
  stoppedBy: null,
  answers: ['', '', '', ''],
  review: null,
  scores: [score('ana', 'Ana'), score('bia', 'Bia', { filled: 3 })],
  ...patch,
});

function setup(view: Partial<StopView> = {}, patch: Partial<GameScreenProps> = {}) {
  const props: GameScreenProps = {
    view: stopView(view),
    room: roomView({ status: 'playing', gameId: 'stop' }),
    playerId: 'ana',
    online: true,
    now: Date.now,
    send: vi.fn(() => true),
    onStream: vi.fn(() => () => {}),
    onRestart: vi.fn(),
    onBackToLobby: vi.fn(),
    onLeave: vi.fn(),
    ...patch,
  };
  const result = render(<StopScreen {...props} />);
  return { props, update: (next: Partial<StopView>, more: Partial<GameScreenProps> = {}) => result.rerender(<StopScreen {...props} {...more} view={stopView(next)} />), ...result };
}

test('escrita: STOP só libera com tudo na letra certa', async () => {
  const { props } = setup({ answers: ['Bia', 'Boi', 'Bolo', ''] });
  expect(screen.getByRole('button', { name: 'Falta 1' })).toBeDisabled();
  await userEvent.type(screen.getByLabelText(/Objeto/), 'c');
  expect(props.send).toHaveBeenLastCalledWith({ type: 'fill', round: 1, category: 3, text: 'c' });
  expect(screen.getByText('Precisa começar com B')).toBeVisible();
  await userEvent.clear(screen.getByLabelText(/Objeto/));
  await userEvent.type(screen.getByLabelText(/Objeto/), 'bola');
  await userEvent.click(screen.getByRole('button', { name: 'STOP!' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'stop', round: 1 });
});

test('escrita: Enter passa ao próximo campo e o eco do servidor não apaga o que se digita', async () => {
  const { update } = setup();
  await userEvent.type(screen.getByLabelText('Nome'), 'Beto{Enter}');
  expect(screen.getByLabelText('Animal')).toHaveFocus();
  update({ answers: ['Bet', '', '', ''] });
  expect(screen.getByLabelText('Nome')).toHaveValue('Beto');
});

test('escrita: o que se digitou sem conexão é reenviado na volta', async () => {
  const { props, update } = setup();
  update({}, { online: false });
  await userEvent.type(screen.getByLabelText('Nome'), 'Beto');
  vi.mocked(props.send).mockClear();
  update({});
  expect(props.send).toHaveBeenCalledWith({ type: 'fill', round: 1, category: 0, text: 'Beto' });
});

test('STOP de outra pessoa: aviso com o nome e campos ainda abertos', () => {
  setup({ phase: 'stopping', stoppedBy: { id: 'bia', name: 'Bia' } });
  expect(screen.getByText(/Bia pediu STOP!/)).toBeVisible();
  expect(screen.getByLabelText('Nome')).toBeEnabled();
});

const answer = (patch: Partial<StopReviewAnswer>): StopReviewAnswer => ({ playerId: 'ana', name: 'Ana', text: 'Beto', status: 'valid', points: 10, contest: null, ...patch });
const contest = { against: 1, inFavor: 0, needed: 2, voters: 3, myVote: null, closed: false, waitingFor: ['Caio', 'Duda'] };
const review = (answers: StopReviewAnswer[], voting = false): Partial<StopView> => ({ phase: 'review', answers: null, review: { category: 1, answers, voting } });

test('conferência: contesta a palavra dos outros, nunca a própria nem as que já valem zero', async () => {
  const { props } = setup(
    review([answer({}), answer({ playerId: 'bia', name: 'Bia', text: 'Bxy' }), answer({ playerId: 'caio', name: 'Caio', text: 'Gato', status: 'wrongLetter', points: 0 })]),
  );
  expect(screen.getByRole('heading', { name: 'Animal 2 de 4' })).toBeVisible();
  const buttons = screen.getAllByRole('button', { name: /Contestar/ });
  expect(buttons).toHaveLength(1);
  await userEvent.click(buttons[0]!);
  expect(props.send).toHaveBeenCalledWith({ type: 'vote', round: 1, category: 1, playerId: 'bia', accept: false });
});

test('conferência: votação com contagem, e o anfitrião espera', async () => {
  const { props } = setup(review([answer({ contest }), answer({ playerId: 'bia', name: 'Bia', contest })], true));
  expect(screen.getByRole('button', { name: 'Esperando os votos' })).toBeDisabled();
  const mine = screen.getByRole('group', { name: 'Votação sobre sua resposta' });
  expect(within(mine).queryByRole('button', { name: /vale/i })).toBeNull();
  const theirs = screen.getByRole('group', { name: 'Votação sobre a resposta de Bia' });
  expect(theirs).toHaveTextContent('1 de 2 votos para anular');
  await userEvent.click(within(theirs).getByRole('button', { name: 'Vale' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'vote', round: 1, category: 1, playerId: 'bia', accept: true });
  expect(theirs).toHaveTextContent('Faltam votar: Caio, Duda');
  await userEvent.click(within(theirs).getByRole('button', { name: /Encerrar votação/ }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'closeVote', round: 1, category: 1, playerId: 'bia' });
});

test('conferência: votação concluída mostra o resultado e libera o anfitrião', () => {
  const closed = { ...contest, closed: true, waitingFor: [] };
  setup(review([answer({ contest: { ...closed, inFavor: 2 } }), answer({ playerId: 'bia', name: 'Bia', status: 'annulled', points: 0, contest: { ...closed, against: 2, inFavor: 1 } })]));
  const mine = screen.getByRole('group', { name: 'Votação sobre sua resposta' });
  expect(mine).toHaveTextContent('Votação concluída: a palavra vale');
  expect(screen.queryByText('Sua palavra está em votação')).toBeNull();
  const theirs = screen.getByRole('group', { name: 'Votação sobre a resposta de Bia' });
  expect(theirs).toHaveTextContent('Votação concluída: palavra anulada1 vale · 2 não vale');
  expect(within(theirs).queryByRole('button')).toBeNull();
  expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
});

test('só o anfitrião encerra a votação', () => {
  setup(review([answer({ contest })], true), { playerId: 'bia' });
  expect(screen.queryByRole('button', { name: /Encerrar votação/ })).toBeNull();
});

test('pausa: o anfitrião para o relógio e dá play só depois das votações', async () => {
  const { props, update } = setup(review([answer({ contest })]));
  await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'pause', stepId: 2 });
  update({ ...review([answer({ contest })], true), paused: true, deadline: null });
  expect(screen.queryByRole('timer')).toBeNull();
  expect(screen.getByText(/Conferência pausada/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Esperando os votos' })).toBeDisabled();
  update({ ...review([answer({ contest: { ...contest, closed: true, waitingFor: [] } })]), paused: true, deadline: null });
  await userEvent.click(screen.getByRole('button', { name: /Play/ }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'next', stepId: 2 });
});

test('pausa: os demais só veem o aviso', () => {
  setup({ ...review([answer({})]), paused: true, deadline: null }, { playerId: 'bia' });
  expect(screen.getByText(/Conferência pausada/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Play|Pausar/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Convidar para a sala' })).toBeNull();
});

test('só o anfitrião continua', async () => {
  const { props, unmount } = setup(review([answer({})]));
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'next', stepId: 2 });
  unmount();
  setup(review([answer({})]), { playerId: 'bia' });
  expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
});

test('sorteio para na letra da rodada', () => {
  vi.useFakeTimers();
  try {
    setup({ phase: 'letter' });
    for (let i = 0; i < 25; i++) act(() => void vi.advanceTimersByTime(100));
    expect(screen.getByText('Letra B')).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test('fim: pódio', () => {
  setup({ phase: 'finished', deadline: null, scores: [score('ana', 'Ana', { score: 10 }), score('bia', 'Bia', { score: 40 })] });
  expect(screen.getByRole('heading', { name: 'Bia venceu!' })).toBeVisible();
});

test('configuração: categorias na ordem da lista, com mínimo de quatro', async () => {
  const onChange = vi.fn();
  const settings = { rounds: 5, writeSeconds: 90, categories: ['name', 'food', 'object', 'place'] };
  render(<StopSettingsForm settings={settings} editable onChange={onChange} />);
  expect(screen.getByRole('checkbox', { name: 'Nome' })).toBeDisabled();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Animal' }));
  expect(onChange).toHaveBeenCalledWith({ ...settings, categories: ['name', 'animal', 'food', 'object', 'place'] });
});
