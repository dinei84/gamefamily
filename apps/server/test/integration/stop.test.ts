import type { StopView } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

const viewOf = (client: TestClient) => client.view as unknown as StopView;

it('Stop com sockets reais: escrever, parar, contestar, e só o anfitrião continua', async () => {
  const server = await startServer();
  try {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 3 }, 'stop');
    const [ana, bia, caio] = players as [TestClient, TestClient, TestClient];
    const everyone = (condition: (view: StopView) => boolean) => Promise.all(players.map((p) => p.until(() => condition(viewOf(p)))));
    await startMatch(players);
    server.scheduler.advance(4000);
    await everyone((view) => view.phase === 'writing');
    const { letter } = viewOf(ana);
    for (let category = 0; category < 6; category++) bia.act({ type: 'fill', round: 1, category, text: `${letter}bia${category}` });
    bia.act({ type: 'stop', round: 1 });
    await everyone((view) => view.phase === 'stopping');
    server.scheduler.advance(5000);
    await everyone((view) => view.phase === 'review');

    const biaId = bia.session.playerId;
    for (const voter of [ana, caio]) voter.act({ type: 'vote', round: 1, category: 0, playerId: biaId, accept: false });
    await everyone((view) => view.review!.answers[1]!.status === 'annulled');

    const { stepId } = viewOf(ana);
    bia.act({ type: 'next', stepId });
    await bia.flush();
    expect(viewOf(bia).review!.category).toBe(0);
    ana.act({ type: 'next', stepId });
    await everyone((view) => view.review?.category === 1);
    expect(viewOf(caio).scores[1]!.score).toBe(0);
    expect(server.errors).toEqual([]);
  } finally {
    await server.close();
  }
});
