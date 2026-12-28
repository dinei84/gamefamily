import type { GameInfo, Team } from '@gamefamily/shared';
import type { ZodType } from 'zod';
import type { MatchResult, Persistence } from '../persistence/types';

/**
 * Contrato que todo jogo implementa. Um jogo não conhece sockets, timers nem banco:
 * recebe eventos com o horário (`ctx.now`) e responde com efeitos. Por isso é 100% determinístico em teste.
 */
export interface GameContext {
  now: number;
  random: () => number;
}

export interface GamePlayer {
  id: string;
  name: string;
  team: Team;
  connected: boolean;
}

export type GameEvent<Action> =
  | { type: 'join'; player: GamePlayer }
  | { type: 'leave'; playerId: string }
  | { type: 'connection'; playerId: string; connected: boolean }
  /** latencyMs: latência de IDA estimada pelo servidor (RTT/2). */
  | { type: 'action'; playerId: string; action: Action; latencyMs: number; fromHost: boolean }
  /** O instante devolvido por nextDeadline() chegou. */
  | { type: 'timeout' };

export type GameEffect =
  /** Reenviar viewFor() a todos. */
  | { type: 'view' }
  /** Enviar evento incremental a todos, menos `except`. */
  | { type: 'stream'; payload: unknown; except?: string }
  /** Enviar evento incremental só para um jogador. */
  | { type: 'streamTo'; playerId: string; payload: unknown };

export interface GameSession<Action = unknown> {
  handle(event: GameEvent<Action>, ctx: GameContext): GameEffect[];
  /** Próximo instante em que o jogo precisa ser acordado, ou null. */
  nextDeadline(): number | null;
  viewFor(playerId: string, now: number): unknown;
  /** Eventos para reconstruir o que é incremental (ex.: desenho) para quem entrou/reconectou. */
  syncFor(playerId: string): unknown[];
  /** Preenchido quando a partida terminou. */
  result(): Pick<MatchResult, 'ranking' | 'teamScores'> | null;
}

export interface GameModule<Settings = any, Action = any> {
  info: GameInfo;
  /** Deve aceitar {} e preencher valores padrão. */
  settingsSchema: ZodType<Settings>;
  actionSchema: ZodType<Action>;
  usesTeams(settings: Settings): boolean;
  /** Motivo pt-BR que impede o início, ou null. */
  startBlockedReason(players: GamePlayer[], settings: Settings): string | null;
  createSession(input: {
    players: GamePlayer[];
    settings: Settings;
    ctx: GameContext;
    persistence: Persistence;
  }): Promise<GameSession<Action>>;
}
