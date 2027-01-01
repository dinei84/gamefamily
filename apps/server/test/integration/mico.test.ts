import type { MicoView } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

const viewOf = (client: TestClient) => client.view as unknown as MicoView;

it('Mico com sockets reais: joga até o pódio sem nenhum aparelho receber a mão ou a carta dos outros', async () => {
  const server = await startServer();
  try {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 1 }, 'mico');
    await startMatch(players);
    const settled = () => Promise.all(players.map((p) => p.flush()));
    for (let steps = 0; viewOf(players[0]!).phase !== 'finished' && steps < 400; steps++) {
      const { turn, stepId } = viewOf(players[0]!);
      if (turn) players.find((p) => p.session.playerId === turn.by)!.act({ type: 'draw', stepId, card: 0 });
      else server.scheduler.advance(1000);
      await settled();
    }
    expect(viewOf(players[1]!).phase).toBe('finished');
    for (const client of players) {
      const me = client.session.playerId;
      for (const { hand, people, lastDraw } of client.all<MicoView>('game:view')) {
        expect(hand).toHaveLength(people.find(({ id }) => id === me)!.cards);
        if (lastDraw && !lastDraw.paired) expect(lastDraw.figure !== null).toBe([lastDraw.by.id, lastDraw.from.id].includes(me));
      }
    }
    const { matches } = (await (await fetch(`${server.url}/api/history`)).json()) as { matches: unknown[] };
    expect(matches).toEqual([expect.objectContaining({ gameId: 'mico' })]);
    expect(server.errors).toEqual([]);
  } finally {
    await server.close();
  }
});

it('a sala com o Mico escolhido não passa de 10 pessoas', async () => {
  const server = await startServer();
  try {
    const names = Array.from({ length: 10 }, (_, index) => `P${index}`);
    const [host] = await openRoom(server, names, {}, 'mico');
    const extra = await server.connect();
    await expect(extra.enter('room:join', { code: host!.session.code, name: 'P10' })).rejects.toThrow();
  } finally {
    await server.close();
  }
});
