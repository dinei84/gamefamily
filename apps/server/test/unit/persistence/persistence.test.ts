import { DIFFICULTIES } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import { createPersistence } from '../../../src/persistence';
import { createMemoryPersistence } from '../../../src/persistence/memory';
import { createPostgresPersistence } from '../../../src/persistence/postgres';
import { winners } from '../../../src/persistence/winners';
import { describePersistence } from './contract';

describePersistence('memória', createMemoryPersistence);

describe('createPersistence', () => {
  it('semeia palavras de todas as dificuldades', async () => {
    const words = await (await createPersistence()).words.listAll();
    for (const difficulty of DIFFICULTIES) expect(words.some((word) => word.difficulty === difficulty)).toBe(true);
  });

  it('banco configurado e fora do ar: explica o que fazer, sem mostrar a senha', async () => {
    const failure = await createPostgresPersistence('postgres://u:segredo@127.0.0.1:1/x', { waitMs: 0 }).catch((error: Error) => error.message);
    expect(failure).toContain('docker compose up -d --wait');
    expect(failure).not.toContain('segredo');
  });
});

describe('vencedores', () => {
  const ranking = (...entries: [string | null, number][]) => entries.map(([team, score], i) => ({ playerId: `${i}`, name: `${i}`, team: team as 'A' | null, score }));

  it('individual: maior pontuação, com empate para todos', () => {
    expect(winners({ ranking: ranking([null, 30], [null, 30], [null, 10]), teamScores: null })).toEqual([true, true, false]);
  });

  it('em equipe vale o placar da equipe, não o de cada um', () => {
    expect(winners({ ranking: ranking(['A', 200], ['B', 0], ['B', 150]), teamScores: { A: 200, B: 300 } })).toEqual([false, true, true]);
  });

  it('ninguém vence sozinho nem sem pontos', () => {
    expect(winners({ ranking: ranking([null, 50]), teamScores: null })).toEqual([false]);
    expect(winners({ ranking: ranking([null, 0], [null, -10]), teamScores: null })).toEqual([false, false]);
  });
});
