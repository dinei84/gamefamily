import type { MemoriaView } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

const viewOf = (client: TestClient) => client.view as unknown as MemoriaView;

it('Memória com sockets reais: joga até o pódio só com o que os aparelhos viram, e a partida fica no histórico', async () => {
  const server = await startServer();
  try {
    const players = await openRoom(server, ['Ana', 'Bia'], { pairs: 6 }, 'memoria');
    await startMatch(players);
    const [ana, bia] = players as [TestClient, TestClient];
    const seen = new Map<number, string>();
    const settled = () => Promise.all(players.map((p) => p.flush()));
    const flip = async (card: number) => {
      const { stepId, turn } = viewOf(ana);
      players.find((p) => p.session.playerId === turn.id)!.act({ type: 'flip', stepId, card });
      await settled();
      const before = viewOf(ana);
      if (before.cards[card]!.figure) seen.set(card, before.cards[card]!.figure!);
    };
    for (let tries = 0; viewOf(ana).phase !== 'finished' && tries < 60; tries++) {
      const closed = viewOf(ana).cards.flatMap(({ owner }, index) => (owner ? [] : [index]));
      const twin = (card: number) => closed.find((other) => other !== card && seen.has(card) && seen.get(other) === seen.get(card));
      const first = closed.find((card) => twin(card) !== undefined) ?? closed.find((card) => !seen.has(card))!;
      await flip(first);
      await flip(twin(first) ?? closed.find((card) => card !== first && !seen.has(card)) ?? closed.find((card) => card !== first)!);
      if (viewOf(ana).phase === 'reveal') {
        server.scheduler.advance(2000);
        await settled();
      }
    }
    expect(viewOf(bia).phase).toBe('finished');
    expect(viewOf(bia).scores.reduce((sum, { score }) => sum + score, 0)).toBe(6);
    const { matches } = (await (await fetch(`${server.url}/api/history`)).json()) as { matches: unknown[] };
    expect(matches).toEqual([expect.objectContaining({ gameId: 'memoria' })]);
    expect(server.errors).toEqual([]);
  } finally {
    await server.close();
  }
});
