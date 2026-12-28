import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { GameModule } from './core/game';
import { DEFAULT_TIMINGS, type RoomTimings } from './core/room';
import { RoomManager } from './core/room-manager';
import { systemScheduler, type ErrorHandler, type Scheduler } from './core/scheduler';
import { GAMES } from './games';
import type { Persistence } from './persistence/types';
import { createHttp } from './transport/http';
import { listLanAddresses } from './transport/lan';
import { attachSockets, type SocketTimings } from './transport/sockets';

export interface AppOptions {
  persistence: Persistence;
  games?: GameModule[];
  scheduler?: Scheduler;
  random?: () => number;
  roomTimings?: RoomTimings;
  socketTimings?: SocketTimings;
  webDist?: string;
  lanAddresses?: () => string[];
  onError?: ErrorHandler;
}

const DEFAULT_WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

export function buildApp({
  persistence,
  games = GAMES,
  scheduler = systemScheduler,
  random = Math.random,
  roomTimings = DEFAULT_TIMINGS,
  socketTimings,
  webDist = DEFAULT_WEB_DIST,
  lanAddresses = listLanAddresses,
  onError = console.error,
}: AppOptions) {
  const rooms = new RoomManager({
    games: new Map(games.map((game) => [game.info.id, game])),
    persistence,
    scheduler,
    random,
    timings: roomTimings,
    onError,
  });
  const port = () => (http.server.address() as AddressInfo | null)?.port ?? 0;
  const lanUrls = () => lanAddresses().map((address) => `http://${address}:${port()}`);
  const http = createHttp({ games: games.map(({ info }) => info), matches: persistence.matches, lanUrls, webDist });
  const io = attachSockets(http.server, { rooms, scheduler, onError, timings: socketTimings });

  // Sockets abertos impediriam o Fastify de encerrar.
  http.addHook('preClose', async () => {
    io.disconnectSockets(true);
    // Alcança também conexões que ainda não entraram no Socket.IO, que a linha acima não vê.
    io.engine.close();
  });
  http.addHook('onClose', async () => {
    rooms.close();
    await persistence.close();
  });

  return {
    http,
    lanUrls,
    /** Devolve a porta em uso (útil com porta 0). */
    async listen(requestedPort: number, host = '0.0.0.0'): Promise<number> {
      await http.listen({ port: requestedPort, host });
      return port();
    },
    close: () => http.close(),
  };
}

export type App = ReturnType<typeof buildApp>;
