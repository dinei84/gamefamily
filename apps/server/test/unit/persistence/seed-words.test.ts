import { describe, expect, it } from 'vitest';
import { SEED_WORDS } from '../../../src/persistence/seed/words';

const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const repeated = (values: string[]) => values.filter((value, i) => values.indexOf(value) !== i);

describe('palavras iniciais', () => {
  it('não repete ids nem textos, mesmo ignorando acentos, caixa e hífens', () => {
    expect(repeated(SEED_WORDS.map((w) => w.id))).toEqual([]);
    expect(repeated(SEED_WORDS.map((w) => normalize(w.text)))).toEqual([]);
  });

  it('deriva o id do texto, sem depender da posição na lista', () => {
    expect(SEED_WORDS.find((w) => w.text === 'pão de queijo')?.id).toBe('pao-de-queijo');
    expect(SEED_WORDS.filter((w) => !/^[a-z]+(-[a-z]+)*$/.test(w.id))).toEqual([]);
  });

  it.each([
    ['easy', 130],
    ['medium', 130],
    ['hard', 110],
  ] as const)('tem palavras %s suficientes (mínimo %i)', (difficulty, min) => {
    expect(SEED_WORDS.filter((w) => w.difficulty === difficulty).length).toBeGreaterThanOrEqual(min);
  });

  it('usa só letras, espaços simples e hífens, com 2 a 25 caracteres', () => {
    const invalid = SEED_WORDS.filter(
      ({ text }) => text.length < 2 || text.length > 25 || !/^[a-záàâãéêíóôõúüç]+([ -][a-záàâãéêíóôõúüç]+)*$/i.test(text),
    );
    expect(invalid).toEqual([]);
  });

  it('não entrega a resposta na categoria', () => {
    const leaks = SEED_WORDS.filter(
      (w) => !w.category.trim() || ` ${normalize(w.category)} `.includes(` ${normalize(w.text)} `),
    );
    expect(leaks).toEqual([]);
  });
});
