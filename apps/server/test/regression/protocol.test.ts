import * as shared from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { STROKE } from '../helpers/fixtures';
import { openRoom, startMatch, startServer, type TestClient } from '../helpers/live';

/** Troca valores por tipos: o snapshot registra a forma das mensagens, não o conteúdo. */
function shapeOf(value: unknown): unknown {
  if (value === null) return 'null';
  if (Array.isArray(value)) return value.length > 0 ? [shapeOf(value[0])] : [];
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shapeOf(item)]));
  return typeof value;
}

it('esquemas de entrada não mudaram', () => {
  const schemas = Object.entries<unknown>(shared).flatMap(([name, value]) => (value instanceof z.ZodType ? [[name, value] as const] : []));
  expect(schemas.length).toBeGreaterThan(5);
  expect(Object.fromEntries(schemas.map(([name, schema]) => [name, z.toJSONSchema(schema, { io: 'input' })]))).toMatchSnapshot();
});

it('formas das mensagens do servidor não mudaram', async () => {
  const server = await startServer();
  try {
    const players = (await openRoom(server, ['Ana', 'Bia', 'Caio'], { rounds: 1 })) as [TestClient, TestClient, TestClient];
    const [ana, bia, caio] = players;
    const lobby = ana.room;
    await startMatch(players);
    const choosing = ana.view;
    ana.act({ type: 'choose', index: 0 });
    await bia.until(() => bia.view.phase === 'drawing');
    ana.act({ type: 'draw', turnId: 1, ops: STROKE });
    await bia.until(() => bia.streams.length === 2);
    bia.act({ type: 'guess', turnId: 1, text: 'girafa' });
    await caio.until(() => caio.view.feed.length === 1);
    const info = await (await fetch(`${server.url}/api/info`)).json();

    expect({
      session: shapeOf(ana.session),
      error: shapeOf(await bia.request('game:start')),
      info: shapeOf(info),
      room: shapeOf(lobby),
      choosingDrawer: shapeOf(choosing),
      drawingGuesser: shapeOf(bia.view),
      streams: bia.streams.map(shapeOf),
    }).toMatchSnapshot();
  } finally {
    await server.close();
  }
});
