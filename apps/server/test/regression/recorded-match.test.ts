import type { RabiscoSettings } from '@gamefamily/shared';
import { expect, it } from 'vitest';
import { seededRandom, STROKE } from '../helpers/fixtures';
import { player, RabiscoGame } from '../helpers/rabisco-game';

/**
 * Partidas com semente e roteiro fixos. Se o snapshot mudar sem que a regra tenha mudado de propósito, é regressão.
 * Mudança intencional: `npx vitest run --project regression -u` e revise o diff.
 */
function record(settings: Partial<RabiscoSettings>) {
  const ids = ['ana', 'beto', 'alex', 'bruna'];
  const players = [player('ana', 'A'), player('beto', 'B'), player('alex', 'A'), player('bruna', 'B')];
  const game = new RabiscoGame({ players, settings: { rounds: 1, ...settings }, random: seededRandom(2024) });
  const steps: unknown[] = [];
  const snap = (step: string) => {
    const present = game.view().scores.map((score) => score.playerId);
    const views = Object.fromEntries(ids.filter((id) => present.includes(id)).map((id) => [id, game.view(id)]));
    steps.push({ step, now: game.now, nextDeadline: game.session.nextDeadline(), views, sync: game.session.syncFor() });
  };
  const guessers = () => ids.filter((id) => game.view(id).role === 'guesser');

  snap('início');
  game.choose(2);
  game.draw([...STROKE, ['b', 2, 3, 500, 500], ['u'], ['p', [1, 1]]]);
  game.wait(12_345);
  game.guess(guessers()[0]!, 'abacaxi', { latencyMs: 30 });
  game.guess(guessers()[0]!, `${game.word}s`, { latencyMs: 30 });
  snap('palpites errado e quase');
  game.guess(guessers()[0]!, game.word, { latencyMs: 120 });
  snap('primeiro acerto');
  game.wait(70_000);
  snap('segundo turno');
  game.choose(1);
  game.setConnected(game.drawer, false);
  game.wait(10_000);
  snap('desenhista ausente');
  game.wait(20_000);
  game.setConnected('beto', true);
  game.wait(30_000);
  game.leave(game.drawer);
  snap('desenhista saiu');
  game.wait(200_000);
  snap('fim');
  return { steps, result: game.session.result() };
}

it('partida individual gravada', () => {
  expect(record({ mode: 'solo' })).toMatchSnapshot();
});

it('partida em equipes gravada', () => {
  expect(record({ mode: 'teams', drawSeconds: 90 })).toMatchSnapshot();
});
