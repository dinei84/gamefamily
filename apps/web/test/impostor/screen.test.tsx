import type { ImpostorView } from '@gamefamily/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import ImpostorScreen from '../../src/games/impostor/ImpostorScreen';
import { ImpostorSettingsForm } from '../../src/games/impostor/SettingsForm';
import type { GameScreenProps } from '../../src/games/types';
import { roomView } from '../helpers';

const person = (id: string, name: string) => ({ id, name, connected: true });
const score = (playerId: string, name: string, turnPoints = 0) => ({ playerId, name, connected: true, score: turnPoints, turnPoints });
const [ana, bia, caio] = [person('ana', 'Ana'), person('bia', 'Bia'), person('caio', 'Caio')];

const impostorView = (patch: Partial<ImpostorView> = {}): ImpostorView => ({
  gameId: 'impostor',
  phase: 'secret',
  settings: { theme: 'Sortido', rounds: 5, laps: 2 },
  round: 1,
  totalRounds: 5,
  stepId: 7,
  deadline: Date.now() + 30_000,
  paused: false,
  serverNow: Date.now(),
  theme: 'Animais',
  role: 'innocent',
  word: 'girafa',
  restarted: null,
  people: [ana, bia, caio],
  speaker: null,
  lap: 1,
  waitingFor: ['ana', 'bia'],
  myVote: null,
  outcome: null,
  scores: [score('ana', 'Ana'), score('bia', 'Bia'), score('caio', 'Caio')],
  ...patch,
});

function setup(view: Partial<ImpostorView> = {}, patch: Partial<GameScreenProps> = {}) {
  const props: GameScreenProps = {
    view: impostorView(view),
    room: roomView({ status: 'playing', gameId: 'impostor' }),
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
  return { props, ...render(<ImpostorScreen {...props} />) };
}

test('carta: a palavra só existe na página enquanto se segura, e "Já vi" exige ter olhado', async () => {
  const { props } = setup();
  const card = screen.getByRole('button', { name: 'Segure para ver sua carta' });
  expect(screen.queryByText('girafa')).toBeNull();
  expect(screen.getByRole('button', { name: 'Já vi' })).toBeDisabled();
  fireEvent.pointerDown(card);
  expect(screen.getByText('girafa')).toBeVisible();
  fireEvent.pointerUp(window);
  expect(screen.queryByText('girafa')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Já vi' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'seen', stepId: 7 });
  expect(screen.getByText('Faltam ver a carta: Ana e Bia')).toBeVisible();
});

test('carta fechada: a tela do impostor é igual à dos outros', () => {
  const clues: Partial<ImpostorView> = { phase: 'clues', speaker: bia, waitingFor: [], deadline: null };
  const innocent = setup(clues);
  const html = innocent.container.innerHTML;
  innocent.unmount();
  const impostor = setup({ ...clues, role: 'impostor', word: null });
  expect(impostor.container.innerHTML).toBe(html);
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Segure para ver sua carta' }));
  expect(screen.getByText('Você é o impostor')).toBeVisible();
});

test('carta: funciona pelo teclado', () => {
  setup();
  const card = screen.getByRole('button', { name: 'Segure para ver sua carta' });
  fireEvent.keyDown(card, { key: ' ' });
  expect(screen.getByText('girafa')).toBeVisible();
  fireEvent.keyUp(card, { key: ' ' });
  expect(screen.queryByText('girafa')).toBeNull();
});

test('dicas: quem fala encerra a própria vez; o anfitrião pula a dos outros', async () => {
  const { props, unmount } = setup({ phase: 'clues', speaker: ana, waitingFor: [] });
  expect(screen.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Já falei' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'spoke', stepId: 7 });
  unmount();
  const other = setup({ phase: 'clues', speaker: bia, waitingFor: [] });
  await userEvent.click(screen.getByRole('button', { name: 'Pular a vez de Bia' }));
  expect(other.props.send).toHaveBeenLastCalledWith({ type: 'next', stepId: 7 });
  other.unmount();
  setup({ phase: 'clues', speaker: bia, waitingFor: [] }, { playerId: 'caio' });
  expect(screen.queryByRole('button', { name: /Pular|Já falei/ })).toBeNull();
});

test('discussão: só o anfitrião pausa e chama a votação', async () => {
  const { props, unmount } = setup({ phase: 'discussion', waitingFor: [] });
  await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'pause', stepId: 7 });
  await userEvent.click(screen.getByRole('button', { name: 'Ir para a votação' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'next', stepId: 7 });
  unmount();
  setup({ phase: 'discussion', paused: true, deadline: null, waitingFor: [] }, { playerId: 'bia' });
  expect(screen.getByText(/Discussão pausada/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Pausar|votação/ })).toBeNull();
});

test('votação: todos menos eu, com o meu voto marcado; encerrar pede confirmação', async () => {
  const { props } = setup({ phase: 'voting', deadline: null, myVote: 'bia', waitingFor: ['caio'] });
  const ballot = screen.getByRole('list', { name: 'Votação' });
  expect(within(ballot).getAllByRole('button').map((button) => button.textContent)).toEqual(['Bia', 'Caio']);
  expect(within(ballot).getByRole('button', { name: 'Bia' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(within(ballot).getByRole('button', { name: 'Caio' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'vote', stepId: 7, playerId: 'caio' });
  expect(screen.getByText('Falta votar: Caio')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Encerrar votação' }));
  expect(props.send).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: 'Encerrar sem esperar?' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'next', stepId: 7 });
});

const outcome = { impostor: { id: 'ana', name: 'Ana' }, caught: true, votes: [{ voter: bia, target: ana }, { voter: caio, target: ana }, { voter: ana, target: bia }], guess: null };

test('última chance: só o impostor pego digita', async () => {
  const { props, unmount } = setup({ phase: 'lastChance', role: 'impostor', word: null, outcome, waitingFor: [] });
  await userEvent.type(screen.getByLabelText(/Qual era a palavra/), 'zebra{Enter}');
  expect(props.send).toHaveBeenCalledWith({ type: 'guess', stepId: 7, text: 'zebra' });
  unmount();
  setup({ phase: 'lastChance', outcome, waitingFor: [] }, { playerId: 'bia' });
  expect(screen.getByRole('heading', { name: 'Era Ana!' })).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByText('girafa')).toBeNull();
});

test('resultado: palavra, palpite, votos e pontos', () => {
  setup(
    { phase: 'result', outcome: { ...outcome, guess: { text: 'zebra', correct: false } }, waitingFor: [], scores: [score('ana', 'Ana'), score('bia', 'Bia', 20), score('caio', 'Caio', 20)] },
    { playerId: 'bia' },
  );
  expect(screen.getByText('girafa')).toBeVisible();
  expect(screen.getByText(/Palpite: “zebra”. Errou!/)).toBeVisible();
  expect(within(screen.getByRole('list', { name: 'Votos' })).getAllByRole('listitem')[0]).toHaveTextContent('Ana · 2Bia e Caio');
  expect(screen.getByRole('list', { name: 'Pontos da rodada' })).toHaveTextContent('Bia +20Caio +20');
  expect(screen.queryByRole('button', { name: 'Próxima rodada' })).toBeNull();
});

test('quem chegou no meio só assiste', () => {
  setup({ role: 'watcher', word: null }, { playerId: 'duda' });
  expect(screen.getByText(/jogue na próxima rodada/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /Segure|Já vi/ })).toBeNull();
});

test('configuração: tema, rodadas e voltas', async () => {
  const onChange = vi.fn();
  const settings = { theme: 'Sortido', rounds: 5, laps: 2 };
  render(<ImpostorSettingsForm settings={settings} editable onChange={onChange} />);
  await userEvent.click(screen.getByRole('radio', { name: 'Animais' }));
  expect(onChange).toHaveBeenCalledWith({ ...settings, theme: 'Animais' });
});
