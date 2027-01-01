import type { MicoPerson, MicoView } from '@gamefamily/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { FIGURE_NAMES, imageOf, MICO_FIGURES } from '../../src/games/mico/figures';
import MicoScreen from '../../src/games/mico/MicoScreen';
import { MicoSettingsForm } from '../../src/games/mico/SettingsForm';
import type { GameScreenProps } from '../../src/games/types';
import { roomView } from '../helpers';

const [ana, bia, caio] = [{ id: 'ana', name: 'Ana' }, { id: 'bia', name: 'Bia' }, { id: 'caio', name: 'Caio' }];
const person = (ref: { id: string; name: string }, patch: Partial<MicoPerson> = {}): MicoPerson => ({ ...ref, connected: true, cards: 3, pairs: [], place: null, ...patch });
const micoView = (patch: Partial<MicoView> = {}): MicoView => ({
  gameId: 'mico',
  phase: 'turn',
  settings: { rounds: 3, breakSeconds: 10 },
  paused: false,
  round: 1,
  totalRounds: 3,
  stepId: 4,
  deadline: Date.now() + 15_000,
  serverNow: Date.now(),
  turn: { by: 'ana', from: 'bia' },
  hand: ['gato', 'mico', 'urso'],
  people: [person(ana), person(bia), person(caio)],
  lastDraw: null,
  leaver: null,
  loser: null,
  scores: [ana, bia, caio].map(({ id, name }) => ({ playerId: id, name, connected: true, score: 0, turnPoints: 0 })),
  ...patch,
});

function setup(view: Partial<MicoView> = {}, patch: Partial<GameScreenProps> = {}) {
  const props: GameScreenProps = {
    view: micoView(view),
    room: roomView({ status: 'playing', gameId: 'mico' }),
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
  return { props, ...render(<MicoScreen {...props} />) };
}

test('toda carta tem imagem e nome próprios', () => {
  for (const figure of MICO_FIGURES) expect(imageOf(figure), figure).toContain(`${figure}.webp`);
  expect(new Set(MICO_FIGURES.map((figure) => FIGURE_NAMES[figure])).size).toBe(20);
});

test('na sua vez, puxa uma carta só, mesmo com dois toques', async () => {
  const { props } = setup();
  expect(screen.getByText('Puxe uma carta de Bia.')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Carta 2 de Bia, fechada' }));
  await userEvent.click(screen.getByRole('button', { name: 'Carta 3 de Bia, fechada' }));
  expect(props.send).toHaveBeenCalledExactlyOnceWith({ type: 'draw', stepId: 4, card: 1 });
});

test.each<[string, Partial<MicoView>, Partial<GameScreenProps>]>([
  ['na vez de outro', { turn: { by: 'caio', from: 'bia' } }, {}],
  ['sem conexão', {}, { online: false }],
])('%s, tocar não puxa nada', async (_, view, patch) => {
  const { props } = setup(view, patch);
  await userEvent.click(screen.getByRole('button', { name: 'Carta 1 de Bia, fechada' }));
  expect(props.send).not.toHaveBeenCalled();
});

test('a própria mão aparece aberta, e dá para embaralhar antes de perder uma carta', async () => {
  const { props } = setup({ turn: { by: 'caio', from: 'ana' } });
  expect(screen.getByRole('heading', { name: 'Caio vai puxar de você' })).toBeVisible();
  const hands = screen.getAllByRole('list', { name: 'Sua mão' });
  expect(within(hands[0]!).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Gato', 'Mico', 'Urso']);
  await userEvent.click(screen.getByRole('button', { name: 'Embaralhar' }));
  expect(props.send).toHaveBeenCalledExactlyOnceWith({ type: 'shuffle' });
});

test('cada um lê a puxada do seu jeito, e quem assiste não sabe a carta', () => {
  const draw = { by: ana, from: bia, figure: 'mico' as const, paired: false, auto: false };
  const { rerender, props } = setup({ phase: 'drawn', turn: null, lastDraw: draw });
  const show = (playerId: string, lastDraw: MicoView['lastDraw']) => rerender(<MicoScreen {...props} playerId={playerId} view={micoView({ phase: 'drawn', turn: null, lastDraw })} />);
  expect(screen.getByText('Você puxou o Mico de Bia. Disfarce!')).toBeVisible();
  show('bia', draw);
  expect(screen.getByText('Ana levou o Mico. Disfarce!')).toBeVisible();
  show('caio', { ...draw, figure: null });
  expect(screen.getByText('Ana puxou de Bia e não fez par.')).toBeVisible();
  expect(screen.getByRole('img', { name: 'Carta fechada' })).toBeVisible();
  show('caio', { ...draw, figure: 'gato', paired: true });
  expect(screen.getByText('Ana puxou de Bia e fez par: Gato.')).toBeVisible();
});

test('quem se salvou e quem chegou no meio sabem por que estão sem cartas', () => {
  const { rerender, props } = setup({ hand: [], turn: { by: 'caio', from: 'bia' }, people: [person(ana, { cards: 0, place: 1 }), person(bia), person(caio)] });
  expect(screen.getByText(/Você se salvou em 1º/)).toBeVisible();
  rerender(<MicoScreen {...props} view={micoView({ hand: [], turn: { by: 'caio', from: 'bia' }, people: [person(ana, { cards: 0 }), person(bia), person(caio)] })} />);
  expect(screen.getByText(/jogue na próxima rodada/)).toBeVisible();
});

test('resultado: diz quem pagou o mico, e só o anfitrião segue adiante', async () => {
  const result: Partial<MicoView> = {
    phase: 'result',
    turn: null,
    loser: bia,
    people: [person(ana, { cards: 0, place: 2 }), person(bia, { cards: 1 }), person(caio, { cards: 0, place: 1 })],
    scores: [ana, bia, caio].map(({ id, name }, index) => ({ playerId: id, name, connected: true, score: [2, 0, 3][index]!, turnPoints: [2, 0, 3][index]! })),
  };
  const { rerender, props } = setup(result);
  expect(screen.getByRole('heading', { name: 'Bia pagou o mico!' })).toBeVisible();
  const saved = within(screen.getByRole('list', { name: 'Quem se salvou' })).getAllByRole('listitem');
  expect(saved.map((item) => item.textContent)).toEqual(['1ºCaio+3', '2ºVocê+2']);
  await userEvent.click(screen.getByRole('button', { name: 'Próxima rodada' }));
  expect(props.send).toHaveBeenCalledExactlyOnceWith({ type: 'next', stepId: 4 });
  rerender(<MicoScreen {...props} playerId="bia" view={micoView(result)} />);
  expect(screen.getByRole('heading', { name: 'Você pagou o mico!' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Próxima rodada' })).toBeNull();
});

test('pausa: só o anfitrião tem o botão, e ninguém puxa enquanto dura', async () => {
  const { rerender, props } = setup();
  await userEvent.click(screen.getByRole('button', { name: 'Pausar o jogo' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'pause', paused: true });
  const paused = micoView({ paused: true, deadline: null });
  rerender(<MicoScreen {...props} view={paused} />);
  await userEvent.click(screen.getByRole('button', { name: 'Carta 1 de Bia, fechada' }));
  await userEvent.click(screen.getByRole('button', { name: 'Continuar o jogo' }));
  expect(props.send).toHaveBeenCalledTimes(2);
  expect(props.send).toHaveBeenLastCalledWith({ type: 'pause', paused: false });
  rerender(<MicoScreen {...props} playerId="bia" view={paused} />);
  expect(screen.getByRole('heading', { name: 'Jogo pausado' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /o jogo$/ })).toBeNull();
});

test('regras: o anfitrião muda, os outros leem', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<MicoSettingsForm settings={{}} editable onChange={onChange} />);
  await userEvent.click(screen.getByRole('radio', { name: '5' }));
  expect(onChange).toHaveBeenCalledWith({ rounds: 5, breakSeconds: 10 });
  await userEvent.click(screen.getByRole('radio', { name: '30 s' }));
  expect(onChange).toHaveBeenLastCalledWith({ rounds: 3, breakSeconds: 30 });
  rerender(<MicoSettingsForm settings={{ rounds: 1 }} editable={false} onChange={onChange} />);
  expect(screen.queryByRole('radio')).toBeNull();
});
