import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { GameInfo, HistoryView, ServerInfo } from '@gamefamily/shared';
import fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ErrorHandler } from '../core/scheduler';
import type { Persistence } from '../persistence/types';
import { winners } from '../persistence/winners';

interface HttpDeps {
  games: GameInfo[];
  persistence: Persistence;
  lanUrls: () => string[];
  webDist: string;
  onError: ErrorHandler;
}

const matchesQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

const MISSING_WEB = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>GameFamily</title>
<p>O servidor está no ar, mas a interface ainda não foi gerada.</p>
<p>Rode <code>npm run build</code> e recarregue a página (ou use <code>npm run dev</code> para desenvolver).</p></html>`;

const HISTORY_MATCHES = 30;

export function createHttp({ games, persistence, lanUrls, webDist, onError }: HttpDeps): FastifyInstance {
  const { matches, durable } = persistence;
  const http = fastify();

  http.get('/api/info', async (): Promise<ServerInfo> => ({ games, lanUrls: lanUrls() }));

  http.get('/api/matches', async (request, reply) => {
    const query = matchesQuery.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({ code: 'INVALID_INPUT', message: 'O limite deve ser um número de 1 a 100.' });
    }
    return matches.listRecent(query.data.limit);
  });

  http.get('/api/history', async (_request, reply): Promise<HistoryView> => {
    try {
      const [recent, stats] = await Promise.all([matches.listRecent(HISTORY_MATCHES), matches.stats()]);
      return {
        durable,
        // Sem códigos de sala nem ids: a página só precisa de nomes e pontos.
        matches: recent.map((match) => {
          const won = winners(match);
          return {
            id: match.id,
            gameId: match.gameId,
            finishedAt: match.finishedAt,
            players: match.ranking.map(({ name, team, score }, i) => ({ name, team, score, won: won[i]! })),
            teamScores: match.teamScores,
          };
        }),
        stats,
      };
    } catch (error) {
      onError(error);
      return reply.code(503).send({ message: 'O histórico está fora do ar.' });
    }
  });

  const hasWeb = existsSync(join(webDist, 'index.html'));
  if (hasWeb) http.register(fastifyStatic, { root: webDist });

  http.setNotFoundHandler((request, reply) => {
    // Sem `new URL`: caminhos como "//" chegam da rede e a fariam lançar exceção.
    const pathname = request.url.split('?', 1)[0]!;
    const isPage = request.method === 'GET' && !/^\/api(\/|$)/.test(pathname) && extname(pathname) === '';
    if (!isPage) return reply.code(404).send({ message: 'Não encontrado.' });
    return hasWeb ? reply.sendFile('index.html') : reply.code(503).type('text/html').send(MISSING_WEB);
  });

  return http;
}
