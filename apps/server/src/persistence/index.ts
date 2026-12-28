import { createMemoryPersistence } from './memory';
import { SEED_WORDS } from './seed/words';
import type { Persistence } from './types';

const factories: Record<string, () => Persistence | Promise<Persistence>> = {
  memory: createMemoryPersistence,
};

export async function createPersistence(kind = process.env.PERSISTENCE ?? 'memory'): Promise<Persistence> {
  const factory = factories[kind];
  if (!factory) {
    throw new Error(`Banco desconhecido em PERSISTENCE: "${kind}". Opções: ${Object.keys(factories).join(', ')}.`);
  }
  const persistence = await factory();
  if ((await persistence.words.listAll()).length === 0) await persistence.words.upsertMany(SEED_WORDS);
  return persistence;
}
