import type { SemfioStream, SemfioView } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { STROKE } from '../helpers/fixtures';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

const viewOf = (client: TestClient) => client.view as unknown as SemfioView;
const pagesOf = (client: TestClient) => (client.streams as unknown as SemfioStream[]).flatMap((event) => (event.type === 'page' ? [event] : []));

it('Desenho sem fio com sockets reais: cada desenho só chega a quem pode vê-lo', async () => {
  const server = await startServer();
  try {
    const players = await openRoom(server, ['Ana', 'Bia', 'Caio'], {}, 'semfio');
    const everyone = (condition: (view: SemfioView) => boolean) => Promise.all(players.map((p) => p.until(() => condition(viewOf(p)))));
    const ready = (p: TestClient) => p.act({ type: 'ready', stepId: viewOf(p).stepId, ready: true });
    await startMatch(players);
    for (const [i, p] of players.entries()) {
      p.act({ type: 'write', stepId: viewOf(p).stepId, text: `frase ${i}` });
      ready(p);
    }
    await everyone((view) => view.phase === 'drawing');
    for (const p of players) {
      p.act({ type: 'draw', stepId: viewOf(p).stepId, ops: STROKE });
      ready(p);
    }
    await everyone((view) => view.phase === 'describing');
    for (const p of players) {
      await p.until(() => pagesOf(p).length === 1);
      const given = viewOf(p).task!.given as { drawing: string };
      expect(pagesOf(p)).toEqual([{ type: 'page', key: given.drawing, ops: STROKE }]);
      p.act({ type: 'write', stepId: viewOf(p).stepId, text: 'um rabisco' });
      ready(p);
    }
    await everyone((view) => view.phase === 'showing');
    players[0]!.act({ type: 'next', stepId: viewOf(players[0]!).stepId });
    await everyone((view) => view.page === 1);
    for (const p of players) expect(pagesOf(p).at(-1)!.key).toBe(viewOf(p).book!.pages[1]!.drawing);
    expect(server.errors).toEqual([]);
  } finally {
    await server.close();
  }
});
