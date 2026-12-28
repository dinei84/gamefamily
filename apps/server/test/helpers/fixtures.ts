import { DIFFICULTIES, type DrawOp } from '@gamefamily/shared';
import { createMemoryPersistence } from '../../src/persistence/memory';
import type { Persistence, Word } from '../../src/persistence/types';

const TEXTS = {
  easy: ['gato', 'pão', 'sol', 'bola', 'casa', 'peixe'],
  medium: ['guarda-chuva', 'pé de moleque', 'violão', 'castelo', 'dentista', 'foguete'],
  hard: ['saudade', 'gravidade', 'liberdade', 'eclipse', 'fotossíntese', 'democracia'],
};

export const WORDS: Word[] = DIFFICULTIES.flatMap((difficulty) =>
  TEXTS[difficulty].map((text) => ({ id: text, text, difficulty, category: 'Teste' })),
);

export async function testPersistence(): Promise<Persistence> {
  const persistence = createMemoryPersistence();
  await persistence.words.upsertMany(WORDS);
  return persistence;
}

/** Aleatório reprodutível (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export const STROKE: DrawOp[] = [
  ['b', 0, 1, 10, 10],
  ['p', [20, 20, 30, 30]],
];
