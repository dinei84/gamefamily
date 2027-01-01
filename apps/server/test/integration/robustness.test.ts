import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, get as httpGet } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STROKE } from '../helpers/fixtures';
import { openRoom, startMatch, startServer, type LiveServer, type TestClient } from '../helpers/live';

let server: LiveServer;
beforeEach(async () => {
  server = await startServer({ webDist: '/inexistente' });
});
afterEach(() => server.close());

const REQUESTS = ['room:create', 'room:join', 'room:resume', 'room:configure', 'room:team', 'room:leave', 'game:start', 'game:stop'];

describe('entradas inválidas', () => {
  it.each([
    ['room:create', { name: '' }, 'INVALID_INPUT'],
    ['room:create', { name: 'x'.repeat(17) }, 'INVALID_INPUT'],
    ['room:create', null, 'INVALID_INPUT'],
    ['room:join', { name: 'Ana', code: 'ABC' }, 'INVALID_INPUT'],
    ['room:join', { name: 'Ana', code: 'ZZZZ' }, 'ROOM_NOT_FOUND'],
    ['room:resume', { code: 'ZZZZ', token: 'x' }, 'ROOM_NOT_FOUND'],
    ['room:configure', { gameId: 'rabisco', settings: {} }, 'NOT_IN_ROOM'],
  ])('%s com %j responde %s', async (event, input, expected) => {
    const client = await server.connect();
    const result = await client.request(event, input);
    expect(result).toMatchObject({ ok: false, error: { code: expected, message: expect.any(String) } });
  });

  it('acks ausentes e lixo de todo tipo não derrubam o servidor', async () => {
    const players = await openRoom(server, ['Ana', 'Bia']);
    await startMatch(players);
    const intruder = await server.connect();
    const garbage = [undefined, null, 0, 'x', [], {}, { type: 'draw' }, { type: 'guess', turnId: 1, text: {} }, Buffer.from('oi'), [[[]]]];
    for (const client of [intruder, players[1]!]) {
      for (const item of garbage) {
        client.socket.emit('game:action', item);
        client.socket.emit('time:ping', item);
        client.socket.emit('evento:inventado', item);
      }
      client.socket.emit('game:action');
      client.socket.emit('time:ping');
    }
    for (const event of REQUESTS) intruder.socket.emit(event, { toString: null });
    for (const event of REQUESTS) intruder.socket.emit(event);
    await intruder.flush();

    const other = await server.connect();
    await other.enter('room:create', { name: 'Ana' });
    expect(players[0]!.view.phase).toBe('choosing');
    expect(server.errors).toEqual([]);
  });

  it('mensagem gigante só derruba quem enviou', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    bia.socket.emit('room:configure', { gameId: 'rabisco', settings: 'x'.repeat(300_000) });
    await ana.until(() => ana.room.players[1]!.connected === false);
    await bia.until(() => !bia.socket.connected);
    expect(ana.socket.connected).toBe(true);
  });
});

describe('permissões', () => {
  it('só o anfitrião configura, inicia e para', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    const denied = { ok: false, error: { code: 'NOT_HOST' } };
    expect(await bia.request('room:configure', { gameId: 'rabisco', settings: {} })).toMatchObject(denied);
    expect(await bia.request('game:start')).toMatchObject(denied);
    await startMatch([ana, bia]);
    expect(await bia.request('game:stop')).toMatchObject(denied);
    expect(await ana.request('game:stop')).toEqual({ ok: true, data: null });
    await bia.until(() => bia.room.status === 'lobby');
  });

  it('adivinhador não consegue escolher palavra nem desenhar', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    await startMatch([ana, bia]);
    bia.act({ type: 'choose', index: 0 });
    await bia.flush();
    expect(ana.view.phase).toBe('choosing');
    ana.act({ type: 'choose', index: 0 });
    await bia.until(() => bia.view.phase === 'drawing');
    bia.act({ type: 'draw', turnId: 1, ops: STROKE });
    await bia.flush();
    await ana.flush();
    expect(ana.canvas).toEqual([]);
  });

  it('nome repetido e início sem gente suficiente são recusados', async () => {
    const [ana] = (await openRoom(server, ['Zé'])) as [TestClient];
    expect(await ana.request('game:start')).toMatchObject({ error: { code: 'CANNOT_START' } });
    const other = await server.connect();
    expect(await other.request('room:join', { code: ana.session.code, name: 'ZE' })).toMatchObject({ error: { code: 'NAME_TAKEN' } });
  });
});

describe('limite de taxa', () => {
  it('segura metralhadora de palpites sem descartar a rajada legítima de traços', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    await startMatch([ana, bia]);
    ana.act({ type: 'choose', index: 0 });
    await bia.until(() => bia.view.phase === 'drawing');
    for (let i = 0; i < 100; i++) ana.act({ type: 'draw', turnId: 1, ops: [['b', 0, 0, i, i]] });
    await bia.until(() => bia.canvas.length === 100);
    for (let i = 0; i < 100; i++) bia.act({ type: 'guess', turnId: 1, text: `chute ${i}` });
    await bia.flush();
    expect(bia.view.feed.length).toBeGreaterThanOrEqual(10);
    expect(bia.view.feed.length).toBeLessThan(20);
  });
});

describe('HTTP', () => {
  const get = (path: string) => fetch(`${server.url}${path}`);

  it('informa jogos e endereços com a porta do servidor', async () => {
    const info = await (await get('/api/info')).json();
    expect(info).toEqual({
      games: [['rabisco', 2, 16], ['stop', 2, 16], ['impostor', 3, 16], ['semfio', 3, 16], ['memoria', 2, 16], ['mico', 2, 10]].map(([id, minPlayers, maxPlayers]) => expect.objectContaining({ id, minPlayers, maxPlayers })),
      lanUrls: [`http://192.168.0.10:${new URL(server.url).port}`],
    });
  });

  it('valida o limite de partidas', async () => {
    expect(await (await get('/api/matches')).json()).toEqual([]);
    expect(await (await get('/api/history')).json()).toEqual({ durable: false, matches: [], stats: [] });
    for (const bad of ['0', 'abc', '-1', '1.5', '1000']) expect((await get(`/api/matches?limit=${bad}`)).status).toBe(400);
  });

  it('sem a interface gerada, explica o que fazer', async () => {
    const response = await get('/sala/ABCD');
    expect(response.status).toBe(503);
    expect(await response.text()).toContain('npm run build');
  });

  it('serve a interface, com as rotas do app caindo no index', async () => {
    const webDist = await mkdtemp(join(tmpdir(), 'gamefamily-'));
    try {
      await writeFile(join(webDist, 'index.html'), '<p>app</p>');
      await writeFile(join(webDist, 'app.js'), 'ok()');
      await server.close();
      server = await startServer({ webDist });
      for (const path of ['/', '/sala/ABCD', '/sala/ABCD?x=1']) expect(await (await get(path)).text()).toBe('<p>app</p>');
      expect(await (await get('/app.js')).text()).toBe('ok()');
      for (const path of ['/api/nada', '/api', '/antigo.js']) expect((await get(path)).status).toBe(404);
    } finally {
      await rm(webDist, { recursive: true });
    }
  });

  it('caminho que não forma uma URL válida não vira erro interno', async () => {
    const { hostname, port } = new URL(server.url);
    const status = await new Promise((resolve, reject) => {
      httpGet({ hostname, port, path: '//' }, (response) => resolve(response.resume().statusCode)).on('error', reject);
    });
    expect(status).toBe(503);
  });

  it('encerra mesmo com uma conexão que nunca completou a entrada no Socket.IO', async () => {
    const pending = new WebSocket(`${server.url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
    await new Promise((resolve) => (pending.onopen = resolve));
    try {
      const outcome = await Promise.race([
        server.close().then(() => 'encerrou'),
        new Promise((resolve) => setTimeout(resolve, 2000, 'travou')),
      ]);
      expect(outcome).toBe('encerrou');
    } finally {
      pending.close();
    }
  });

  it('avisa quando a porta está ocupada', async () => {
    const busy = createServer();
    const port = await new Promise<number>((resolve) => {
      busy.listen(0, '127.0.0.1', () => resolve((busy.address() as { port: number }).port));
    });
    const { buildApp } = await import('../../src/app');
    const app = buildApp({ persistence: server.persistence });
    await expect(app.listen(port, '127.0.0.1')).rejects.toMatchObject({ code: 'EADDRINUSE' });
    await app.close();
    await new Promise((resolve) => busy.close(resolve));
  });
});
