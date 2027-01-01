import { describe, expect, it } from 'vitest';
import {
  createRoomSchema,
  impostorActionSchema,
  impostorSettingsSchema,
  drawOpSchema,
  joinRoomSchema,
  MAX_BATCH_OPS,
  MAX_PAIRS,
  MEMORIA_THEMES,
  memoriaActionSchema,
  memoriaFiguresOf,
  memoriaSettingsSchema,
  MAX_POINTS_PER_OP,
  MAX_MICO_PLAYERS,
  MICO_ANIMALS,
  micoActionSchema,
  micoPairsFor,
  micoSettingsSchema,
  rabiscoActionSchema,
  rabiscoSettingsSchema,
  semfioActionSchema,
  semfioSettingsSchema,
  startsWithLetter,
  stopActionSchema,
  stopSettingsSchema,
  ROOM_CODE_ALPHABET,
} from '../src';

const accepts = (schema: { safeParse(input: unknown): { success: boolean } }, input: unknown) => schema.safeParse(input).success;

describe('entrada em salas', () => {
  it('normaliza nome e código digitados', () => {
    expect(joinRoomSchema.parse({ code: ' abcd ', name: '  Ana ' })).toEqual({ code: 'ABCD', name: 'Ana' });
  });

  it.each([{ name: '   ' }, { name: 'x'.repeat(17) }, { name: 5 }, {}])('recusa o nome em %j', (input) => {
    expect(accepts(createRoomSchema, input)).toBe(false);
  });

  it('o alfabeto dos códigos não tem caracteres ambíguos nem repetidos', () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(ROOM_CODE_ALPHABET.length);
  });
});

describe('Rabisco', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(rabiscoSettingsSchema.parse({})).toEqual({ mode: 'solo', theme: 'Sortido', rounds: 2, drawSeconds: 90 });
    for (const bad of [{ rounds: 0 }, { rounds: 6 }, { drawSeconds: 61 }, { mode: 'x' }]) {
      expect(accepts(rabiscoSettingsSchema, bad)).toBe(false);
    }
  });

  it('aceita as operações de desenho válidas', () => {
    for (const op of [['b', 0, 0, 0, 1000], ['p', [1, 2, 3, 4]], ['u'], ['c']]) expect(accepts(drawOpSchema, op)).toBe(true);
  });

  it.each([
    [['b', 10, 0, 1, 1]],
    [['b', 0, 4, 1, 1]],
    [['b', 0, 0, 1001, 1]],
    [['b', 0, 0, 1.5, 1]],
    [['p', []]],
    [['p', [1, 2, 3]]],
    [['p', Array(MAX_POINTS_PER_OP * 2 + 2).fill(1)]],
    [['p', [1, null]]],
    [['u', 1]],
    [['x']],
  ])('recusa a operação %j', (op) => expect(accepts(drawOpSchema, op)).toBe(false));

  it('limita lote, tamanho do palpite e índice da escolha', () => {
    const ops = (count: number) => ({ type: 'draw', turnId: 1, ops: Array(count).fill(['c']) });
    expect(accepts(rabiscoActionSchema, ops(MAX_BATCH_OPS))).toBe(true);
    expect(accepts(rabiscoActionSchema, ops(MAX_BATCH_OPS + 1))).toBe(false);
    expect(accepts(rabiscoActionSchema, ops(0))).toBe(false);
    expect(accepts(rabiscoActionSchema, { type: 'guess', turnId: 1, text: '   ' })).toBe(false);
    expect(accepts(rabiscoActionSchema, { type: 'guess', turnId: 1, text: 'x'.repeat(61) })).toBe(false);
    expect(accepts(rabiscoActionSchema, { type: 'choose', index: 3 })).toBe(false);
  });
});

describe('Impostor', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(impostorSettingsSchema.parse({})).toEqual({ theme: 'Sortido', rounds: 5, laps: 2 });
    for (const bad of [{ rounds: 4 }, { laps: 3 }, { theme: 'x' }]) expect(accepts(impostorSettingsSchema, bad)).toBe(false);
  });

  it('palpite não pode ser vazio nem enorme', () => {
    const guess = (text: string) => ({ type: 'guess', stepId: 1, text });
    expect(accepts(impostorActionSchema, guess('gato'))).toBe(true);
    for (const bad of ['  ', 'x'.repeat(61)]) expect(accepts(impostorActionSchema, guess(bad))).toBe(false);
  });
});

describe('Desenho sem fio', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(semfioSettingsSchema.parse({})).toEqual({ drawSeconds: 90, rounds: 1 });
    for (const bad of [{ rounds: 4 }, { rounds: 0 }, { drawSeconds: 30 }]) expect(accepts(semfioSettingsSchema, bad)).toBe(false);
  });

  it('frase tem limite, mas pode ser apagada', () => {
    const write = (text: string) => ({ type: 'write', stepId: 1, text });
    expect(accepts(semfioActionSchema, write(''))).toBe(true);
    expect(accepts(semfioActionSchema, write('x'.repeat(81)))).toBe(false);
  });
});

describe('Memória', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(memoriaSettingsSchema.parse({})).toEqual({ theme: 'Sortido', pairs: 10, turnSeconds: 20 });
    for (const bad of [{ theme: 'x' }, { pairs: 7 }, { turnSeconds: 5 }]) expect(accepts(memoriaSettingsSchema, bad)).toBe(false);
  });

  it('toda categoria enche a maior mesa, e o Sortido não repete figura', () => {
    for (const theme of MEMORIA_THEMES) expect(memoriaFiguresOf(theme).length, theme).toBeGreaterThanOrEqual(MAX_PAIRS);
    const all = memoriaFiguresOf('Sortido');
    expect(new Set(all).size).toBe(all.length);
  });

  it('só aceita posições que existem na maior mesa', () => {
    const flip = (card: number) => ({ type: 'flip', stepId: 1, card });
    for (const good of [0, 39]) expect(accepts(memoriaActionSchema, flip(good))).toBe(true);
    for (const bad of [-1, 40, 1.5]) expect(accepts(memoriaActionSchema, flip(bad))).toBe(false);
  });
});

describe('Mico', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(micoSettingsSchema.parse({})).toEqual({ rounds: 3, breakSeconds: 10 });
    for (const rounds of [0, 2, 6]) expect(accepts(micoSettingsSchema, { rounds })).toBe(false);
    expect(accepts(micoSettingsSchema, { breakSeconds: 0 })).toBe(false);
  });

  it('o baralho cresce com os jogadores, sem passar dos animais que existem', () => {
    const pairs = Array.from({ length: MAX_MICO_PLAYERS - 1 }, (_, index) => micoPairsFor(index + 2));
    expect(pairs).toEqual([8, 10, 12, 15, 19, 19, 19, 19, 19]);
    expect(new Set(MICO_ANIMALS).size).toBe(19);
  });

  it('só aceita posições que cabem numa mão', () => {
    const draw = (card: number) => ({ type: 'draw', stepId: 1, card });
    for (const good of [0, 19]) expect(accepts(micoActionSchema, draw(good))).toBe(true);
    for (const bad of [-1, 20, 0.5]) expect(accepts(micoActionSchema, draw(bad))).toBe(false);
  });
});

describe('Stop', () => {
  it('configuração: padrões válidos, de 4 a 8 categorias, sem repetir', () => {
    const { categories } = stopSettingsSchema.parse({});
    expect(categories).toHaveLength(6);
    for (const bad of [categories.slice(0, 3), [...categories, 'fruit', 'color', 'brand'], [...categories.slice(0, 5), 'name'], ['x', 'y', 'z', 'w']]) {
      expect(accepts(stopSettingsSchema, { categories: bad })).toBe(false);
    }
    expect(accepts(stopSettingsSchema, { rounds: 4 })).toBe(false);
  });

  it('resposta tem limite, mas pode ser apagada', () => {
    const fill = (text: string) => ({ type: 'fill', round: 1, category: 0, text });
    expect(accepts(stopActionSchema, fill(''))).toBe(true);
    expect(accepts(stopActionSchema, fill('x'.repeat(31)))).toBe(false);
  });

  it('letra inicial ignora acento, caixa e pontuação', () => {
    for (const [text, letter] of [['Água', 'A'], ['çaçarola', 'C'], ['  "bola"', 'B']] as const) expect(startsWithLetter(text, letter)).toBe(true);
    expect(startsWithLetter('', 'A')).toBe(false);
    expect(startsWithLetter('o abacate', 'A')).toBe(false);
  });
});
