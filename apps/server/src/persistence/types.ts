import type { Difficulty, PlayerStats, Team } from '@gamefamily/shared';

export type { PlayerStats };

/**
 * Portas de persistência. Trocar de banco = implementar `Persistence` em outra pasta,
 * criá-la em persistence/index.ts e passar no teste de contrato (test/unit/persistence).
 * Tudo é assíncrono de propósito, mesmo em memória.
 * Salas ativas NÃO ficam aqui: são estado vivo do processo (sockets, timers).
 */
export interface Word {
  id: string;
  text: string;
  difficulty: Difficulty;
  /** Tema: um dos THEMES do Rabisco. */
  category: string;
}

export interface MatchResult {
  id: string;
  roomCode: string;
  gameId: string;
  startedAt: number;
  finishedAt: number;
  /** Ordenado do 1º ao último. */
  ranking: { playerId: string; name: string; team: Team | null; score: number }[];
  teamScores: Record<Team, number> | null;
}

export interface WordRepository {
  listAll(): Promise<Word[]>;
  /** Insere ou atualiza por id. */
  upsertMany(words: Word[]): Promise<void>;
}

export interface MatchRepository {
  save(match: MatchResult): Promise<void>;
  /** Mais recentes primeiro (finishedAt). */
  listRecent(limit: number): Promise<MatchResult[]>;
  /** Uma entrada por pessoa e jogo, sem ordem definida. */
  stats(): Promise<PlayerStats[]>;
}

export interface Persistence {
  /** As partidas sobrevivem ao encerramento do servidor? */
  durable: boolean;
  words: WordRepository;
  matches: MatchRepository;
  close(): Promise<void>;
}
