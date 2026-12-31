import { randomBytes, randomUUID } from 'node:crypto';
import { MAX_PLAYERS, type PlayerSession, type RoomView, type Team } from '@gamefamily/shared';
import type { MatchResult, Persistence } from '../persistence/types';
import type { Connection } from './connection';
import { AppError } from './errors';
import type { GameEvent, GameModule, GamePlayer } from './game';
import { Match, type MatchOutcome } from './match';
import { Timers, type ErrorHandler, type Scheduler } from './scheduler';
import { nameKey } from './text';

export interface RoomTimings {
  /** Desconectado no lobby ou no fim de jogo por este tempo sai da sala. */
  removeDisconnectedMs: number;
  /** Anfitrião desconectado por este tempo passa a função adiante. */
  hostGraceMs: number;
  /** Sala sem ninguém conectado por este tempo é apagada. */
  emptyRoomMs: number;
}

export const DEFAULT_TIMINGS: RoomTimings = {
  removeDisconnectedMs: 5 * 60_000,
  hostGraceMs: 20_000,
  emptyRoomMs: 10 * 60_000,
};

export interface RoomDeps {
  games: ReadonlyMap<string, GameModule>;
  persistence: Persistence;
  scheduler: Scheduler;
  random: () => number;
  timings: RoomTimings;
  onError: ErrorHandler;
}

interface Player {
  id: string;
  name: string;
  team: Team;
  token: string;
  connection: Connection | null;
  disconnectedAt: number;
}

const CHOOSE_GAME = 'Escolha um jogo para começar.';
const EMPTY_TIMER = 'empty';
const newToken = () => randomBytes(24).toString('base64url');
const hostTimer = (playerId: string) => `host:${playerId}`;
const removalTimer = (playerId: string) => `remove:${playerId}`;

export class Room {
  private readonly timers: Timers;
  /** Em ordem de entrada. */
  private players: Player[] = [];
  private hostId = '';
  private status: RoomView['status'] = 'lobby';
  /** null até o anfitrião escolher o primeiro jogo. */
  private game: GameModule | null = null;
  private settings: unknown = null;
  /** Regras já usadas em cada jogo, para quem alterna entre eles. */
  private readonly lastSettings = new Map<string, unknown>();
  private match: Match | null = null;
  /** Enquanto a sessão é criada (assíncrono), guarda o que aconteceu com os jogadores. */
  private pendingEvents: GameEvent<unknown>[] | null = null;
  private closed = false;

  constructor(
    readonly code: string,
    private readonly deps: RoomDeps,
    private readonly onEmpty: () => void,
  ) {
    this.timers = new Timers(deps.scheduler, deps.onError);
  }

  join(name: string, connection: Connection): PlayerSession {
    const key = nameKey(name);
    const namesake = this.players.find((player) => nameKey(player.name) === key);
    if (namesake?.connection) {
      throw new AppError('NAME_TAKEN', 'Já existe alguém com esse nome na sala. Escolha outro.');
    }
    if (namesake) {
      // Quem caiu e perdeu a sessão (outro navegador ou aparelho) recupera o lugar pelo nome.
      namesake.token = newToken();
      return this.resume(namesake.token, connection);
    }
    if (this.players.length >= Math.min(MAX_PLAYERS, this.game?.info.maxPlayers ?? MAX_PLAYERS)) {
      throw new AppError('ROOM_FULL', 'A sala está cheia.');
    }
    const player: Player = {
      id: randomUUID(),
      name,
      team: this.smallestTeam(),
      token: newToken(),
      connection,
      disconnectedAt: 0,
    };
    this.players.push(player);
    this.afterConnect({ type: 'join', player: toGamePlayer(player) });
    this.sendMatchTo(player);
    return this.sessionOf(player);
  }

  resume(token: string, connection: Connection): PlayerSession {
    const player = this.players.find((candidate) => candidate.token === token);
    if (!player) throw new AppError('SESSION_NOT_FOUND', 'Sua sessão nesta sala expirou. Entre novamente.');

    const previous = player.connection;
    player.connection = connection;
    if (previous) {
      if (previous !== connection) previous.replaced();
      connection.sendRoom(this.view());
    } else {
      this.clearAbsenceTimers(player.id);
      this.afterConnect({ type: 'connection', playerId: player.id, connected: true });
    }
    this.sendMatchTo(player);
    return this.sessionOf(player);
  }

  /** `connection` identifica quem caiu: uma conexão já substituída não derruba a nova. */
  disconnect(playerId: string, connection: Connection): void {
    const player = this.players.find((candidate) => candidate.id === playerId);
    if (!player || player.connection !== connection) return;

    player.connection = null;
    player.disconnectedAt = this.deps.scheduler.now();
    this.scheduleRemovals();
    // Vale para todos: quem está ausente pode herdar a função se o anfitrião sair.
    this.timers.set(hostTimer(playerId), this.deps.timings.hostGraceMs, () => {
      this.ensureHost();
      this.broadcastRoom();
    });
    this.scheduleClosingIfEmpty();
    this.broadcastRoom();
    this.emit({ type: 'connection', playerId, connected: false });
  }

  leave(playerId: string): void {
    this.requirePlayer(playerId);
    this.players = this.players.filter((player) => player.id !== playerId);
    this.clearAbsenceTimers(playerId);
    this.ensureHost();
    this.scheduleClosingIfEmpty();
    this.broadcastRoom();
    this.emit({ type: 'leave', playerId });
  }

  configure(playerId: string, gameId: string, settings: unknown): void {
    this.requireHost(playerId);
    this.requireLobby();
    const game = this.findGame(gameId);
    const parsed = game.settingsSchema.safeParse(settings ?? this.lastSettings.get(gameId) ?? {});
    if (!parsed.success) throw new AppError('INVALID_INPUT', 'Configuração inválida para este jogo.');
    this.game = game;
    this.settings = parsed.data;
    this.lastSettings.set(gameId, parsed.data);
    this.broadcastRoom();
  }

  setTeam(playerId: string, team: Team): void {
    const player = this.requirePlayer(playerId);
    this.requireLobby();
    player.team = team;
    this.broadcastRoom();
  }

  async start(playerId: string): Promise<void> {
    this.requireHost(playerId);
    this.requireNotStarting();
    if (this.status === 'playing') throw new AppError('WRONG_STATUS', 'A partida já está em andamento.');
    const { game } = this;
    const blocked = this.startBlockedReason();
    if (!game || blocked) throw new AppError('CANNOT_START', blocked ?? CHOOSE_GAME);

    const { persistence, random, scheduler } = this.deps;
    const pending: GameEvent<unknown>[] = [];
    this.pendingEvents = pending;
    try {
      const session = await game.createSession({
        players: this.players.map(toGamePlayer),
        settings: this.settings,
        ctx: {
          random,
          get now() {
            return scheduler.now();
          },
        },
        persistence,
      });
      if (this.closed) return;
      this.match = new Match({
        session,
        scheduler,
        random,
        timers: this.timers,
        recipients: () => this.connectedPlayers(),
        onFinished: (outcome) => this.finish(outcome),
      });
    } finally {
      this.pendingEvents = null;
    }

    this.setStatus('playing');
    this.match.begin();
    for (const event of pending) this.match.handle(event);
  }

  stop(playerId: string): void {
    this.requireHost(playerId);
    this.requireNotStarting();
    if (this.status === 'lobby') throw new AppError('WRONG_STATUS', 'Nenhuma partida em andamento.');
    this.match?.stop();
    this.match = null;
    this.setStatus('lobby');
  }

  action(playerId: string, input: unknown): void {
    const player = this.requirePlayer(playerId);
    if (this.status !== 'playing' || !this.match || !this.game) return;
    const parsed = this.game.actionSchema.safeParse(input);
    if (!parsed.success) return;
    const latencyMs = player.connection?.latencyMs() ?? 0;
    this.match.handle({ type: 'action', playerId, action: parsed.data, latencyMs, fromHost: playerId === this.hostId });
  }

  close(): void {
    this.closed = true;
    this.match?.stop();
    this.timers.clearAll();
  }

  view(): RoomView {
    return {
      code: this.code,
      status: this.status,
      gameId: this.game?.info.id ?? null,
      settings: this.settings,
      usesTeams: this.game?.usesTeams(this.settings) ?? false,
      startBlockedReason: this.startBlockedReason(),
      players: this.players.map((player) => ({ ...toGamePlayer(player), isHost: player.id === this.hostId })),
    };
  }

  private finish(outcome: MatchOutcome): void {
    const { persistence, scheduler, onError } = this.deps;
    const result: MatchResult = {
      id: randomUUID(),
      roomCode: this.code,
      gameId: this.game!.info.id,
      startedAt: this.match?.startedAt ?? scheduler.now(),
      finishedAt: scheduler.now(),
      ...outcome,
    };
    this.setStatus('finished');
    // Se todos saíram e sobrou um, não houve disputa para lembrar.
    if (result.ranking.length > 1) persistence.matches.save(result).catch(onError);
  }

  private setStatus(status: RoomView['status']): void {
    this.status = status;
    this.scheduleRemovals();
    this.broadcastRoom();
  }

  private emit(event: GameEvent<unknown>): void {
    if (this.pendingEvents) this.pendingEvents.push(event);
    else if (this.status === 'playing') this.match?.handle(event);
  }

  private afterConnect(event: GameEvent<unknown>): void {
    this.timers.clear(EMPTY_TIMER);
    this.ensureHost();
    this.broadcastRoom();
    this.emit(event);
  }

  private sendMatchTo(player: Player): void {
    if (player.connection) this.match?.sendStateTo(player.id, player.connection);
  }

  private broadcastRoom(): void {
    const view = this.view();
    for (const { connection } of this.connectedPlayers()) connection.sendRoom(view);
  }

  private connectedPlayers(): { id: string; connection: Connection }[] {
    return this.players.flatMap(({ id, connection }) => (connection ? [{ id, connection }] : []));
  }

  /** Durante a partida ninguém é removido por queda; fora dela, o prazo conta a partir de agora. */
  private scheduleRemovals(): void {
    for (const { id, connection } of this.players) {
      const timer = removalTimer(id);
      if (connection || this.status === 'playing') this.timers.clear(timer);
      else if (!this.timers.has(timer)) {
        this.timers.set(timer, this.deps.timings.removeDisconnectedMs, () => this.leave(id));
      }
    }
  }

  private clearAbsenceTimers(playerId: string): void {
    this.timers.clear(removalTimer(playerId));
    this.timers.clear(hostTimer(playerId));
  }

  private scheduleClosingIfEmpty(): void {
    if (this.connectedPlayers().length > 0 || this.timers.has(EMPTY_TIMER)) return;
    this.timers.set(EMPTY_TIMER, this.deps.timings.emptyRoomMs, () => {
      this.close();
      this.onEmpty();
    });
  }

  /** Passa a função adiante se o anfitrião saiu ou está ausente além da tolerância. */
  private ensureHost(): void {
    const host = this.players.find((player) => player.id === this.hostId);
    const absentMs = host && !host.connection ? this.deps.scheduler.now() - host.disconnectedAt : 0;
    if (host && absentMs < this.deps.timings.hostGraceMs) return;
    const successor = this.players.find((player) => player.connection) ?? host ?? this.players[0];
    this.hostId = successor?.id ?? '';
  }

  private startBlockedReason(): string | null {
    if (!this.game) return CHOOSE_GAME;
    const { maxPlayers, name } = this.game.info;
    if (this.players.length > maxPlayers) return `${name} aceita no máximo ${maxPlayers} jogadores.`;
    return this.game.startBlockedReason(this.players.map(toGamePlayer), this.settings);
  }

  private smallestTeam(): Team {
    const inA = this.players.filter((player) => player.team === 'A').length;
    return inA <= this.players.length - inA ? 'A' : 'B';
  }

  private findGame(gameId: string): GameModule {
    const game = this.deps.games.get(gameId);
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Esse jogo não existe.');
    return game;
  }

  private requirePlayer(playerId: string): Player {
    const player = this.players.find((candidate) => candidate.id === playerId);
    if (!player) throw new AppError('NOT_IN_ROOM', 'Você não está nesta sala.');
    return player;
  }

  private requireHost(playerId: string): void {
    this.requirePlayer(playerId);
    if (playerId !== this.hostId) throw new AppError('NOT_HOST', 'Só o anfitrião pode fazer isso.');
  }

  private requireLobby(): void {
    this.requireNotStarting();
    if (this.status !== 'lobby') throw new AppError('WRONG_STATUS', 'Isso só pode ser mudado antes da partida.');
  }

  private requireNotStarting(): void {
    if (this.pendingEvents) throw new AppError('WRONG_STATUS', 'A partida já está começando.');
  }

  private sessionOf(player: Player): PlayerSession {
    return { code: this.code, playerId: player.id, token: player.token };
  }
}


const toGamePlayer = ({ id, name, team, connection }: Player): GamePlayer => ({
  id,
  name,
  team,
  connected: connection !== null,
});
