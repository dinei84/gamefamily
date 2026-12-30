import type { RabiscoStream, RabiscoView } from '@gamefamily/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { rank } from '../../src/games/common/scores';
import { describeMask } from '../../src/games/rabisco/labels';
import RabiscoScreen from '../../src/games/rabisco/RabiscoScreen';
import type { GameScreenProps } from '../../src/games/types';
import { gameView, roomView, score } from '../helpers';

const word = { text: 'pão de queijo', difficulty: 'medium', category: 'Comida' } as const;

function setup(view: Partial<RabiscoView>, patch: Partial<GameScreenProps> = {}) {
  const props: GameScreenProps = {
    view: gameView(view),
    room: roomView({ status: 'playing' }),
    playerId: 'ana',
    online: true,
    now: Date.now,
    send: vi.fn(() => true),
    onStream: vi.fn((_: (event: unknown) => void) => () => {}),
    onRestart: vi.fn(),
    onBackToLobby: vi.fn(),
    onLeave: vi.fn(),
    ...patch,
  };
  const result = render(<RabiscoScreen {...props} />);
  return { props, update: (next: Partial<RabiscoView>) => result.rerender(<RabiscoScreen {...props} view={gameView(next)} />), ...result };
}

test('escolha: o desenhista marca, muda de ideia e confirma no PRONTO, uma vez só', async () => {
  const options = [
    { text: 'sol', difficulty: 'easy', category: 'Natureza' },
    word,
    { text: 'saudade', difficulty: 'hard', category: 'Sentimentos' },
  ] as RabiscoView['options'];
  const { props } = setup({ phase: 'choosing', role: 'drawer', options, mask: null });
  expect(screen.getByRole('button', { name: 'Escolha uma palavra' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: /saudade/ }));
  await userEvent.click(screen.getByRole('button', { name: /pão de queijo.*Média.*200 pts/ }));
  await userEvent.click(screen.getByRole('button', { name: 'PRONTO!' }));
  await userEvent.click(screen.getByRole('button', { name: 'PRONTO!' }));
  expect(vi.mocked(props.send).mock.calls).toEqual([[{ type: 'pick', index: 2 }], [{ type: 'pick', index: 1 }], [{ type: 'choose', index: 1 }]]);
  expect(screen.getByRole('button', { name: /sol/ })).toBeDisabled();
});

test('escolha perdida numa queda de conexão pode ser refeita', async () => {
  const options = [word, { ...word, text: 'bolo' }, { ...word, text: 'pizza' }];
  const view = gameView({ phase: 'choosing', role: 'drawer', options, mask: null });
  const { props, rerender } = setup(view);
  await userEvent.click(screen.getByRole('button', { name: /bolo/ }));
  await userEvent.click(screen.getByRole('button', { name: 'PRONTO!' }));
  rerender(<RabiscoScreen {...props} view={view} online={false} />);
  rerender(<RabiscoScreen {...props} view={view} />);
  await userEvent.click(screen.getByRole('button', { name: /pizza/ }));
  await userEvent.click(screen.getByRole('button', { name: 'PRONTO!' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'choose', index: 2 });
});

test('placar aberto no fim da partida não reabre na seguinte', async () => {
  const { update } = setup({});
  await userEvent.click(screen.getByRole('button', { name: 'Ver placar e opções' }));
  expect(screen.getByRole('dialog')).toBeVisible();
  update({ phase: 'finished', deadline: null });
  update({ turnId: 2 });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('escolha: os demais sabem quem está escolhendo', () => {
  setup({ phase: 'choosing', mask: null });
  expect(screen.getByRole('heading', { name: 'Bia está escolhendo a palavra' })).toBeVisible();
  expect(screen.getByText('Sortido')).toBeVisible();
});

test('adivinhador: máscara, categoria e palpite que mantém o foco', async () => {
  const { props } = setup({});
  expect(screen.getByRole('img', { name: 'Palavras com 4, 2 e 4 letras' })).toBeInTheDocument();
  expect(screen.getByText('Comidas')).toBeVisible();
  const field = screen.getByLabelText('Seu palpite');
  await userEvent.type(field, ' bolo ');
  await userEvent.click(screen.getByRole('button', { name: 'Enviar palpite' }));
  expect(props.send).toHaveBeenCalledWith({ type: 'guess', turnId: 1, text: 'bolo' });
  expect(field).toHaveValue('');
  expect(field).toHaveFocus();
});

test('palpite que não pôde ser enviado continua no campo', async () => {
  setup({}, { send: () => false });
  await userEvent.type(screen.getByLabelText('Seu palpite'), 'bolo{Enter}');
  expect(screen.getByLabelText('Seu palpite')).toHaveValue('bolo');
});

test('feedback do palpite', () => {
  const { update } = setup({ lastGuess: { id: 1, result: 'wrong' } });
  expect(screen.getByText(/Ainda não/)).toBeVisible();
  update({ lastGuess: { id: 2, result: 'close' } });
  expect(screen.getByText(/Quase/)).toBeVisible();
});

test('quem acertou não palpita mais, e a tela não mostra a palavra aos vizinhos', () => {
  setup({ scores: [score({ playerId: 'ana', guessed: true, turnPoints: 180 }), score({ playerId: 'bia' })] });
  expect(screen.getByRole('img', { name: 'Palavras com 4, 2 e 4 letras' })).toBeInTheDocument();
  expect(screen.getByText('Você acertou! +180. Agora é só assistir.')).toBeVisible();
  expect(screen.queryByLabelText('Seu palpite')).toBeNull();
});

test('equipe adversária assiste e sabe por quê', () => {
  setup({
    role: 'watcher',
    teamScores: { A: 0, B: 10 },
    scores: [score({ playerId: 'ana', team: 'A' }), score({ playerId: 'bia', team: 'B' })],
  });
  expect(screen.getByText('Vez da equipe B: só ela dá palpites agora.')).toBeVisible();
  expect(screen.queryByLabelText('Seu palpite')).toBeNull();
});

const pointer = (canvas: Element, type: string, x: number, y: number, pointerId = 1) =>
  fireEvent(canvas, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }), { pointerId }));

function drawerCanvas(container: HTMLElement) {
  const canvas = container.querySelectorAll('canvas')[1]!;
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 100 }) as DOMRect;
  return canvas;
}

test('desenhista: traço em coordenadas lógicas com a ferramenta escolhida, ignorando o segundo dedo', async () => {
  const { container, props } = setup({ role: 'drawer', word, mask: null });
  expect(screen.getByText('pão de queijo')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Vermelho' }));
  await userEvent.click(screen.getByRole('button', { name: 'Ponta grossa' }));
  const canvas = drawerCanvas(container);
  pointer(canvas, 'pointerdown', 10, 20);
  pointer(canvas, 'pointerdown', 90, 90, 2);
  pointer(canvas, 'pointermove', 60, 70);
  pointer(canvas, 'pointermove', 95, 95, 2);
  pointer(canvas, 'pointermove', 500, 70);
  pointer(canvas, 'pointerup', 500, 70);
  expect(props.send).toHaveBeenCalledExactlyOnceWith({
    type: 'draw',
    turnId: 1,
    ops: [['b', 2, 2, 0, 0], ['p', [500, 500, 1000, 500]]],
  });
});

test('desenhista sem conexão não risca', () => {
  const { container, props } = setup({ role: 'drawer', word, mask: null }, { online: false });
  const canvas = drawerCanvas(container);
  pointer(canvas, 'pointerdown', 50, 50);
  pointer(canvas, 'pointerup', 50, 50);
  expect(props.send).not.toHaveBeenCalled();
});

test('desfazer age no desenho recebido do servidor; limpar pede confirmação', async () => {
  let push!: (event: RabiscoStream) => void;
  const { props } = setup(
    { role: 'drawer', word, mask: null },
    { onStream: (listener) => ((push = listener), () => {}) },
  );
  push({ type: 'sync', turnId: 1, ops: [['b', 0, 0, 1, 1], ['b', 0, 0, 2, 2]] });
  await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'draw', turnId: 1, ops: [['u']] });
  await userEvent.click(screen.getByRole('button', { name: 'Limpar tudo' }));
  expect(props.send).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: 'Limpar?' }));
  expect(props.send).toHaveBeenLastCalledWith({ type: 'draw', turnId: 1, ops: [['c']] });
});

test('revelação: palavra e pontos do turno', () => {
  setup({
    phase: 'reveal',
    word,
    scores: [score({ playerId: 'ana', guessed: true, turnPoints: 150 }), score({ playerId: 'bia', name: 'Bia', turnPoints: 100 })],
  });
  expect(screen.getByText('pão de queijo')).toBeVisible();
  const gains = screen.getByRole('list', { name: 'Pontos do turno' });
  expect(within(gains).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Você+150', 'Bia desenhou+100']);
});

const hit = (id: number, playerId: string, name: string) => ({ id, playerId, name, kind: 'correct', points: 100 }) as const;

test('acerto dispara a comemoração com o nome, junta acertos seguidos e some sozinha', () => {
  vi.useFakeTimers();
  try {
    const { container, update } = setup({ feed: [hit(1, 'caio', 'Caio')] });
    const banner = () => container.querySelector('.celebration__banner')?.textContent;
    expect(banner()).toBeUndefined(); // acerto antigo, de antes de abrir a tela
    const feed = [hit(1, 'caio', 'Caio'), hit(2, 'duda', 'Duda')];
    update({ feed });
    expect(banner()).toContain('Duda acertou!');
    update({ phase: 'reveal', word, feed: [...feed, hit(3, 'ana', 'Ana')] });
    expect(banner()).toContain('Você e Duda acertaram!');
    act(() => void vi.advanceTimersByTime(5000));
    expect(banner()).toBeUndefined();
    update({ turnId: 2, feed: [{ id: 4, playerId: 'duda', name: 'Duda', kind: 'guess', text: 'bolo' }] });
    expect(banner()).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

test('revelação: só o anfitrião pode continuar antes do tempo', async () => {
  const { props, unmount } = setup({ phase: 'reveal', word });
  await userEvent.click(screen.getByRole('button', { name: 'Continuar agora' }));
  expect(props.send).toHaveBeenCalledExactlyOnceWith({ type: 'next', turnId: 1 });
  unmount();
  setup({ phase: 'reveal', word }, { playerId: 'bia' });
  expect(screen.queryByRole('button', { name: 'Continuar agora' })).toBeNull();
});

test('placar ao vivo: do líder para o último, durante o desenho', () => {
  setup({ scores: [score({ playerId: 'ana', name: 'Ana', score: 50 }), score({ playerId: 'bia', name: 'Bia', score: 90 })] });
  const live = screen.getByRole('list', { name: 'Placar ao vivo' });
  expect(within(live).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1º Bia✏️ 90', '2º Ana 50']);
});

test('anúncio de quem desenha: some sozinho, volta na vez seguinte e não aparece para o desenhista', () => {
  vi.useFakeTimers();
  try {
    const { container, update, unmount } = setup({});
    const card = () => container.querySelector('.drawer-notice__card')?.textContent;
    expect(card()).toContain('Bia está desenhando!Tema: Comidas');
    act(() => void vi.advanceTimersByTime(2500));
    expect(card()).toBeUndefined();
    update({ turnId: 2, drawer: { id: 'caio', name: 'Caio', team: 'A' } });
    expect(card()).toContain('Caio está desenhando!');
    unmount();
    const { container: drawer } = setup({ role: 'drawer', word, mask: null });
    expect(drawer.querySelector('.drawer-notice__card')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test('desenhista vê o prazo para começar e o que está perdendo', () => {
  const drawer = { role: 'drawer', word, mask: null } as const;
  const { update } = setup({ ...drawer, startBy: 10_000 }, { now: () => 3500 });
  expect(screen.getByText('Comece em 7 s')).toBeVisible();
  update({ ...drawer, startBy: -2000 });
  expect(screen.getByText('Demorou: −20!')).toBeVisible();
  update({ ...drawer, startBy: null, latePenalty: 20 });
  expect(screen.queryByText(/Demorou/)).toBeNull();
});

test('ajuda explica as regras desta partida', async () => {
  setup({ settings: { mode: 'teams', theme: 'Animais', rounds: 2, drawSeconds: 120 } });
  await userEvent.click(screen.getByRole('button', { name: 'Como se joga' }));
  const dialog = screen.getByRole('dialog', { name: 'Como se joga' });
  expect(within(dialog).getByText('Animais')).toBeVisible();
  expect(within(dialog).getByText(/120 segundos/)).toBeVisible();
  expect(within(dialog).getByText(/os pontos vão para a equipe/)).toBeVisible();
});

test('revelação mostra a perda por demora', () => {
  setup({ phase: 'reveal', word, latePenalty: 50, scores: [score({ playerId: 'ana' }), score({ playerId: 'bia', name: 'Bia', turnPoints: -50 })] });
  expect(screen.getByText('Ninguém acertou desta vez.')).toBeVisible();
  expect(within(screen.getByRole('list', { name: 'Pontos do turno' })).getByRole('listitem')).toHaveTextContent('Bia desenhou (−50 por demorar)−50');
});

test('revelação sem acertos', () => {
  setup({ phase: 'reveal', word });
  expect(screen.getByText('Ninguém acertou desta vez.')).toBeVisible();
});

const finalScores = [score({ playerId: 'ana', name: 'Ana', score: 300 }), score({ playerId: 'bia', name: 'Bia', score: 500 })];

test('fim: vencedor e ações do anfitrião', async () => {
  const { props } = setup({ phase: 'finished', drawer: null, deadline: null, scores: finalScores });
  expect(screen.getByRole('heading', { name: 'Bia venceu!' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Jogar de novo' }));
  await userEvent.click(screen.getByRole('button', { name: 'Escolher outro jogo' }));
  expect(props.onRestart).toHaveBeenCalledOnce();
  expect(props.onBackToLobby).toHaveBeenCalledOnce();
});

test('fim: convidado espera o anfitrião; empate por equipes', () => {
  setup({ phase: 'finished', drawer: null, deadline: null, scores: finalScores, teamScores: { A: 300, B: 300 } }, { playerId: 'bia' });
  expect(screen.getByRole('heading', { name: 'Empate entre Equipe A e Equipe B!' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Jogar de novo' })).toBeNull();
});

test('contagem usa o relógio do servidor', () => {
  setup({ deadline: 100_000 }, { now: () => 55_500 });
  expect(screen.getByRole('timer', { name: 'Tempo restante: 45 segundos' })).toBeInTheDocument();
});

test('placar abre a qualquer momento e permite encerrar', async () => {
  const { props } = setup({ role: 'drawer', word, mask: null });
  await userEvent.click(screen.getByRole('button', { name: 'Ver placar e opções' }));
  const dialog = screen.getByRole('dialog', { name: 'Placar' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Encerrar partida' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Encerrar para todos?' }));
  expect(props.onBackToLobby).toHaveBeenCalledOnce();
});

test('empatados dividem a posição', () => {
  const ranked = rank([score({ playerId: 'a', score: 5 }), score({ playerId: 'b', score: 9 }), score({ playerId: 'c', score: 9 }), score({ playerId: 'd', score: 1 })]);
  expect(ranked.map((r) => [r.playerId, r.position])).toEqual([['b', 1], ['c', 1], ['a', 3], ['d', 4]]);
});

test('descrição da máscara', () => {
  expect(describeMask('______')).toBe('Palavra com 6 letras');
  expect(describeMask('______-_____')).toBe('Palavras com 6 e 5 letras');
});
