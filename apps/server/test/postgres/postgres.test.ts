import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { expect, it } from 'vitest';
import { createPostgresPersistence } from '../../src/persistence/postgres';
import { describePersistence } from '../unit/persistence/contract';

const url = process.env.TEST_DATABASE_URL || 'postgres://gamefamily:gamefamily@127.0.0.1:5435/gamefamily';

/** Cada teste usa um esquema próprio e o apaga no fim: o histórico de verdade fica intacto. */
async function inTemporarySchema() {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  const run = async (sql: string) => {
    const client = new pg.Client(url);
    await client.connect();
    await client.query(sql).finally(() => client.end());
  };
  await run(`create schema ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set('options', `-c search_path=${schema}`);
  return { url: scoped.href, drop: () => run(`drop schema ${schema} cascade`) };
}

describePersistence('Postgres', async () => {
  const schema = await inTemporarySchema();
  const persistence = await createPostgresPersistence(schema.url);
  return { ...persistence, close: () => persistence.close().then(schema.drop) };
});

it('as partidas continuam lá depois de reabrir', async () => {
  const schema = await inTemporarySchema();
  try {
    const match = {
      id: 'm',
      roomCode: 'ABCD',
      gameId: 'stop',
      startedAt: 1_700_000_000_123,
      finishedAt: 1_700_000_060_456,
      ranking: [{ playerId: 'p', name: "D'Ávila", team: null, score: 7 }],
      teamScores: null,
    };
    const first = await createPostgresPersistence(schema.url);
    await first.matches.save(match);
    await first.close();
    const second = await createPostgresPersistence(schema.url);
    expect(await second.matches.listRecent(5)).toEqual([match]);
    await second.close();
  } finally {
    await schema.drop();
  }
});
