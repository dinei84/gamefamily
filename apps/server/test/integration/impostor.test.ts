import type { ImpostorView } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

const viewOf = (client: TestClient) => client.view as unknown as ImpostorView;

it('Impostor com sockets reais: a palavra nunca chega ao aparelho do impostor antes do resultado', async () => {
  const server = await startServer();
  try {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 3, laps: 1 }, 'impostor');
    const everyone = (condition: (view: ImpostorView) => boolean) => Promise.all(players.map((p) => p.until(() => condition(viewOf(p)))));
    await startMatch(players);
    const impostor = players.find((p) => viewOf(p).role === 'impostor')!;
    const innocents = players.filter((p) => p !== impostor);
    const word = viewOf(innocents[0]!).word!;
    for (const p of players) p.act({ type: 'seen', stepId: viewOf(p).stepId });
    await everyone((view) => view.phase === 'clues');
    for (let turn = 0; turn < 3; turn++) {
      const { stepId, speaker } = viewOf(players[0]!);
      players.find((p) => p.session.playerId === speaker!.id)!.act({ type: 'spoke', stepId });
      await everyone((view) => view.stepId > stepId);
    }
    players[0]!.act({ type: 'next', stepId: viewOf(players[0]!).stepId });
    await everyone((view) => view.phase === 'voting');
    const { stepId } = viewOf(impostor);
    for (const p of innocents) p.act({ type: 'vote', stepId, playerId: impostor.session.playerId });
    impostor.act({ type: 'vote', stepId, playerId: innocents[0]!.session.playerId });
    await everyone((view) => view.phase === 'lastChance');
    expect(JSON.stringify(impostor.received)).not.toContain(word);
    impostor.act({ type: 'guess', stepId: viewOf(impostor).stepId, text: word });
    await everyone((view) => view.phase === 'result');
    expect(viewOf(impostor)).toMatchObject({ word, outcome: { guess: { correct: true } } });
    expect(server.errors).toEqual([]);
  } finally {
    await server.close();
  }
});
