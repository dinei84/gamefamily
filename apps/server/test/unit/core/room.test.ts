import { ROOM_CODE_ALPHABET, type RoomView } from '@gamefamily/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { Connection } from '../../../src/core/connection';
import type { GameEffect, GameEvent, GameModule, GamePlayer, GameSession } from '../../../src/core/game';
import { DEFAULT_TIMINGS } from '../../../src/core/room';
import { RoomManager } from '../../../src/core/room-manager';
import type { Persistence } from '../../../src/persistence/types';
import { seededRandom, testPersistence } from '../../helpers/fixtures';
import { ManualScheduler } from '../../helpers/manual-scheduler';

/** Jogo mínimo: prova que a plataforma não depende do Rabisco. */
class CounterSession implements GameSession<string> {
  events: GameEvent<string>[] = [];
  over = false;
  deadline: number | null = null;
  constructor(readonly players: GamePlayer[]) {}

  handle(event: GameEvent<string>): GameEffect[] {
    this.events.push(event);
    if (event.type === 'timeout') this.deadline = null;
    if (event.type !== 'action') return [{ type: 'view' }];
    if (event.action === 'end') this.over = true;
    if (event.action === 'stream') return [{ type: 'stream', payload: 'traço', except: event.playerId }];
    if (event.action === 'whisper') return [{ type: 'streamTo', playerId: event.playerId, payload: 'psiu' }];
    return [{ type: 'view' }];
  }
  nextDeadline = () => this.deadline;
  viewFor = (playerId: string) => ({ for: playerId, over: this.over, events: this.events.length });
  syncFor = () => ['sync'];
  ranked = () => this.players;
  result = () =>
    this.over ? { ranking: this.ranked().map(({ id, name }) => ({ playerId: id, name, team: null, score: 0 })), teamScores: null } : null;
}

class FakeConnection implements Connection {
  rooms: RoomView[] = [];
  views: unknown[] = [];
  streams: unknown[] = [];
  log: string[] = [];
  wasReplaced = false;
  latencyMs = () => 42;
  sendRoom(room: RoomView) {
    this.rooms.push(room);
    this.log.push('room');
  }
  sendView(view: unknown) {
    this.views.push(view);
    this.log.push('view');
  }
  sendStream(event: unknown) {
    this.streams.push(event);
    this.log.push('stream');
  }
  replaced() {
    this.wasReplaced = true;
  }
  get room() {
    return this.rooms.at(-1)!;
  }
}

let scheduler: ManualScheduler;
let persistence: Persistence;
let rooms: RoomManager;
let session: CounterSession;
let gate: Promise<void>;
const onError = vi.fn();

const counter: GameModule<{ teams: boolean }, string> = {
  info: { id: 'counter', name: 'Contador', description: '', minPlayers: 2, maxPlayers: 4 },
  settingsSchema: z.object({ teams: z.boolean().default(false) }),
  actionSchema: z.string(),
  usesTeams: (settings) => settings.teams,
  startBlockedReason: (players) => (players.length < 2 ? 'Faltam jogadores.' : null),
  async createSession({ players }) {
    await gate;
    session = new CounterSession(players);
    return session;
  },
};

beforeEach(async () => {
  scheduler = new ManualScheduler();
  persistence = await testPersistence();
  gate = Promise.resolve();
  onError.mockClear();
  rooms = new RoomManager({
    games: new Map([['counter', counter]]),
    persistence,
    scheduler,
    random: seededRandom(1),
    timings: DEFAULT_TIMINGS,
    onError,
  });
});

function createRoom(name = 'Ana') {
  const connection = new FakeConnection();
  const { room, session: credentials } = rooms.create({ name }, connection);
  room.configure(credentials.playerId, 'counter', undefined);
  const enter = (guest: string) => {
    const guestConnection = new FakeConnection();
    const entry = rooms.join({ code: room.code, name: guest }, guestConnection);
    return { ...entry.session, connection: guestConnection };
  };
  return { room, host: { ...credentials, connection }, enter };
}

const names = (room: RoomView) => room.players.map((player) => player.name);
const hostOf = (room: RoomView) => room.players.find((player) => player.isHost)?.name;
const code = (expected: string) => expect.objectContaining({ code: expected });

describe('entrada na sala', () => {
  it('gera códigos válidos e únicos', () => {
    const codes = Array.from({ length: 200 }, () => createRoom().room.code);
    expect(new Set(codes).size).toBe(200);
    for (const value of codes) expect([...value].every((char) => ROOM_CODE_ALPHABET.includes(char))).toBe(true);
  });

  it('sorteia outro código em caso de colisão', () => {
    const values = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5];
    const manager = new RoomManager({
      games: new Map([['counter', counter]]),
      persistence,
      scheduler,
      random: () => values.shift()!,
      timings: DEFAULT_TIMINGS,
      onError,
    });
    const create = () => manager.create({ name: 'Ana' }, new FakeConnection()).room.code;
    expect(create()).toBe('AAAA');
    expect(create()).not.toBe('AAAA');
  });

  it('avisa a todos, define o anfitrião e nunca envia tokens', () => {
    const { host, enter } = createRoom();
    const bia = enter('Bia');
    expect(names(host.connection.room)).toEqual(['Ana', 'Bia']);
    expect(hostOf(bia.connection.room)).toBe('Ana');
    const sent = JSON.stringify([host.connection.rooms, bia.connection.rooms]);
    expect(sent).not.toContain(host.token);
    expect(sent).not.toContain(bia.token);
  });

  it('recusa nome repetido sem diferenciar caixa e acentos', () => {
    const { enter } = createRoom('José');
    expect(() => enter('JOSE')).toThrow(code('NAME_TAKEN'));
  });

  it('recusa sala cheia, sala inexistente e jogo inexistente', () => {
    const { enter } = createRoom();
    ['b', 'c', 'd'].forEach(enter);
    expect(() => enter('e')).toThrow(code('ROOM_FULL'));
    expect(() => rooms.join({ code: '????', name: 'x' }, new FakeConnection())).toThrow(code('ROOM_NOT_FOUND'));
    const { room, host } = createRoom();
    expect(() => room.configure(host.playerId, 'nada', {})).toThrow(code('GAME_NOT_FOUND'));
  });

  it('abre sem jogo: dá para entrar, mas não para começar', async () => {
    const connection = new FakeConnection();
    const { room, session: host } = rooms.create({ name: 'Ana' }, connection);
    rooms.join({ code: room.code, name: 'Bia' }, new FakeConnection());
    expect(connection.room).toMatchObject({ gameId: null, usesTeams: false, startBlockedReason: 'Escolha um jogo para começar.' });
    await expect(room.start(host.playerId)).rejects.toThrow(code('CANNOT_START'));
    room.configure(host.playerId, 'counter', undefined);
    expect(connection.room).toMatchObject({ gameId: 'counter', settings: { teams: false }, startBlockedReason: null });
  });

  it('voltar a um jogo recupera as últimas regras dele', () => {
    const { room, host } = createRoom();
    room.configure(host.playerId, 'counter', { teams: true });
    room.configure(host.playerId, 'counter', undefined);
    expect(host.connection.room.settings).toEqual({ teams: true });
  });

  it('equilibra as equipes', () => {
    const { room, host, enter } = createRoom();
    enter('Bia');
    enter('Caio');
    expect(room.view().players.map((player) => player.team)).toEqual(['A', 'B', 'A']);
    room.setTeam(host.playerId, 'B');
    enter('Davi');
    expect(room.view().players.at(-1)!.team).toBe('A');
  });
});

describe('configuração', () => {
  it('só o anfitrião configura, só no lobby e com valores válidos', async () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    expect(() => room.configure(bia.playerId, 'counter', {})).toThrow(code('NOT_HOST'));
    expect(() => room.configure(host.playerId, 'nada', {})).toThrow(code('GAME_NOT_FOUND'));
    expect(() => room.configure(host.playerId, 'counter', { teams: 1 })).toThrow(code('INVALID_INPUT'));
    room.configure(host.playerId, 'counter', { teams: true });
    expect(bia.connection.room).toMatchObject({ usesTeams: true, settings: { teams: true } });
    await room.start(host.playerId);
    expect(() => room.configure(host.playerId, 'counter', {})).toThrow(code('WRONG_STATUS'));
    expect(() => room.setTeam(bia.playerId, 'A')).toThrow(code('WRONG_STATUS'));
  });

  it('informa por que não dá para começar', async () => {
    const { room, host, enter } = createRoom();
    expect(host.connection.room.startBlockedReason).toBe('Faltam jogadores.');
    await expect(room.start(host.playerId)).rejects.toThrow(code('CANNOT_START'));
    const bia = enter('Bia');
    expect(host.connection.room.startBlockedReason).toBeNull();
    await expect(room.start(bia.playerId)).rejects.toThrow(code('NOT_HOST'));
  });
});

describe('ausências', () => {
  it('no lobby, remove quem ficou 5 min desconectado', () => {
    const { room, enter } = createRoom();
    const bia = enter('Bia');
    room.disconnect(bia.playerId, bia.connection);
    expect(room.view().players[1]).toMatchObject({ name: 'Bia', connected: false });
    scheduler.advance(5 * 60_000 - 1);
    expect(names(room.view())).toEqual(['Ana', 'Bia']);
    scheduler.advance(1);
    expect(names(room.view())).toEqual(['Ana']);
    expect(() => room.resume(bia.token, new FakeConnection())).toThrow(code('SESSION_NOT_FOUND'));
  });

  it('quem caiu e perdeu a sessão recupera o lugar pelo nome, e o token antigo deixa de valer', async () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    await room.start(host.playerId);
    room.disconnect(bia.playerId, bia.connection);
    const back = enter('bia');
    expect(back.playerId).toBe(bia.playerId);
    expect(back.token).not.toBe(bia.token);
    expect(room.view().players).toHaveLength(2);
    expect(back.connection.views).not.toHaveLength(0);
    expect(() => room.resume(bia.token, new FakeConnection())).toThrow(code('SESSION_NOT_FOUND'));
  });

  it('quem volta a tempo não é removido', () => {
    const { room, enter } = createRoom();
    const bia = enter('Bia');
    room.disconnect(bia.playerId, bia.connection);
    scheduler.advance(4 * 60_000);
    expect(room.resume(bia.token, new FakeConnection()).playerId).toBe(bia.playerId);
    scheduler.advance(4 * 60_000);
    expect(names(room.view())).toEqual(['Ana', 'Bia']);
  });

  it('durante a partida ninguém é removido; o prazo começa quando ela acaba', async () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    room.disconnect(bia.playerId, bia.connection);
    await room.start(host.playerId);
    scheduler.advance(20 * 60_000);
    room.action(host.playerId, 'end');
    scheduler.advance(5 * 60_000 - 1);
    expect(names(room.view())).toEqual(['Ana', 'Bia']);
    scheduler.advance(1);
    expect(names(room.view())).toEqual(['Ana']);
  });

  it('anfitrião ausente por 20 s passa a função ao conectado mais antigo', () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    enter('Caio');
    room.disconnect(bia.playerId, bia.connection);
    room.disconnect(host.playerId, host.connection);
    scheduler.advance(19_999);
    expect(hostOf(room.view())).toBe('Ana');
    scheduler.advance(1);
    expect(hostOf(room.view())).toBe('Caio');
    room.resume(host.token, new FakeConnection());
    expect(hostOf(room.view())).toBe('Caio');
  });

  it('anfitrião que sai passa a função na hora', () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    room.leave(host.playerId);
    expect(hostOf(bia.connection.room)).toBe('Bia');
    expect(() => room.leave(host.playerId)).toThrow(code('NOT_IN_ROOM'));
  });

  it('sem ninguém conectado, o primeiro a voltar depois de 20 s vira anfitrião', () => {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    room.disconnect(host.playerId, host.connection);
    room.disconnect(bia.playerId, bia.connection);
    scheduler.advance(30_000);
    room.resume(bia.token, new FakeConnection());
    expect(hostOf(room.view())).toBe('Bia');
  });

  it('herdeiro ausente também perde a função após 20 s', () => {
    const { room, host, enter } = createRoom();
    const [bia, caio] = [enter('Bia'), enter('Caio')];
    room.disconnect(bia.playerId, bia.connection);
    room.disconnect(caio.playerId, caio.connection);
    room.leave(host.playerId);
    room.resume(caio.token, new FakeConnection());
    expect(hostOf(room.view())).toBe('Bia');
    scheduler.advance(20_000);
    expect(hostOf(room.view())).toBe('Caio');
  });

  it('apaga a sala após 10 min sem ninguém conectado, sem deixar temporizadores', () => {
    const { room, host } = createRoom();
    room.disconnect(host.playerId, host.connection);
    scheduler.advance(599_999);
    const visitor = new FakeConnection();
    const { session: visitorSession } = rooms.join({ code: room.code, name: 'Bia' }, visitor);
    expect(hostOf(visitor.room)).toBe('Bia');
    scheduler.advance(1);
    room.disconnect(visitorSession.playerId, visitor);
    scheduler.advance(600_000);
    expect(() => rooms.join({ code: room.code, name: 'Caio' }, visitor)).toThrow(code('ROOM_NOT_FOUND'));
    expect(scheduler.pending).toBe(0);
  });
});

describe('partida', () => {
  async function playing() {
    const { room, host, enter } = createRoom();
    const bia = enter('Bia');
    await room.start(host.playerId);
    return { room, host, bia, enter };
  }

  it('envia estado, visão individual e sincronização ao começar', async () => {
    const { host, bia } = await playing();
    expect(host.connection.room.status).toBe('playing');
    expect(host.connection.log.slice(-3)).toEqual(['room', 'view', 'stream']);
    expect(bia.connection.views).toEqual([{ for: bia.playerId, over: false, events: 0 }]);
  });

  it('distribui os efeitos aos destinatários certos', async () => {
    const { room, host, bia } = await playing();
    room.action(host.playerId, 'stream');
    room.action(host.playerId, 'whisper');
    expect(host.connection.streams).toEqual(['sync', 'psiu']);
    expect(bia.connection.streams).toEqual(['sync', 'traço']);
    expect(session.events[0]).toEqual({ type: 'action', playerId: host.playerId, action: 'stream', latencyMs: 42, fromHost: true });
  });

  it('ignora ação inválida ou fora da partida', async () => {
    const { room, host } = createRoom();
    room.action(host.playerId, 'x');
    const other = await playing();
    other.room.action(other.host.playerId, { inesperado: true });
    expect(session.events).toEqual([]);
  });

  it('acorda o jogo no prazo pedido', async () => {
    const { room, host } = await playing();
    session.deadline = scheduler.now() + 1000;
    room.action(host.playerId, 'x');
    scheduler.advance(999);
    expect(session.events).toHaveLength(1);
    scheduler.advance(1);
    expect(session.events.at(-1)).toEqual({ type: 'timeout' });
  });

  it('defeito do jogo ao acordar é registrado sem derrubar o processo', async () => {
    const { room, host } = await playing();
    session.deadline = scheduler.now() + 1000;
    room.action(host.playerId, 'x');
    session.handle = () => {
      throw new Error('defeito no jogo');
    };
    scheduler.advance(1000);
    expect(onError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'defeito no jogo' }));
  });

  it('avisa o jogo de entradas, quedas, voltas e saídas', async () => {
    const { room, bia, enter } = await playing();
    const caio = enter('Caio');
    expect(caio.connection.log.at(-1)).toBe('stream');
    room.disconnect(bia.playerId, bia.connection);
    room.resume(bia.token, new FakeConnection());
    room.leave(bia.playerId);
    expect(session.events).toEqual([
      { type: 'join', player: { id: caio.playerId, name: 'Caio', team: 'A', connected: true } },
      { type: 'connection', playerId: bia.playerId, connected: false },
      { type: 'connection', playerId: bia.playerId, connected: true },
      { type: 'leave', playerId: bia.playerId },
    ]);
  });

  it('nova conexão substitui a antiga sem que o jogo perceba', async () => {
    const { room, bia } = await playing();
    const second = new FakeConnection();
    room.resume(bia.token, second);
    expect(bia.connection.wasReplaced).toBe(true);
    expect(second.log).toEqual(['room', 'view', 'stream']);
    room.disconnect(bia.playerId, bia.connection);
    expect(room.view().players[1]!.connected).toBe(true);
    expect(session.events).toEqual([]);
  });

  it('retomar pela mesma conexão só reenvia o estado', async () => {
    const { room, bia } = await playing();
    room.resume(bia.token, bia.connection);
    expect(bia.connection.wasReplaced).toBe(false);
    expect(bia.connection.log.slice(-3)).toEqual(['room', 'view', 'stream']);
  });

  it('salva o resultado uma única vez e mantém a visão final disponível', async () => {
    const { room, host, bia, enter } = await playing();
    const save = vi.spyOn(persistence.matches, 'save');
    room.action(host.playerId, 'end');
    room.action(host.playerId, 'end');
    room.leave(bia.playerId);
    expect(save).toHaveBeenCalledTimes(1);
    expect(await persistence.matches.listRecent(5)).toMatchObject([{ gameId: 'counter', roomCode: room.code }]);
    expect(host.connection.room.status).toBe('finished');
    expect(enter('Caio').connection.views).toMatchObject([{ over: true }]);
  });

  it('partida que termina com uma pessoa só não entra no histórico', async () => {
    const { room, host } = await playing();
    const save = vi.spyOn(persistence.matches, 'save');
    session.ranked = () => session.players.slice(0, 1);
    room.action(host.playerId, 'end');
    expect(room.view().status).toBe('finished');
    expect(save).not.toHaveBeenCalled();
  });

  it('falha ao salvar não derruba a sala', async () => {
    const { room, host } = await playing();
    vi.spyOn(persistence.matches, 'save').mockRejectedValue(new Error('disco cheio'));
    room.action(host.playerId, 'end');
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(room.view().status).toBe('finished');
  });

  it('recomeça depois do fim com os jogadores atuais', async () => {
    const { room, host, enter } = await playing();
    room.action(host.playerId, 'end');
    enter('Caio');
    await room.start(host.playerId);
    expect(room.view().status).toBe('playing');
    expect(session.players.map((player) => player.name)).toEqual(['Ana', 'Bia', 'Caio']);
  });

  it('parar volta ao lobby, sem resultado nem prazos pendentes', async () => {
    const { room, host, bia } = await playing();
    session.deadline = scheduler.now() + 1000;
    room.action(host.playerId, 'x');
    expect(() => room.stop(bia.playerId)).toThrow(code('NOT_HOST'));
    room.stop(host.playerId);
    expect(room.view().status).toBe('lobby');
    expect(scheduler.pending).toBe(0);
    expect(await persistence.matches.listRecent(1)).toEqual([]);
    expect(() => room.stop(host.playerId)).toThrow(code('WRONG_STATUS'));
  });
});

describe('início assíncrono', () => {
  function closedGate() {
    let open!: () => void;
    gate = new Promise((resolve) => (open = resolve));
    return open;
  }

  it('recusa dois inícios e mudanças enquanto a partida começa', async () => {
    const open = closedGate();
    const { room, host, enter } = createRoom();
    enter('Bia');
    const starting = room.start(host.playerId);
    await expect(room.start(host.playerId)).rejects.toThrow(code('WRONG_STATUS'));
    expect(() => room.setTeam(host.playerId, 'B')).toThrow(code('WRONG_STATUS'));
    open();
    await starting;
    await expect(room.start(host.playerId)).rejects.toThrow(code('WRONG_STATUS'));
  });

  it('quem entra, cai ou sai durante o início chega ao jogo depois', async () => {
    const open = closedGate();
    const { room, host, enter } = createRoom();
    const [bia, caio] = [enter('Bia'), enter('Caio')];
    const starting = room.start(host.playerId);
    const davi = enter('Davi');
    room.leave(bia.playerId);
    room.disconnect(caio.playerId, caio.connection);
    open();
    await starting;
    expect(session.players).toHaveLength(3);
    expect(session.events.map((event) => event.type)).toEqual(['join', 'leave', 'connection']);
    expect(davi.connection.views.at(-1)).toMatchObject({ for: davi.playerId });
  });

  it('partida que acaba com as saídas ocorridas durante o início é salva uma única vez', async () => {
    const open = closedGate();
    const { room, host, enter } = createRoom();
    const [bia, caio] = [enter('Bia'), enter('Caio')];
    const save = vi.spyOn(persistence.matches, 'save');
    vi.spyOn(counter, 'createSession').mockImplementationOnce(async ({ players }) => {
      await gate;
      session = new CounterSession(players);
      session.handle = () => {
        session.over = true;
        return [];
      };
      return session;
    });
    const starting = room.start(host.playerId);
    room.leave(bia.playerId);
    room.leave(caio.playerId);
    open();
    await starting;
    expect(room.view().status).toBe('finished');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('se a criação falha, a sala continua no lobby e pode tentar de novo', async () => {
    const { room, host, enter } = createRoom();
    enter('Bia');
    gate = Promise.reject(new Error('banco fora do ar'));
    await expect(room.start(host.playerId)).rejects.toThrow('banco fora do ar');
    expect(room.view().status).toBe('lobby');
    gate = Promise.resolve();
    await room.start(host.playerId);
    expect(room.view().status).toBe('playing');
  });

  it('sala fechada durante o início não ganha partida', async () => {
    const open = closedGate();
    const { room, host, enter } = createRoom();
    enter('Bia');
    const starting = room.start(host.playerId);
    rooms.close();
    open();
    await starting;
    expect(room.view().status).toBe('lobby');
    expect(scheduler.pending).toBe(0);
  });
});
