import { z } from 'zod';

/** Contrato da PLATAFORMA (salas, jogadores, tempo). Não conhece nenhum jogo específico. */

export const TEAMS = ['A', 'B'] as const;
export type Team = (typeof TEAMS)[number];

/** Sem caracteres ambíguos (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 16;

const name = z.string().trim().min(1).max(16);
const code = z.string().trim().toUpperCase().length(ROOM_CODE_LENGTH);

/** A sala nasce sem jogo: o anfitrião escolhe lá dentro, quantas vezes quiser. */
export const createRoomSchema = z.object({ name });
export const joinRoomSchema = z.object({ code, name });
export const resumeRoomSchema = z.object({ code, token: z.string().min(1).max(100) });
/** Sem `settings`, o jogo volta com as últimas regras usadas nesta sala. */
export const configureSchema = z.object({ gameId: z.string().max(40), settings: z.unknown().optional() });
export const setTeamSchema = z.object({ team: z.enum(TEAMS) });

export type CreateRoomInput = z.input<typeof createRoomSchema>;
export type JoinRoomInput = z.input<typeof joinRoomSchema>;
export type ResumeRoomInput = z.input<typeof resumeRoomSchema>;
export type ConfigureInput = z.input<typeof configureSchema>;
export type SetTeamInput = z.input<typeof setTeamSchema>;

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'NAME_TAKEN'
  | 'SESSION_NOT_FOUND'
  | 'NOT_IN_ROOM'
  | 'NOT_HOST'
  | 'WRONG_STATUS'
  | 'GAME_NOT_FOUND'
  | 'CANNOT_START'
  | 'INTERNAL';

export interface AppErrorBody {
  code: ErrorCode;
  /** Texto pt-BR pronto para mostrar ao usuário. */
  message: string;
}
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppErrorBody };
export type Ack<T> = (result: Result<T>) => void;

export interface GameInfo {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
}

/** Credencial do jogador; o token é secreto e serve para reconectar. */
export interface PlayerSession {
  code: string;
  playerId: string;
  token: string;
}

export interface PlayerView {
  id: string;
  name: string;
  team: Team;
  connected: boolean;
  isHost: boolean;
}

export interface RoomView {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  /** null = nenhum jogo escolhido ainda. */
  gameId: string | null;
  settings: unknown;
  /** O jogo, com as configurações atuais, é disputado por equipes? */
  usesTeams: boolean;
  /** null = pode iniciar; senão, motivo em pt-BR. */
  startBlockedReason: string | null;
  players: PlayerView[];
}

/** Resposta de GET /api/info. */
export interface ServerInfo {
  games: GameInfo[];
  /** Endereços http da rede local, para o QR code (o anfitrião pode ter aberto via localhost). */
  lanUrls: string[];
}

export interface ClientToServerEvents {
  'room:create': (input: CreateRoomInput, ack: Ack<PlayerSession>) => void;
  'room:join': (input: JoinRoomInput, ack: Ack<PlayerSession>) => void;
  'room:resume': (input: ResumeRoomInput, ack: Ack<PlayerSession>) => void;
  'room:leave': (ack: Ack<null>) => void;
  /** Só anfitrião, só no lobby. */
  'room:configure': (input: ConfigureInput, ack: Ack<null>) => void;
  /** Jogador troca a PRÓPRIA equipe, só no lobby. */
  'room:team': (input: SetTeamInput, ack: Ack<null>) => void;
  /** Só anfitrião, com status lobby ou finished. */
  'game:start': (ack: Ack<null>) => void;
  /** Só anfitrião: encerra/volta ao lobby. */
  'game:stop': (ack: Ack<null>) => void;
  /** Ação específica do jogo. Sem ack: é o caminho quente (traços). */
  'game:action': (action: unknown) => void;
  /** Sincronização de relógio. */
  'time:ping': (ack: (serverNow: number) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomView) => void;
  /** Visão completa do jogo, individual por jogador (nunca vaza segredo). */
  'game:view': (view: unknown) => void;
  /** Eventos incrementais de alta frequência. */
  'game:stream': (event: unknown) => void;
  /** Outra aba/aparelho assumiu esta sessão. */
  'session:replaced': () => void;
}

/** Desempenho de uma pessoa em um jogo. Sem login, a pessoa é o nome. */
export interface PlayerStats {
  /** Nome sem acentos nem maiúsculas: junta "Zé" e "ze". */
  key: string;
  /** Como o nome foi escrito na última vez. */
  name: string;
  gameId: string;
  played: number;
  wins: number;
  /** Melhor pontuação individual; null se só jogou em equipe. */
  best: number | null;
}

export interface HistoryMatch {
  id: string;
  gameId: string;
  finishedAt: number;
  /** Do 1º ao último. */
  players: { name: string; team: Team | null; score: number; won: boolean }[];
  teamScores: Record<Team, number> | null;
}

/** GET /api/history */
export interface HistoryView {
  /** false = some quando o servidor é encerrado. */
  durable: boolean;
  /** Mais recentes primeiro. */
  matches: HistoryMatch[];
  stats: PlayerStats[];
}
