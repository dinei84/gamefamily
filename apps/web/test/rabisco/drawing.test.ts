import { DRAW_BATCH_MS, MAX_BATCH_OPS, MAX_POINTS_PER_OP, PLAYOUT_DELAY_MS, rabiscoActionSchema, type DrawOp } from '@gamefamily/shared';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DrawBatcher } from '../../src/games/rabisco/drawing/batcher';
import { DrawingController } from '../../src/games/rabisco/drawing/controller';
import { DrawingModel } from '../../src/games/rabisco/drawing/model';
import { PlayoutQueue } from '../../src/games/rabisco/drawing/playout';
import { StrokeRenderer } from '../../src/games/rabisco/drawing/renderer';

const begin = (x = 0, y = 0): DrawOp => ['b', 0, 1, x, y];

describe('modelo', () => {
  test('begin, points, undo e clear', () => {
    const model = new DrawingModel();
    model.apply([begin(1, 2), ['p', [3, 4]], ['p', [5, 6]], begin(9, 9)]);
    expect(model.strokes.map((s) => s.points)).toEqual([[1, 2, 3, 4, 5, 6], [9, 9]]);
    model.apply([['u']]);
    expect(model.strokes).toHaveLength(1);
    model.apply([['c']]);
    expect(model.strokes).toEqual([]);
  });

  test('pontos órfãos depois de desfazer não emendam no traço anterior', () => {
    const model = new DrawingModel();
    model.apply([begin(1, 1), begin(2, 2), ['u'], ['p', [3, 3]]]);
    expect(model.strokes.map((s) => s.points)).toEqual([[1, 1]]);
  });
});

describe('lotes', () => {
  beforeEach(() => void vi.useFakeTimers());

  test('envia em ordem uma vez por intervalo, juntando pontos', () => {
    const send = vi.fn();
    const batcher = new DrawBatcher(send);
    batcher.push(begin());
    batcher.addPoint(1, 1);
    batcher.addPoint(2, 2);
    vi.advanceTimersByTime(DRAW_BATCH_MS - 1);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    batcher.addPoint(3, 3);
    vi.advanceTimersByTime(DRAW_BATCH_MS);
    expect(send.mock.calls).toEqual([[[begin(), ['p', [1, 1, 2, 2]]]], [[['p', [3, 3]]]]]);
  });

  test('flush envia já e não repete; discard não envia', () => {
    const send = vi.fn();
    const batcher = new DrawBatcher(send);
    batcher.push(begin());
    batcher.flush();
    batcher.push(begin());
    batcher.discard();
    vi.advanceTimersByTime(1000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('respeita os limites do contrato', () => {
    const sent: DrawOp[][] = [];
    const batcher = new DrawBatcher((ops) => sent.push(ops));
    const strokes = MAX_BATCH_OPS + 5;
    for (let i = 0; i < strokes; i++) batcher.push(begin(i, 0));
    for (let i = 0; i < MAX_POINTS_PER_OP + 1; i++) batcher.addPoint(i, i);
    batcher.flush();
    for (const ops of sent) expect(rabiscoActionSchema.safeParse({ type: 'draw', turnId: 1, ops }).success).toBe(true);
    expect(sent.flat().filter((op) => op[0] === 'b')).toHaveLength(strokes);
    expect(sent.flat().flatMap((op) => (op[0] === 'p' ? op[1] : []))).toHaveLength((MAX_POINTS_PER_OP + 1) * 2);
  });
});

describe('reprodução', () => {
  const points = (count: number): DrawOp => ['p', Array.from({ length: count * 2 }, (_, i) => i)];
  const shown = (ops: DrawOp[]) => ops.reduce((n, op) => n + (op[0] === 'p' ? op[1].length / 2 : 1), 0);

  test('nada antes da hora combinada; depois, pontos distribuídos no intervalo', () => {
    const queue = new PlayoutQueue();
    queue.enqueue(1000, [points(10)], 1020);
    const start = 1000 + PLAYOUT_DELAY_MS;
    expect(queue.takeDue(start - 1)).toEqual([]);
    const half = shown(queue.takeDue(start + DRAW_BATCH_MS / 2));
    expect(half).toBeGreaterThanOrEqual(5);
    expect(half).toBeLessThan(8);
    expect(half + shown(queue.takeDue(start + DRAW_BATCH_MS))).toBe(10);
    expect(queue.isEmpty).toBe(true);
  });

  test('duas redes diferentes mostram o mesmo lote no mesmo instante', () => {
    const fast = new PlayoutQueue();
    const slow = new PlayoutQueue();
    fast.enqueue(1000, [points(10)], 1002);
    slow.enqueue(1000, [points(10)], 1090);
    expect(fast.takeDue(1115)).toEqual(slow.takeDue(1115));
  });

  test('lote atrasado sai inteiro na hora', () => {
    const queue = new PlayoutQueue();
    queue.enqueue(1000, [points(10)], 1500);
    expect(shown(queue.takeDue(1500))).toBe(10);
  });

  test('aba em segundo plano: tudo de uma vez, sem acumular atraso', () => {
    const queue = new PlayoutQueue();
    for (let i = 0; i < 300; i++) queue.enqueue(1000 + i * DRAW_BATCH_MS, [points(4)], 1000 + i * DRAW_BATCH_MS);
    expect(shown(queue.takeDue(60_000))).toBe(1200);
    expect(queue.isEmpty).toBe(true);
  });

  test('um lote que já venceu não espera o anterior terminar', () => {
    const queue = new PlayoutQueue();
    queue.enqueue(1000, [points(10)], 1000);
    queue.enqueue(1005, [begin()], 1005);
    expect(shown(queue.takeDue(1005 + PLAYOUT_DELAY_MS))).toBe(11);
  });

  test('relógio dessincronizado nunca atrasa além da folga', () => {
    const queue = new PlayoutQueue();
    queue.enqueue(999_999, [begin()], 1000);
    expect(queue.takeDue(1000 + PLAYOUT_DELAY_MS)).toHaveLength(1);
  });
});

describe('renderização', () => {
  const fakeContext = () => {
    const calls: string[] = [];
    const record = (name: string) => () => void calls.push(name);
    return {
      calls,
      canvas: { width: 500 },
      setTransform: vi.fn(),
      clearRect: record('clear'),
      beginPath() {},
      moveTo() {},
      lineTo: record('line'),
      quadraticCurveTo: record('curve'),
      arc: record('dot'),
      fill() {},
      stroke() {},
    };
  };
  const setup = () => {
    const base = fakeContext();
    const tip = fakeContext();
    const model = new DrawingModel();
    const renderer = new StrokeRenderer(base as never, tip as never);
    renderer.render(model);
    base.calls.length = tip.calls.length = 0;
    return { base, tip, model, renderer };
  };

  test('um toque desenha um pingo', () => {
    const { tip, model, renderer } = setup();
    model.apply([begin(5, 5)]);
    renderer.render(model);
    expect(tip.calls).toEqual(['clear', 'dot']);
  });

  test('cada ponto novo custa uma curva, sem redesenhar o resto', () => {
    const { base, model, renderer } = setup();
    model.apply([begin(), ['p', [10, 0, 20, 0, 30, 0, 40, 0]]]);
    renderer.render(model);
    base.calls.length = 0;
    model.apply([['p', [50, 0]]]);
    renderer.render(model);
    expect(base.calls).toEqual(['curve']);
  });

  test('traço novo fixa o final do anterior na tela principal', () => {
    const { base, model, renderer } = setup();
    model.apply([begin(), ['p', [10, 0]]]);
    renderer.render(model);
    expect(base.calls).toEqual([]);
    model.apply([begin(50, 50)]);
    renderer.render(model);
    expect(base.calls).toEqual(['line']);
  });

  test('desfazer limpa e redesenha', () => {
    const { base, model, renderer } = setup();
    model.apply([begin(), ['p', [10, 0, 20, 0]], begin(50, 50)]);
    renderer.render(model);
    base.calls.length = 0;
    model.apply([['u']]);
    renderer.render(model);
    expect(base.calls).toEqual(['clear', 'curve']);
  });
});

describe('controlador', () => {
  const setup = () => {
    vi.useFakeTimers({ now: 10_000 });
    const send = vi.fn();
    const drawing = new DrawingController({ now: Date.now, send });
    drawing.setTurn(1);
    return { drawing, send, strokes: () => drawing.model.strokes.map((s) => s.points) };
  };

  test('desenhista vê na hora, descarta pontos redundantes e envia ao soltar', () => {
    const { drawing, send, strokes } = setup();
    drawing.beginStroke(2, 3, 100, 100);
    drawing.extendStroke([{ x: 101, y: 100 }, { x: 110, y: 100 }, { x: 110, y: 101 }, { x: 120, y: 100 }]);
    expect(strokes()).toEqual([[100, 100, 110, 100, 120, 100]]);
    expect(send).not.toHaveBeenCalled();
    drawing.endStroke();
    expect(send.mock.calls).toEqual([[1, [['b', 2, 3, 100, 100], ['p', [110, 100, 120, 100]]]]]);
  });

  test('desfazer no meio do traço encerra o traço', () => {
    const { drawing, send } = setup();
    drawing.beginStroke(0, 0, 0, 0);
    drawing.undo();
    drawing.extendStroke([{ x: 50, y: 50 }]);
    drawing.endStroke();
    expect(send.mock.calls.flatMap(([, ops]) => ops)).toEqual([['b', 0, 0, 0, 0], ['u']]);
  });

  test('quem assiste vê o traço depois da folga', () => {
    const { drawing, strokes } = setup();
    drawing.receive({ type: 'draw', turnId: 1, at: Date.now(), ops: [begin(1, 1)] });
    vi.advanceTimersByTime(PLAYOUT_DELAY_MS - 20);
    expect(strokes()).toEqual([]);
    vi.advanceTimersByTime(40);
    expect(strokes()).toEqual([[1, 1]]);
  });

  test('sync substitui o desenho, a fila e o traço local em andamento', () => {
    const { drawing, send, strokes } = setup();
    drawing.receive({ type: 'draw', turnId: 1, at: Date.now(), ops: [begin(1, 1)] });
    drawing.beginStroke(0, 0, 7, 7);
    drawing.receive({ type: 'sync', turnId: 1, ops: [begin(9, 9)] });
    drawing.extendStroke([{ x: 50, y: 50 }]);
    vi.advanceTimersByTime(1000);
    expect(strokes()).toEqual([[9, 9]]);
    expect(send).not.toHaveBeenCalled();
  });

  test('turno novo começa em branco mesmo se o traço chegar antes da tela', () => {
    const { drawing, strokes } = setup();
    drawing.beginStroke(0, 0, 7, 7);
    drawing.receive({ type: 'draw', turnId: 2, at: Date.now() - 500, ops: [begin(3, 3)] });
    drawing.setTurn(2);
    vi.advanceTimersByTime(50);
    expect(strokes()).toEqual([[3, 3]]);
  });
});
