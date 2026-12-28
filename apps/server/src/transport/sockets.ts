import type { Server as HttpServer } from 'node:http';
import {
  configureSchema,
  createRoomSchema,
  joinRoomSchema,
  resumeRoomSchema,
  setTeamSchema,
  type ClientToServerEvents,
  type Result,
  type ServerToClientEvents,
} from '@gamefamily/shared';
import { Server, type Socket } from 'socket.io';
import type { ZodType } from 'zod';
import type { Connection } from '../core/connection';
import { AppError } from '../core/errors';
import type { Room } from '../core/room';
import type { RoomEntry, RoomManager } from '../core/room-manager';
import type { ErrorHandler, Scheduler } from '../core/scheduler';
import { LatencyTracker } from './latency';
import { RateLimiter } from './rate-limiter';

export interface SocketTimings {
  pingIntervalMs: number;
  pingTimeoutMs: number;
}

interface SocketDeps {
  rooms: RoomManager;
  scheduler: Scheduler;
  onError: ErrorHandler;
  timings?: SocketTimings;
}

/** Comporta o maior lote de traços que o contrato permite; acima disso a conexão é fechada. */
const MAX_MESSAGE_BYTES = 200_000;

type RequestEvent = Exclude<keyof ClientToServerEvents, 'game:action' | 'time:ping'>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function attachSockets(httpServer: HttpServer, deps: SocketDeps): Server {
  const { pingIntervalMs, pingTimeoutMs } = deps.timings ?? { pingIntervalMs: 3000, pingTimeoutMs: 6000 };
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    transports: ['websocket'],
    serveClient: false,
    perMessageDeflate: false,
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    pingInterval: pingIntervalMs,
    pingTimeout: pingTimeoutMs,
  });
  io.on('connection', (socket) => handleSocket(socket, deps));
  return io;
}

function handleSocket(socket: GameSocket, { rooms, scheduler, onError }: SocketDeps): void {
  const latency = trackLatency(socket);
  const startedAt = performance.now();
  const requestLimit = new RateLimiter(10, 20, startedAt);
  const actionLimit = new RateLimiter(60, 300, startedAt);
  const guessLimit = new RateLimiter(5, 10, startedAt);
  let seat: { room: Room; playerId: string } | null = null;

  const connection: Connection = {
    latencyMs: () => latency.oneWayMs(),
    sendRoom: (room) => socket.emit('room:state', room),
    sendView: (view) => socket.emit('game:view', view),
    sendStream: (event) => socket.emit('game:stream', event),
    replaced: () => {
      seat = null;
      socket.emit('session:replaced');
    },
  };

  const sit = ({ room, session }: RoomEntry) => {
    const previous = seat;
    seat = { room, playerId: session.playerId };
    if (previous && previous.playerId !== session.playerId) previous.room.leave(previous.playerId);
    return session;
  };
  const requireSeat = () => {
    if (!seat) throw new AppError('NOT_IN_ROOM', 'Você não está em uma sala.');
    return seat;
  };

  const requests: Record<RequestEvent, (input: unknown) => unknown> = {
    'room:create': (input) => sit(rooms.create(parse(createRoomSchema, input), connection)),
    'room:join': (input) => sit(rooms.join(parse(joinRoomSchema, input), connection)),
    'room:resume': (input) => sit(rooms.resume(parse(resumeRoomSchema, input), connection)),
    'room:leave': () => {
      const { room, playerId } = requireSeat();
      seat = null;
      room.leave(playerId);
    },
    'room:configure': (input) => {
      const { room, playerId } = requireSeat();
      const { gameId, settings } = parse(configureSchema, input);
      room.configure(playerId, gameId, settings);
    },
    'room:team': (input) => {
      const { room, playerId } = requireSeat();
      room.setTeam(playerId, parse(setTeamSchema, input).team);
    },
    'game:start': () => {
      const { room, playerId } = requireSeat();
      return room.start(playerId);
    },
    'game:stop': () => {
      const { room, playerId } = requireSeat();
      room.stop(playerId);
    },
  };

  // Os argumentos vêm da rede: nada garante que sigam os tipos do contrato.
  const untyped = socket as unknown as Socket;
  for (const [event, handler] of Object.entries(requests)) {
    untyped.on(event, async (...args: unknown[]) => {
      let result: Result<unknown>;
      try {
        if (!requestLimit.allow(performance.now())) {
          throw new AppError('INVALID_INPUT', 'Muitas ações seguidas. Aguarde um instante.');
        }
        result = { ok: true, data: (await handler(args[0])) ?? null };
      } catch (error) {
        result = { ok: false, error: toErrorBody(error, onError) };
      }
      const ack = args.at(-1);
      if (typeof ack === 'function') ack(result);
    });
  }

  untyped.on('game:action', (input: unknown) => {
    const now = performance.now();
    if (!seat || !actionLimit.allow(now) || (isGuess(input) && !guessLimit.allow(now))) return;
    try {
      seat.room.action(seat.playerId, input);
    } catch (error) {
      onError(error);
    }
  });

  untyped.on('time:ping', (ack: unknown) => {
    if (typeof ack === 'function' && actionLimit.allow(performance.now())) ack(scheduler.now());
  });

  socket.on('disconnect', () => {
    try {
      seat?.room.disconnect(seat.playerId, connection);
    } catch (error) {
      onError(error);
    }
  });
}

function trackLatency(socket: GameSocket): LatencyTracker {
  const latency = new LatencyTracker();
  socket.conn.on('packetCreate', ({ type }: { type: string }) => {
    if (type === 'ping') latency.pingSent(performance.now());
  });
  socket.conn.on('packet', ({ type }: { type: string }) => {
    if (type === 'pong') latency.pongReceived(performance.now());
  });
  return latency;
}

const isGuess = (input: unknown) => (input as { type?: unknown } | null | undefined)?.type === 'guess';

const FIELD_MESSAGES: Record<string, string> = {
  name: 'Digite um nome de até 16 caracteres.',
  code: 'O código da sala tem 4 caracteres.',
};

function parse<T>(schema: ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const field = String(parsed.error.issues[0]?.path[0]);
  throw new AppError('INVALID_INPUT', FIELD_MESSAGES[field] ?? 'Dados inválidos.');
}

function toErrorBody(error: unknown, onError: ErrorHandler) {
  if (error instanceof AppError) return { code: error.code, message: error.message };
  onError(error);
  return { code: 'INTERNAL' as const, message: 'Algo deu errado no servidor. Tente novamente.' };
}
