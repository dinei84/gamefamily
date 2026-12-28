import type {
  AppErrorBody,
  ClientToServerEvents,
  ConfigureInput,
  PlayerSession,
  Result,
  RoomView,
  ServerToClientEvents,
  Team,
} from '@gamefamily/shared';
import { io, type Socket } from 'socket.io-client';
import { ServerClock } from './clock';
import { forgetSession, forgetTabSession, loadTabSession, saveName, saveSession, type SavedSession } from './session';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface ClientState {
  /** Conectado E, se houver sessão, já de volta à sala. Só então ações são enviadas. */
  online: boolean;
  session: SavedSession | null;
  room: RoomView | null;
  gameView: unknown;
  /** Outra aba ou aparelho assumiu este jogador. */
  replaced: boolean;
  notice: string | null;
}

const REQUEST_TIMEOUT_MS = 8000;
const PROBE_TIMEOUT_MS = 1500;
const CLOCK_SYNC_INTERVAL_MS = 15_000;

const OFFLINE: AppErrorBody = { code: 'INTERNAL', message: 'Sem conexão com o servidor. Tente de novo em instantes.' };

export function createSocket(): GameSocket {
  return io({
    autoConnect: false,
    // Só WebSocket: o long-polling inicial só acrescentaria atraso.
    transports: ['websocket'],
    reconnectionDelay: 300,
    reconnectionDelayMax: 1500,
    timeout: 4000,
  });
}

/** Estado da sala e única porta de saída para o servidor. Não conhece nenhum jogo. */
export class RoomClient {
  readonly clock: ServerClock;
  private state: ClientState;
  private readonly listeners = new Set<() => void>();
  private streamListener: ((event: unknown) => void) | null = null;
  /** Eventos que chegaram antes de a tela do jogo terminar de carregar. */
  private streamBuffer: unknown[] = [];
  private clockTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly socket: GameSocket,
    initialSession: SavedSession | null = loadTabSession(),
  ) {
    this.state = { online: false, session: initialSession, room: null, gameView: null, replaced: false, notice: null };
    this.clock = new ServerClock(() => this.ping(REQUEST_TIMEOUT_MS));

    socket.on('connect', () => void this.handleConnect());
    socket.on('disconnect', (reason) => this.handleDisconnect(reason));
    socket.on('room:state', (room) => {
      if (room.status === 'lobby') {
        this.streamBuffer = [];
        this.set({ room, gameView: null });
      } else this.set({ room });
    });
    socket.on('game:view', (gameView) => this.set({ gameView }));
    socket.on('game:stream', (event) => {
      if (this.streamListener) this.streamListener(event);
      else this.streamBuffer.push(event);
    });
    socket.on('session:replaced', () => {
      forgetTabSession();
      this.set({ replaced: true, online: false });
    });
  }

  // ---------- Estado observável ----------
  getState = (): ClientState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  // ---------- Conexão ----------
  start(): void {
    this.socket.connect();
    this.clockTimer = setInterval(() => {
      if (this.socket.connected) void this.clock.sync();
    }, CLOCK_SYNC_INTERVAL_MS);
  }

  stop(): void {
    clearInterval(this.clockTimer);
    this.socket.disconnect();
  }

  /** O aparelho voltou do segundo plano: a conexão pode ter morrido sem ninguém avisar. */
  async wake(): Promise<void> {
    if (this.state.replaced) return;
    if (!this.socket.connected) {
      this.socket.connect();
      return;
    }
    this.clock.reset();
    try {
      await this.ping(PROBE_TIMEOUT_MS);
      void this.clock.sync();
    } catch {
      this.socket.disconnect();
      this.socket.connect();
    }
  }

  private async handleConnect(): Promise<void> {
    this.clock.reset();
    void this.clock.sync();
    if (this.state.replaced) return;
    if (this.state.session) await this.resume(this.state.session);
    else this.set({ online: true });
  }

  private handleDisconnect(reason: Socket.DisconnectReason): void {
    // Nada do que foi pedido offline pode chegar depois, fora de contexto.
    this.socket.sendBuffer = [];
    this.set({ online: false });
    // O GameFamily foi fechado: o socket.io não tenta de novo sozinho, mas ele pode ser reaberto.
    if (reason === 'io server disconnect') this.socket.connect();
  }

  private ping(timeout: number): Promise<number> {
    return new Promise((resolve, reject) => {
      if (!this.socket.connected) return reject(new Error('offline'));
      this.socket.timeout(timeout).emit('time:ping', (error: Error | null, serverNow: number) => (error ? reject(error) : resolve(serverNow)));
    });
  }

  private request<T>(send: (ack: (error: Error | null, result: Result<T>) => void) => void): Promise<Result<T>> {
    if (!this.socket.connected) return Promise.resolve({ ok: false, error: OFFLINE });
    return new Promise((resolve) => send((error, result) => resolve(error ? { ok: false, error: OFFLINE } : result)));
  }

  private get timed() {
    return this.socket.timeout(REQUEST_TIMEOUT_MS);
  }

  // ---------- Sala ----------
  create(name: string, gameId: string): Promise<Result<PlayerSession>> {
    return this.enter(name, (ack) => this.timed.emit('room:create', { name, gameId }, ack));
  }

  join(name: string, code: string): Promise<Result<PlayerSession>> {
    return this.enter(name, (ack) => this.timed.emit('room:join', { name, code }, ack));
  }

  private async enter(name: string, send: (ack: (error: Error | null, result: Result<PlayerSession>) => void) => void) {
    this.clearRoom();
    const result = await this.request(send);
    if (result.ok) {
      const session = { ...result.data, name };
      saveName(name);
      saveSession(session);
      this.set({ session, notice: null });
    }
    return result;
  }

  /** Volta para uma sala com a credencial guardada. */
  async resume(session: SavedSession): Promise<void> {
    this.set({ session, replaced: false });
    if (!this.socket.connected) {
      this.socket.connect(); // handleConnect retoma
      return;
    }
    const result = await this.request<PlayerSession>((ack) =>
      this.timed.emit('room:resume', { code: session.code, token: session.token }, ack),
    );
    if (this.state.session?.token !== session.token) return; // desistiu enquanto esperava
    if (result.ok) {
      const renewed = { ...result.data, name: session.name };
      saveSession(renewed);
      this.set({ session: renewed, online: true });
      return;
    }
    if (result.error.code === 'ROOM_NOT_FOUND' || result.error.code === 'SESSION_NOT_FOUND') {
      this.forget(session);
      const notice =
        result.error.code === 'ROOM_NOT_FOUND'
          ? `A sala ${session.code} não existe mais.`
          : `Você ficou muito tempo fora da sala ${session.code}. É só entrar de novo.`;
      this.set({ online: true, notice });
    } else if (this.socket.connected) {
      // Conectado mas sem resposta: recomeça a conexão em vez de ficar no limbo.
      this.socket.disconnect();
      setTimeout(() => this.socket.connect(), 1000);
    }
  }

  async leave(): Promise<void> {
    const { session } = this.state;
    if (session) this.forget(session);
    await this.request<null>((ack) => this.timed.emit('room:leave', ack));
    // Um room:state pode ter cruzado com a saída.
    if (!this.state.session) this.clearRoom();
  }

  /** Volta ao início sem avisar o servidor (o jogador continua em outra aba). */
  abandon(): void {
    this.clearRoom();
    this.set({ session: null, replaced: false });
    if (this.socket.connected) this.set({ online: true });
    else this.socket.connect();
  }

  private forget(session: SavedSession): void {
    forgetSession(session);
    this.clearRoom();
    this.set({ session: null });
  }

  private clearRoom(): void {
    this.streamBuffer = [];
    this.set({ room: null, gameView: null });
  }

  configure = (input: ConfigureInput) => this.command((ack) => this.timed.emit('room:configure', input, ack));
  setTeam = (team: Team) => this.command((ack) => this.timed.emit('room:team', { team }, ack));
  startGame = () => this.command((ack) => this.timed.emit('game:start', ack));
  stopGame = () => this.command((ack) => this.timed.emit('game:stop', ack));

  private async command(send: (ack: (error: Error | null, result: Result<null>) => void) => void): Promise<void> {
    const result = await this.request(send);
    if (!result.ok) this.set({ notice: result.error.message });
  }

  dismissNotice = () => this.set({ notice: null });

  // ---------- Jogo ----------
  /** Devolve false, sem enviar nem guardar, se estiver sem conexão. */
  sendAction = (action: unknown): boolean => {
    if (!this.state.online || !this.socket.connected) return false;
    this.socket.emit('game:action', action);
    return true;
  };

  onStream = (listener: (event: unknown) => void): (() => void) => {
    this.streamListener = listener;
    const pending = this.streamBuffer;
    this.streamBuffer = [];
    pending.forEach(listener);
    return () => {
      if (this.streamListener === listener) this.streamListener = null;
    };
  };
}

