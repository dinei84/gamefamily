import { describe, expect, it } from 'vitest';
import {
  createRoomSchema,
  drawOpSchema,
  joinRoomSchema,
  MAX_BATCH_OPS,
  MAX_POINTS_PER_OP,
  rabiscoActionSchema,
  rabiscoSettingsSchema,
  ROOM_CODE_ALPHABET,
} from '../src';

const accepts = (schema: { safeParse(input: unknown): { success: boolean } }, input: unknown) => schema.safeParse(input).success;

describe('entrada em salas', () => {
  it('normaliza nome e código digitados', () => {
    expect(joinRoomSchema.parse({ code: ' abcd ', name: '  Ana ' })).toEqual({ code: 'ABCD', name: 'Ana' });
  });

  it.each([{ name: '   ' }, { name: 'x'.repeat(17) }, { name: 5 }, {}])('recusa o nome em %j', (input) => {
    expect(accepts(createRoomSchema, { gameId: 'rabisco', ...input })).toBe(false);
  });

  it('o alfabeto dos códigos não tem caracteres ambíguos nem repetidos', () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(ROOM_CODE_ALPHABET.length);
  });
});

describe('Rabisco', () => {
  it('configuração tem padrões e recusa valores fora da lista', () => {
    expect(rabiscoSettingsSchema.parse({})).toEqual({ mode: 'solo', rounds: 2, drawSeconds: 90 });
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
