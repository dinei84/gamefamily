import { DIFFICULTIES } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import { createPersistence } from '../../../src/persistence';
import { createMemoryPersistence } from '../../../src/persistence/memory';
import { describePersistence } from './contract';

describePersistence('memória', createMemoryPersistence);

describe('createPersistence', () => {
  it('semeia palavras de todas as dificuldades', async () => {
    const words = await (await createPersistence('memory')).words.listAll();
    for (const difficulty of DIFFICULTIES) expect(words.some((word) => word.difficulty === difficulty)).toBe(true);
  });

  it('explica quando o banco configurado não existe', async () => {
    await expect(createPersistence('oracle')).rejects.toThrow('Banco desconhecido em PERSISTENCE: "oracle"');
  });
});
