import { ANY_THEME, memoriaFiguresOf, type MemoriaView } from '@gamefamily/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { FIGURE_NAMES, imageOf } from '../../src/games/memoria/figures';
import MemoriaScreen from '../../src/games/memoria/MemoriaScreen';
import { MemoriaSettingsForm } from '../../src/games/memoria/SettingsForm';
import type { GameScreenProps } from '../../src/games/types';
import { roomView } from '../helpers';

const [ana, bia] = [{ id: 'ana', name: 'Ana' }, { id: 'bia', name: 'Bia' }];
const closed = { figure: null, owner: null };
const memoriaView = (patch: Partial<MemoriaView> = {}): MemoriaView => ({
  gameId: 'memoria',
  phase: 'turn',
  settings: { theme: 'Sortido', pairs: 6, turnSeconds: 20 },
  stepId: 4,
  deadline: Date.now() + 20_000,
  serverNow: Date.now(),
  turn: { ...ana, connected: true },
  cards: Array(12).fill(closed),
  flipped: [],
  found: null,
  scores: [ana, bia].map(({ id, name }) => ({ playerId: id, name, connected: true, score: 0, turnPoints: 0 })),
  ...patch,
});

function setup(view: Partial<MemoriaView> = {}, patch: Partial<GameScreenProps> = {}) {
  const props: GameScreenProps = {
    view: memoriaView(view),
    room: roomView({ status: 'playing', gameId: 'memoria' }),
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
  return { props, ...render(<MemoriaScreen {...props} />) };
}
const cards = (patch: Record<number, MemoriaView['cards'][number]>) => Array.from({ length: 12 }, (_, index) => patch[index] ?? closed);

test('toda figura tem imagem e nome próprios', () => {
  const figures = memoriaFiguresOf(ANY_THEME);
  for (const figure of figures) expect(imageOf(figure), figure).toContain(`${figure}.webp`);
  expect(new Set(figures.map((figure) => FIGURE_NAMES[figure])).size).toBe(figures.length);
});

test('na sua vez, tocar numa carta fechada a vira; numa aberta, não', async () => {
  const { props } = setup({ cards: cards({ 2: { figure: 'coracao', owner: null } }), flipped: [2] });
  expect(screen.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Carta 3: Coração' }));
  expect(props.send).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Carta 5, fechada' }));
  expect(props.send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', stepId: 4, card: 4 });
});

test.each<[string, Partial<MemoriaView>, Partial<GameScreenProps>]>([
  ['na vez de outro', { turn: { ...bia, connected: true } }, {}],
  ['com as cartas erradas à vista', { phase: 'reveal' }, {}],
  ['sem conexão', {}, { online: false }],
])('%s, tocar não faz nada', async (_, view, patch) => {
  const { props } = setup(view, patch);
  await userEvent.click(screen.getByRole('button', { name: 'Carta 1, fechada' }));
  expect(props.send).not.toHaveBeenCalled();
});

test('par achado fica com o nome de quem achou, e a tela diz que ele joga de novo', () => {
  const star = { figure: 'estrela' as const, owner: bia };
  setup({ turn: { ...bia, connected: true }, found: 'estrela', cards: cards({ 0: star, 7: star }) });
  expect(screen.getByRole('heading', { name: 'Par de Bia!' })).toBeVisible();
  expect(screen.getByText('Pares 1/6')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Carta 8: Estrela, par de Bia' })).toHaveTextContent('Bia');
});

test('erro, último par e queda de conexão são explicados', () => {
  const { rerender, props } = setup({ phase: 'reveal' });
  const show = (view: Partial<MemoriaView>) => rerender(<MemoriaScreen {...props} view={memoriaView(view)} />);
  expect(screen.getByRole('heading', { name: 'Não é par' })).toBeVisible();
  show({ phase: 'reveal', found: 'bau' });
  expect(screen.getByText('Você achou: Baú')).toBeVisible();
  show({ turn: { ...bia, connected: false } });
  expect(screen.getByText(/Sem conexão/)).toBeVisible();
});

test('pódio no fim', () => {
  setup({ phase: 'finished', deadline: null, scores: [{ playerId: 'ana', name: 'Ana', connected: true, score: 4, turnPoints: 0 }, { playerId: 'bia', name: 'Bia', connected: true, score: 2, turnPoints: 0 }] });
  expect(screen.getByRole('heading', { name: 'Ana venceu!' })).toBeVisible();
});

test('regras: o anfitrião muda, os outros leem', async () => {
  const onChange = vi.fn();
  const { rerender } = render(<MemoriaSettingsForm settings={{}} editable onChange={onChange} />);
  await userEvent.click(screen.getByRole('radio', { name: '15' }));
  expect(onChange).toHaveBeenCalledWith({ theme: 'Sortido', pairs: 15, turnSeconds: 20 });
  await userEvent.click(screen.getByRole('radio', { name: 'Diversos' }));
  expect(onChange).toHaveBeenLastCalledWith({ theme: 'Diversos', pairs: 10, turnSeconds: 20 });
  rerender(<MemoriaSettingsForm settings={{ theme: 'Games', pairs: 20 }} editable={false} onChange={onChange} />);
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText('Games')).toBeVisible();
  expect(screen.getByText('20', { exact: true })).toBeVisible();
});
