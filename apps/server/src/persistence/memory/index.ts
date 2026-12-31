import { nameKey } from '../../core/text';
import type { MatchResult, Persistence, PlayerStats, Word } from '../types';
import { winners } from '../winners';

export function createMemoryPersistence(): Persistence {
  const words = new Map<string, Word>();
  const matches = new Map<string, MatchResult>();
  const recent = () => [...matches.values()].sort((a, b) => b.finishedAt - a.finishedAt);

  return {
    durable: false,
    words: {
      async listAll() {
        return structuredClone([...words.values()]);
      },
      async upsertMany(items) {
        for (const word of items) words.set(word.id, structuredClone(word));
      },
    },
    matches: {
      async save(match) {
        matches.set(match.id, structuredClone(match));
      },
      async listRecent(limit) {
        return structuredClone(recent().slice(0, limit));
      },
      async stats() {
        const stats = new Map<string, PlayerStats>();
        for (const match of recent()) {
          const won = winners(match);
          match.ranking.forEach(({ name, team, score }, i) => {
            const key = nameKey(name);
            const id = `${match.gameId} ${key}`;
            const entry = stats.get(id) ?? { key, name, gameId: match.gameId, played: 0, wins: 0, best: null };
            stats.set(id, entry);
            entry.played++;
            if (won[i]) entry.wins++;
            if (team === null) entry.best = Math.max(entry.best ?? score, score);
          });
        }
        return [...stats.values()];
      },
    },
    async close() {},
  };
}
