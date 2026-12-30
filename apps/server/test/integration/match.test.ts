import type { RabiscoView } from '@gamefamily/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STROKE, WORDS } from '../helpers/fixtures';
import { openRoom, startMatch, startServer, type LiveServer, type TestClient } from '../helpers/live';

let server: LiveServer;
beforeEach(async () => {
  server = await startServer();
});
afterEach(async () => {
  await server.close();
  expect(server.errors).toEqual([]);
});

const drawerOf = (players: TestClient[]) => players.find((player) => player.view.role === 'drawer')!;
const guessersOf = (players: TestClient[]) => players.filter((player) => player.view.role === 'guesser');
const everyone = (players: TestClient[], condition: (view: RabiscoView) => boolean) =>
  Promise.all(players.map((player) => player.until(() => condition(player.view))));

async function chooseWord(players: TestClient[], index = 0) {
  const drawer = drawerOf(players);
  drawer.act({ type: 'choose', index });
  await everyone(players, (view) => view.phase === 'drawing');
  return { drawer, turnId: drawer.view.turnId, word: drawer.view.word!.text };
}

async function passReveal(players: TestClient[], turnId: number) {
  await everyone(players, (view) => view.phase === 'reveal');
  server.scheduler.advance(20_000);
  await everyone(players, (view) => view.phase === 'finished' || view.turnId === turnId + 1);
}

describe('partida completa', () => {
  it('individual: do lobby ao resultado salvo, e de novo', async () => {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 1, drawSeconds: 60 });
    await startMatch(players);

    for (let turn = 1; turn <= 3; turn++) {
      const { drawer, turnId, word } = await chooseWord(players);
      drawer.act({ type: 'draw', turnId, ops: STROKE });
      for (const guesser of guessersOf(players)) {
        await guesser.until(() => guesser.canvas.length === STROKE.length);
        expect(guesser.canvas).toEqual(STROKE);
        guesser.act({ type: 'guess', turnId, text: word.toUpperCase() });
      }
      await passReveal(players, turnId);
    }

    await Promise.all(players.map((player) => player.until(() => player.room.status === 'finished')));
    expect(players[1]!.view.scores.map(({ name, score }) => [name, score])).toEqual([
      ['Ana', 250],
      ['Bia', 250],
      ['Caio', 250],
    ]);
    const saved = await (await fetch(`${server.url}/api/matches?limit=1`)).json();
    expect(saved).toMatchObject([{ gameId: 'rabisco', roomCode: players[0]!.session.code, teamScores: null }]);

    expect((await players[1]!.request('game:start')).ok).toBe(false);
    expect((await players[0]!.request('game:start')).ok).toBe(true);
    await everyone(players, (view) => view.phase === 'choosing' && view.turnId === 1);
  });

  it('equipes: só a equipe do desenhista pontua no turno', async () => {
    const players = await openRoom(server, ['Ana', 'Beto', 'Alex', 'Bruna'], { mode: 'teams', rounds: 1, drawSeconds: 60 });
    expect(players[0]!.room).toMatchObject({ usesTeams: true, startBlockedReason: null });
    await startMatch(players);

    const drawers: string[] = [];
    while (players[0]!.view.phase !== 'finished') {
      const { drawer, turnId, word } = await chooseWord(players, 1);
      drawers.push(drawer.view.drawer!.name);
      for (const player of players.filter(({ view }) => view.role === 'watcher')) {
        player.act({ type: 'guess', turnId, text: word });
        await player.flush();
      }
      expect(drawer.view.phase).toBe('drawing');
      guessersOf(players)[0]!.act({ type: 'guess', turnId, text: word });
      await passReveal(players, turnId);
    }
    expect(drawers).toEqual(['Ana', 'Beto', 'Alex', 'Bruna']);
    expect(players[3]!.view.teamScores).toEqual({ A: 400, B: 400 });
    expect(await server.persistence.matches.listRecent(5)).toMatchObject([{ teamScores: { A: 400, B: 400 } }]);
  });

  it('a palavra não chega a nenhum adivinhador antes da hora', async () => {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 1 });
    await startMatch(players);
    const guessers = guessersOf(players);
    const offered = drawerOf(players).view.options!.map((option) => option.text);
    const { drawer, turnId, word } = await chooseWord(players, 1);
    drawer.act({ type: 'draw', turnId, ops: STROKE });
    const [bia, caio] = guessers as [TestClient, TestClient];
    bia.act({ type: 'guess', turnId, text: `${word}x` });
    bia.act({ type: 'guess', turnId, text: `é ${word}?` });
    bia.act({ type: 'guess', turnId, text: 'girafa' });
    await caio.until(() => caio.view.feed.length === 1);
    expect(bia.view.lastGuess!.result).toBe('wrong');
    bia.act({ type: 'guess', turnId, text: word });
    await caio.until(() => caio.view.feed.length === 2);

    const text = JSON.stringify(caio.received);
    for (const secret of [...offered, word]) expect(text).not.toContain(secret);
    for (const { text: any } of WORDS) expect(text).not.toContain(`"${any}"`);
    // Nem quem acertou a recebe de volta: a tela dele pode ser vista pelos outros.
    await bia.until(() => bia.view.lastGuess!.result === 'correct');
    expect(JSON.stringify(bia.received)).not.toContain(word);
  });
});

describe('conexão', () => {
  it('reconexão no meio do desenho recebe tudo e continua de onde parou', async () => {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 1 });
    await startMatch(players);
    const { drawer, turnId } = await chooseWord(players);
    const [bia, caio] = guessersOf(players) as [TestClient, TestClient];
    drawer.act({ type: 'draw', turnId, ops: STROKE });
    bia.socket.disconnect();
    await caio.until(() => caio.room.players[1]!.connected === false);
    drawer.act({ type: 'draw', turnId, ops: [['p', [40, 40]], ['b', 2, 0, 5, 5]] });
    await drawer.flush();

    const back = await server.connect();
    const resumed = await back.enter('room:resume', { code: bia.session.code, token: bia.session.token });
    expect(resumed).toEqual(bia.session);
    await back.until(() => back.streams.length === 1);
    expect([...new Set(back.received.map(({ event }) => event))]).toEqual(['room:state', 'game:view', 'game:stream']);
    expect(back.canvas).toEqual([['b', 0, 1, 10, 10], ['p', [20, 20, 30, 30, 40, 40]], ['b', 2, 0, 5, 5]]);

    drawer.act({ type: 'draw', turnId, ops: [['p', [6, 6]]] });
    await back.until(() => back.streams.length === 2);
    expect(back.canvas.at(-1)).toEqual(['p', [6, 6]]);
  });

  it('segunda aba assume a sessão e a primeira perde o acesso', async () => {
    const [host] = (await openRoom(server, ['Ana'])) as [TestClient];
    const second = await server.connect();
    await second.enter('room:resume', host.session);
    await host.until(() => host.all('session:replaced').length === 1);
    expect(await host.request('room:team', { team: 'B' })).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } });
    host.socket.disconnect();
    expect((await second.request('room:team', { team: 'B' })).ok).toBe(true);
    await second.until(() => second.room.players[0]!.team === 'B');
    expect(second.room.players[0]!.connected).toBe(true);
  });

  it('entrar em outra sala tira o jogador da anterior', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    await bia.enter('room:create', { name: 'Bia' });
    await ana.until(() => ana.room.players.length === 1);
    expect(bia.room.code).toBe(bia.session.code);
  });

  it('sair libera o jogador e passa a sala adiante', async () => {
    const [ana, bia] = (await openRoom(server, ['Ana', 'Bia'])) as [TestClient, TestClient];
    expect(await ana.request('room:leave')).toEqual({ ok: true, data: null });
    await bia.until(() => bia.room.players.length === 1);
    expect(bia.room.players[0]).toMatchObject({ name: 'Bia', isHost: true });
    expect(await ana.request('game:start')).toMatchObject({ error: { code: 'NOT_IN_ROOM' } });
    expect(await ana.request('room:resume', ana.session)).toMatchObject({ error: { code: 'SESSION_NOT_FOUND' } });
    expect(await ana.request('room:create', { name: 'Ana' })).toMatchObject({ ok: true });
  });

  it('o servidor mede a latência sozinho e a desconta do palpite', async () => {
    await server.close();
    server = await startServer({ socketTimings: { pingIntervalMs: 20, pingTimeoutMs: 1000 } });
    const players = await openRoom(server, ['Ana', 'Bia'], { rounds: 1, drawSeconds: 60 });
    const bia = players[1]!;
    const engine = bia.socket.io.engine as unknown as { _sendPacket: (type: string, ...rest: unknown[]) => void };
    const sendPacket = engine._sendPacket.bind(engine);
    let pongs = 0;
    engine._sendPacket = (type, ...rest) => {
      if (type !== 'pong') return sendPacket(type, ...rest);
      setTimeout(() => {
        sendPacket(type, ...rest);
        pongs++;
      }, 120);
    };
    await bia.until(() => pongs >= 3);
    await startMatch(players);
    // Difícil: 300 pontos em 60 s, isto é, 1 ponto a cada 400 ms; sem compensação daria 299.
    const { turnId, word } = await chooseWord(players, 2);
    server.scheduler.advance(240);
    bia.act({ type: 'guess', turnId, text: word });
    await bia.until(() => bia.view.phase === 'reveal');
    expect(bia.view.scores[1]!.score).toBe(300);
  });
});
