import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { nameKey } from '../../core/text';
import { createMemoryPersistence } from '../memory';
import type { MatchResult, Persistence, PlayerStats } from '../types';
import { winners } from '../winners';

const SCHEMA = `
  create table if not exists matches (
    id text primary key,
    room_code text not null,
    game_id text not null,
    started_at timestamptz not null,
    finished_at timestamptz not null,
    team_scores jsonb
  );
  create index if not exists matches_finished_at on matches (finished_at desc);
  create table if not exists match_players (
    match_id text not null references matches on delete cascade,
    position integer not null,
    player_id text not null,
    name text not null,
    name_key text not null,
    team text,
    score integer not null,
    won boolean not null,
    primary key (match_id, position)
  );
`;

/** Um comando só: a partida entra inteira ou não entra. */
const SAVE = `
  with saved as (
    insert into matches (id, room_code, game_id, started_at, finished_at, team_scores)
    values ($1, $2, $3, $4, $5, $6)
    returning id
  )
  insert into match_players (match_id, position, player_id, name, name_key, team, score, won)
  select saved.id, p.*
  from saved, jsonb_to_recordset($7) as p(position integer, "playerId" text, name text, key text, team text, score integer, won boolean)
`;

const RECENT = `
  select m.*, (
    select coalesce(json_agg(json_build_object('playerId', p.player_id, 'name', p.name, 'team', p.team, 'score', p.score) order by p.position), '[]')
    from match_players p where p.match_id = m.id
  ) as ranking
  from matches m
  order by m.finished_at desc, m.id
  limit $1
`;

const STATS = `
  select p.name_key as key, m.game_id as "gameId",
    (array_agg(p.name order by m.finished_at desc))[1] as name,
    count(*)::integer as played,
    count(*) filter (where p.won)::integer as wins,
    max(p.score) filter (where p.team is null) as best
  from match_players p join matches m on m.id = p.match_id
  group by p.name_key, m.game_id
`;

interface MatchRow {
  id: string;
  room_code: string;
  game_id: string;
  started_at: Date;
  finished_at: Date;
  team_scores: MatchResult['teamScores'];
  ranking: MatchResult['ranking'];
}

/** Ao ligar o computador, o banco pode demorar um pouco mais que o jogo. */
const START_WAIT_MS = 15_000;
const NOT_READY = new Set(['ECONNREFUSED', 'ECONNRESET', '57P03']);

export async function createPostgresPersistence(connectionString: string, { waitMs = START_WAIT_MS } = {}): Promise<Persistence> {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  // Sem isto, o banco cair com uma conexão ociosa derrubaria o jogo.
  pool.on('error', (error) => console.error('Conexão com o banco perdida:', error.message));
  try {
    await prepare(pool, Date.now() + waitMs);
  } catch (error) {
    await pool.end();
    const reason = error instanceof Error ? error.message || (error as NodeJS.ErrnoException).code : String(error);
    throw new Error(
      `Não consegui usar o banco de DATABASE_URL (${reason}).\n` +
        'Suba o banco com "docker compose up -d --wait" ou, para jogar sem guardar o histórico, tire DATABASE_URL do arquivo .env.',
    );
  }

  return {
    durable: true,
    // As palavras vêm do código a cada início: ninguém as edita pelo jogo.
    words: createMemoryPersistence().words,
    matches: {
      async save(match) {
        const won = winners(match);
        const players = match.ranking.map((player, i) => ({ ...player, position: i, key: nameKey(player.name), won: won[i] }));
        const { id, roomCode, gameId, startedAt, finishedAt, teamScores } = match;
        await pool.query(SAVE, [id, roomCode, gameId, new Date(startedAt), new Date(finishedAt), teamScores, JSON.stringify(players)]);
      },
      async listRecent(limit) {
        const { rows } = await pool.query<MatchRow>(RECENT, [limit]);
        return rows.map((row) => ({
          id: row.id,
          roomCode: row.room_code,
          gameId: row.game_id,
          startedAt: row.started_at.getTime(),
          finishedAt: row.finished_at.getTime(),
          ranking: row.ranking,
          teamScores: row.team_scores,
        }));
      },
      async stats() {
        return (await pool.query<PlayerStats>(STATS)).rows;
      },
    },
    close: () => pool.end(),
  };
}

async function prepare(pool: pg.Pool, deadline: number): Promise<void> {
  for (;;) {
    try {
      await pool.query(SCHEMA);
      return;
    } catch (error) {
      if (!NOT_READY.has((error as { code?: string }).code ?? '') || Date.now() >= deadline) throw error;
      await sleep(500);
    }
  }
}
