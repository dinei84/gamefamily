import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MatchResult, Persistence, Word } from '../../../src/persistence/types';

const word = (id: string, text = id): Word => ({ id, text, difficulty: 'easy', category: 'Teste' });

const match = (id: string, finishedAt: number): MatchResult => ({
  id,
  roomCode: 'ABCD',
  gameId: 'rabisco',
  startedAt: finishedAt - 1000,
  finishedAt,
  ranking: [{ playerId: 'p1', name: 'Ana', team: null, score: 10 }],
  teamScores: { A: 1, B: 2 },
});

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

/** Todo banco novo deve passar por aqui. A fábrica devolve uma persistência VAZIA. */
export function describePersistence(name: string, factory: () => Persistence | Promise<Persistence>): void {
  describe(`persistência: ${name}`, () => {
    let persistence: Persistence;
    beforeEach(async () => {
      persistence = await factory();
    });
    afterEach(() => persistence.close());

    it('começa vazia', async () => {
      expect(await persistence.words.listAll()).toEqual([]);
      expect(await persistence.matches.listRecent(10)).toEqual([]);
    });

    it('insere e atualiza palavras pelo id', async () => {
      await persistence.words.upsertMany([word('1', 'gato'), word('2', 'pão')]);
      await persistence.words.upsertMany([word('2', 'pão de queijo'), word('3', 'sol')]);
      const words = (await persistence.words.listAll()).sort(byId);
      expect(words).toEqual([word('1', 'gato'), word('2', 'pão de queijo'), word('3', 'sol')]);
    });

    it('lista as partidas mais recentes primeiro e respeita o limite', async () => {
      await persistence.matches.save(match('meio', 2000));
      await persistence.matches.save(match('nova', 3000));
      await persistence.matches.save(match('velha', 1000));
      expect(await persistence.matches.listRecent(2)).toEqual([match('nova', 3000), match('meio', 2000)]);
    });

    it('preserva partida individual, sem equipes', async () => {
      const solo = { ...match('solo', 1), teamScores: null };
      await persistence.matches.save(solo);
      expect(await persistence.matches.listRecent(1)).toEqual([solo]);
    });

    it('não é afetada por mudanças nos objetos que entrega ou recebe', async () => {
      const input = [word('1', 'gato')];
      const saved = match('m', 1);
      await persistence.words.upsertMany(input);
      await persistence.matches.save(saved);
      input[0]!.text = 'x';
      saved.ranking[0]!.score = 999;
      (await persistence.words.listAll())[0]!.text = 'y';
      (await persistence.matches.listRecent(1))[0]!.ranking.pop();

      expect(await persistence.words.listAll()).toEqual([word('1', 'gato')]);
      expect(await persistence.matches.listRecent(1)).toEqual([match('m', 1)]);
    });
  });
}
