import type { ImpostorAction, MemoriaAction, MicoAction, PlayerSession, RabiscoAction, RabiscoStream, RabiscoView, Result, RoomView, SemfioAction, StopAction } from '@gamefamily/shared';
import { io, type Socket } from 'socket.io-client';
import { buildApp, type AppOptions } from '../../src/app';
import { seededRandom, testPersistence } from './fixtures';
import { ManualScheduler } from './manual-scheduler';

const WAIT_LIMIT_MS = 3000;

/** Servidor de verdade em porta livre, com o relógio das partidas na mão do teste. */
export async function startServer(options: Partial<AppOptions> = {}) {
  const scheduler = new ManualScheduler();
  const persistence = options.persistence ?? (await testPersistence());
  const errors: unknown[] = [];
  const app = buildApp({
    persistence,
    scheduler,
    random: seededRandom(42),
    lanAddresses: () => ['192.168.0.10'],
    onError: (error) => errors.push(error),
    ...options,
  });
  const port = await app.listen(0, '127.0.0.1');
  const clients: TestClient[] = [];
  return {
    app,
    scheduler,
    persistence,
    errors,
    url: `http://127.0.0.1:${port}`,
    async connect() {
      const client = new TestClient(`http://127.0.0.1:${port}`);
      clients.push(client);
      await client.until(() => client.socket.connected);
      return client;
    },
    async close() {
      for (const client of clients) client.socket.disconnect();
      await app.close();
    },
  };
}

export type LiveServer = Awaited<ReturnType<typeof startServer>>;

export class TestClient {
  readonly socket: Socket;
  readonly received: { event: string; payload: unknown }[] = [];
  session!: PlayerSession;

  constructor(url: string) {
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.onAny((event: string, payload: unknown) => this.received.push({ event, payload }));
  }

  /** Espera a condição valer, reavaliando a cada volta do loop de eventos. */
  async until(condition: () => unknown): Promise<void> {
    const limit = Date.now() + WAIT_LIMIT_MS;
    while (!condition()) {
      if (Date.now() > limit) throw new Error(`Tempo esgotado esperando: ${condition}`);
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
  }

  request<T = null>(event: string, ...args: unknown[]): Promise<Result<T>> {
    return this.socket.timeout(WAIT_LIMIT_MS).emitWithAck(event, ...args) as Promise<Result<T>>;
  }

  async enter(event: 'room:create' | 'room:join' | 'room:resume', input: unknown): Promise<PlayerSession> {
    const result = await this.request<PlayerSession>(event, input);
    if (!result.ok) throw new Error(result.error.message);
    this.session = result.data;
    return this.session;
  }

  act(action: RabiscoAction | StopAction | ImpostorAction | SemfioAction | MemoriaAction | MicoAction): void {
    this.socket.emit('game:action', action);
  }

  /** Garante que tudo o que este cliente enviou antes já foi processado e respondido. */
  async flush(): Promise<void> {
    await this.socket.timeout(WAIT_LIMIT_MS).emitWithAck('time:ping');
  }

  all<T>(event: string): T[] {
    return this.received.filter((item) => item.event === event).map((item) => item.payload as T);
  }

  get room(): RoomView {
    return this.all<RoomView>('room:state').at(-1)!;
  }

  get view(): RabiscoView {
    return this.all<RabiscoView>('game:view').at(-1)!;
  }

  get streams(): RabiscoStream[] {
    return this.all<RabiscoStream>('game:stream');
  }

  /** O desenho que este aparelho teria na tela no turno atual. */
  get canvas() {
    const mine = this.streams.filter((event) => event.turnId === this.view.turnId);
    return mine.slice(mine.map((event) => event.type).lastIndexOf('sync')).flatMap((event) => event.ops);
  }
}

/** Cria uma sala e coloca os jogadores nela, na ordem; o primeiro é o anfitrião. */
export async function openRoom(server: LiveServer, names: string[], settings: unknown = {}, gameId = 'rabisco'): Promise<TestClient[]> {
  const host = await server.connect();
  const { code } = await host.enter('room:create', { name: names[0] });
  const guests: TestClient[] = [];
  for (const name of names.slice(1)) {
    const guest = await server.connect();
    await guest.enter('room:join', { code: code.toLowerCase(), name });
    guests.push(guest);
  }
  await host.request('room:configure', { gameId, settings });
  return [host, ...guests];
}

export async function startMatch(players: TestClient[]): Promise<void> {
  const result = await players[0]!.request('game:start');
  if (!result.ok) throw new Error(result.error.message);
  for (const player of players) await player.until(() => player.view && player.room.status === 'playing');
}
