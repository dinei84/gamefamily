import type { MatchResult, Persistence, Word } from '../types';

export function createMemoryPersistence(): Persistence {
  const words = new Map<string, Word>();
  const matches = new Map<string, MatchResult>();

  return {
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
        const recent = [...matches.values()].sort((a, b) => b.finishedAt - a.finishedAt);
        return structuredClone(recent.slice(0, limit));
      },
    },
    async close() {},
  };
}
