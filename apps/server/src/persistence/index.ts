import { createMemoryPersistence } from './memory';
import { createPostgresPersistence } from './postgres';
import { SEED_WORDS } from './seed/words';
import type { Persistence } from './types';

/** Com endereço de banco, Postgres; sem, memória. */
export async function createPersistence(databaseUrl?: string): Promise<Persistence> {
  const persistence = databaseUrl ? await createPostgresPersistence(databaseUrl) : createMemoryPersistence();
  if ((await persistence.words.listAll()).length === 0) await persistence.words.upsertMany(SEED_WORDS);
  return persistence;
}
