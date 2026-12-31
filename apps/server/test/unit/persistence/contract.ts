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
      expect(await persistence.matches.stats()).toEqual([]);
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

    it('soma partidas, vitórias e recorde por pessoa e jogo, juntando nomes iguais', async () => {
      const play = (id: string, finishedAt: number, gameId: string, ...scores: [string, number][]) =>
        persistence.matches.save({
          ...match(id, finishedAt),
          gameId,
          ranking: scores.map(([name, score], i) => ({ playerId: `${i}`, name, team: null, score })),
          teamScores: null,
        });
      await play('1', 1000, 'stop', ['ze  maria', 50], ['Ana', 20]);
      await play('3', 3000, 'stop', ['Ana', 40], ['Zé Maria', 10]);
      await play('2', 2000, 'stop', ['Ana', 90], ['ZÉ MARIA', 30]);
      await play('4', 4000, 'rabisco', ['Ana', -10], ['Bia', -20]);
      await persistence.matches.save({
        ...match('5', 5000),
        ranking: [{ playerId: 'a', name: 'Ana', team: 'A', score: 500 }, { playerId: 'c', name: 'Caio', team: 'B', score: 0 }],
        teamScores: { A: 500, B: 0 },
      });
      const stats = (await persistence.matches.stats()).sort((a, b) => `${a.gameId}${a.key}`.localeCompare(`${b.gameId}${b.key}`));
      expect(stats).toEqual([
        { key: 'ana', name: 'Ana', gameId: 'rabisco', played: 2, wins: 1, best: -10 },
        { key: 'bia', name: 'Bia', gameId: 'rabisco', played: 1, wins: 0, best: -20 },
        { key: 'caio', name: 'Caio', gameId: 'rabisco', played: 1, wins: 0, best: null },
        { key: 'ana', name: 'Ana', gameId: 'stop', played: 3, wins: 2, best: 90 },
        { key: 'ze maria', name: 'Zé Maria', gameId: 'stop', played: 3, wins: 1, best: 50 },
      ]);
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
