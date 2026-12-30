import type { RabiscoScore, RabiscoView, Result, RoomView } from '@gamefamily/shared';
import type { GameSocket } from '../src/platform/client';

type Listener = (...args: any[]) => void;

/** Socket falso: os testes decidem quando conecta, cai e o que o servidor responde. */
export class FakeSocket {
  connected = false;
  sendBuffer: unknown[] = [];
  sent: { event: string; args: unknown[] }[] = [];
  connectCalls = 0;
  /** Resposta por evento; sem resposta definida, o pedido expira. */
  replies: Record<string, (...args: any[]) => unknown> = { 'time:ping': () => Date.now() };
  private listeners = new Map<string, Listener[]>();

  on(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }
  receive(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) listener(...args);
  }
  connect() {
    this.connectCalls++;
    return this;
  }
  disconnect() {
    this.drop();
    return this;
  }
  open() {
    this.connected = true;
    this.receive('connect');
  }
  drop(reason = 'transport close') {
    if (!this.connected) return;
    this.connected = false;
    this.receive('disconnect', reason);
  }
  emit(event: string, ...args: unknown[]) {
    this.sent.push({ event, args });
    return this;
  }
  timeout() {
    return {
      emit: (event: string, ...args: unknown[]) => {
        const ack = args.pop() as (error: Error | null, reply?: unknown) => void;
        this.sent.push({ event, args });
        const reply = this.replies[event];
        queueMicrotask(() => (reply ? ack(null, reply(...args)) : ack(new Error('timeout'))));
      },
    };
  }
  sentOf(event: string) {
    return this.sent.filter((entry) => entry.event === event).map((entry) => entry.args);
  }
  get asSocket() {
    return this as unknown as GameSocket;
  }
}

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: any, message = 'falhou'): Result<never> => ({ ok: false, error: { code, message } });

export const roomView = (patch: Partial<RoomView> = {}): RoomView => ({
  code: 'ABCD',
  status: 'lobby',
  gameId: 'rabisco',
  settings: { mode: 'solo', theme: 'Sortido', rounds: 2, drawSeconds: 90 },
  usesTeams: false,
  startBlockedReason: null,
  players: [
    { id: 'ana', name: 'Ana', team: 'A', connected: true, isHost: true },
    { id: 'bia', name: 'Bia', team: 'B', connected: true, isHost: false },
  ],
  ...patch,
});

export const score = (patch: Partial<RabiscoScore> & { playerId: string }): RabiscoScore => ({
  name: patch.playerId,
  team: 'A',
  connected: true,
  score: 0,
  turnPoints: 0,
  guessed: false,
  ...patch,
});

export const gameView = (patch: Partial<RabiscoView> = {}): RabiscoView => ({
  gameId: 'rabisco',
  phase: 'drawing',
  settings: { mode: 'solo', theme: 'Sortido', rounds: 2, drawSeconds: 90 },
  turnId: 1,
  round: 1,
  totalRounds: 2,
  drawer: { id: 'bia', name: 'Bia', team: 'B' },
  role: 'guesser',
  deadline: Date.now() + 60_000,
  serverNow: Date.now(),
  options: null,
  word: null,
  mask: '____ __ ____',
  difficulty: 'medium',
  category: 'Comidas',
  startBy: null,
  latePenalty: 0,
  feed: [],
  lastGuess: null,
  scores: [score({ playerId: 'ana', name: 'Ana' }), score({ playerId: 'bia', name: 'Bia', team: 'B' })],
  teamScores: null,
  ...patch,
});
