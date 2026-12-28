import { beforeEach, describe, expect, test, vi } from 'vitest';
import { RoomClient } from '../../src/platform/client';
import { loadDeviceSession, loadTabSession, saveSession } from '../../src/platform/session';
import { FakeSocket, fail, ok, roomView } from '../helpers';

const credentials = { code: 'ABCD', playerId: 'ana', token: 'segredo' };
const saved = { ...credentials, name: 'Ana' };
const settle = () => vi.waitFor(() => new Promise((r) => setTimeout(r, 0)));

let socket: FakeSocket;
beforeEach(() => {
  socket = new FakeSocket();
});

const clientInRoom = async () => {
  socket.replies['room:resume'] = () => ok(credentials);
  saveSession(saved);
  const client = new RoomClient(socket.asSocket);
  socket.open();
  await settle();
  socket.receive('room:state', roomView({ status: 'playing' }));
  return client;
};

describe('entrada', () => {
  test('criar sala guarda a sessão na aba e no aparelho', async () => {
    socket.replies['room:create'] = () => ok(credentials);
    const client = new RoomClient(socket.asSocket, null);
    socket.open();
    await client.create('Ana', 'rabisco');
    expect(client.getState().session).toEqual(saved);
    expect(loadTabSession()).toEqual(saved);
    expect(loadDeviceSession()).toEqual(saved);
  });

  test('erro do servidor é devolvido e nada é guardado', async () => {
    socket.replies['room:join'] = () => fail('NAME_TAKEN', 'Nome em uso');
    const client = new RoomClient(socket.asSocket, null);
    socket.open();
    expect(await client.join('Ana', 'ABCD')).toMatchObject({ ok: false, error: { message: 'Nome em uso' } });
    expect(client.getState().session).toBeNull();
    expect(loadTabSession()).toBeNull();
  });

  test('sem conexão responde na hora, sem emitir', async () => {
    const client = new RoomClient(socket.asSocket, null);
    expect(await client.join('Ana', 'ABCD')).toMatchObject({ ok: false });
    expect(socket.sent).toEqual([]);
  });
});

describe('reconexão', () => {
  test('recarregar a página retoma a sala sozinho', async () => {
    const client = await clientInRoom();
    expect(socket.sentOf('room:resume')).toEqual([[{ code: 'ABCD', token: 'segredo' }]]);
    expect(client.getState().online).toBe(true);
  });

  test('uma aba nova não retoma sozinha', async () => {
    saveSession(saved);
    sessionStorage.clear();
    const client = new RoomClient(socket.asSocket);
    socket.open();
    await settle();
    expect(socket.sentOf('room:resume')).toEqual([]);
    expect(client.getState().session).toBeNull();
    expect(loadDeviceSession()).toEqual(saved);
  });

  test('queda no meio do jogo: mantém a sala na tela, segura ações e retoma', async () => {
    const client = await clientInRoom();
    socket.sendBuffer = ['velho'];
    socket.drop();
    expect(client.getState()).toMatchObject({ online: false, room: { code: 'ABCD' } });
    expect(client.sendAction({ type: 'x' })).toBe(false);
    expect(socket.sendBuffer).toEqual([]);

    socket.open();
    expect(client.sendAction({ type: 'x' })).toBe(false); // conectou, mas ainda não voltou à sala
    await settle();
    expect(client.sendAction({ type: 'x' })).toBe(true);
    expect(socket.sentOf('game:action')).toHaveLength(1);
    expect(socket.sentOf('room:resume')).toHaveLength(2);
  });

  test('servidor fechado de propósito: continua tentando voltar', async () => {
    await clientInRoom();
    socket.drop(); // queda comum: o próprio socket.io insiste
    expect(socket.connectCalls).toBe(0);
    socket.open();
    socket.drop('io server disconnect');
    expect(socket.connectCalls).toBe(1);
  });

  test.each(['ROOM_NOT_FOUND', 'SESSION_NOT_FOUND'])('%s volta ao início com um aviso', async (code) => {
    socket.replies['room:resume'] = () => fail(code);
    saveSession(saved);
    const client = new RoomClient(socket.asSocket);
    socket.open();
    await settle();
    expect(client.getState()).toMatchObject({ session: null, room: null, online: true });
    expect(client.getState().notice).toContain('ABCD');
    expect(loadTabSession()).toBeNull();
    expect(loadDeviceSession()).toBeNull();
  });

  test('sessão assumida por outra aba não é disputada de volta', async () => {
    const client = await clientInRoom();
    socket.receive('session:replaced');
    socket.drop();
    socket.open();
    await client.wake();
    await settle();
    expect(client.getState().replaced).toBe(true);
    expect(socket.sentOf('room:resume')).toHaveLength(1);
    expect(loadTabSession()).toBeNull();

    await client.resume(client.getState().session!);
    expect(client.getState()).toMatchObject({ replaced: false, online: true });
  });

  test('ao acordar com a conexão morta, reconecta', async () => {
    const client = await clientInRoom();
    delete socket.replies['time:ping'];
    await client.wake();
    expect(socket.connected).toBe(false);
    expect(socket.connectCalls).toBe(1);
  });
});

test('sair apaga a sessão e volta ao início', async () => {
  const client = await clientInRoom();
  socket.replies['room:leave'] = () => ok(null);
  await client.leave();
  expect(client.getState()).toMatchObject({ session: null, room: null });
  expect(loadDeviceSession()).toBeNull();
});

test('sair não apaga a sessão que outra aba gravou no aparelho', async () => {
  const client = await clientInRoom();
  const other = { ...saved, token: 'outro', name: 'Bia' };
  localStorage.setItem('gamefamily:last-session', JSON.stringify(other));
  await client.leave();
  expect(loadDeviceSession()).toEqual(other);
});

describe('eventos do jogo', () => {
  test('o que chega antes da tela é entregue quando ela abre, em ordem', async () => {
    const client = await clientInRoom();
    socket.receive('game:stream', 1);
    socket.receive('game:stream', 2);
    const seen: unknown[] = [];
    client.onStream((e) => seen.push(e));
    socket.receive('game:stream', 3);
    expect(seen).toEqual([1, 2, 3]);
  });

  test('voltar ao lobby descarta a visão e os eventos do jogo anterior', async () => {
    const client = await clientInRoom();
    socket.receive('game:view', { a: 1 });
    socket.receive('game:stream', 1);
    socket.receive('room:state', roomView({ status: 'lobby' }));
    const seen: unknown[] = [];
    client.onStream((e) => seen.push(e));
    expect(seen).toEqual([]);
    expect(client.getState().gameView).toBeNull();
  });

  test('comando recusado vira aviso', async () => {
    const client = await clientInRoom();
    socket.replies['game:start'] = () => fail('CANNOT_START', 'Falta gente');
    await client.startGame();
    expect(client.getState().notice).toBe('Falta gente');
  });
});
