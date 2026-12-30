import { stopSettingsSchema, type StopAction, type StopSettings } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/core/game';
import { pointsFor, statusOf, tally } from '../../../src/games/stop/judging';
import { StopSession } from '../../../src/games/stop/session';
import { player } from '../../helpers/rabisco-game';

const VIEW = [{ type: 'view' }];

/** random = 0: a primeira letra é A, a segunda B... */
class Game {
  now = 0;
  readonly session: StopSession;
  constructor(readonly ids = ['ana', 'bia', 'caio'], settings: Partial<StopSettings> = {}) {
    const parsed = stopSettingsSchema.parse({ rounds: 3, writeSeconds: 60, categories: ['name', 'animal', 'food', 'object'], ...settings });
    this.session = new StopSession({ players: ids.map((id) => player(id)), settings: parsed, ctx: this.ctx });
  }
  get ctx() {
    return { now: this.now, random: () => 0 };
  }
  send(event: GameEvent<StopAction>) {
    return this.session.handle(event, this.ctx);
  }
  wait(ms: number) {
    const end = this.now + ms;
    for (let next = this.session.nextDeadline(); next !== null && next <= end; next = this.session.nextDeadline()) {
      this.now = next;
      this.send({ type: 'timeout' });
    }
    this.now = end;
  }
  act(playerId: string, action: StopAction, fromHost = false) {
    return this.send({ type: 'action', playerId, action, latencyMs: 0, fromHost });
  }
  view(id = 'ana') {
    return this.session.viewFor(id, this.now);
  }
  fill(id: string, ...texts: string[]) {
    return texts.map((text, category) => this.act(id, { type: 'fill', round: this.view().round, category, text }));
  }
  vote(voter: string, author: string, accept = false) {
    const { round, review } = this.view();
    return this.act(voter, { type: 'vote', round, category: review?.category ?? 0, playerId: author, accept });
  }
  next(fromHost = true) {
    return this.act('ana', { type: 'next', stepId: this.view().stepId }, fromHost);
  }
  answer(author: string, viewer = 'ana') {
    return this.view(viewer).review!.answers.find((item) => item.playerId === author)!;
  }
  /** Até a conferência da primeira categoria. */
  review(answers: Record<string, string[]>) {
    this.wait(4000);
    for (const [id, texts] of Object.entries(answers)) this.fill(id, ...texts);
    this.wait(60_000);
  }
}

describe('contagem dos votos', () => {
  const ids = (count: number) => Array.from({ length: count }, (_, i) => `v${i}`);
  const votes = (against: number, inFavor = 0) => new Map(ids(against + inFavor).map((id, i) => [id, i >= against]));

  it.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 3],
    [15, 8],
  ])('com %i votantes, anula a partir de %i contra', (voters, needed) => {
    expect(tally(votes(needed - 1), ids(voters)).annulled).toBe(false);
    expect(tally(votes(needed), ids(voters))).toMatchObject({ annulled: true, needed, open: needed < voters });
  });

  it('empate mantém a palavra, e a votação só fecha quando todos votam', () => {
    expect(tally(votes(1, 1), ids(2))).toMatchObject({ annulled: false, open: false });
    expect(tally(votes(1), ids(2))).toMatchObject({ annulled: false, open: true });
    expect(tally(votes(1, 2), ids(4))).toMatchObject({ annulled: false, open: true });
  });

  it('voto de quem não está mais entre os votantes não pesa', () => {
    expect(tally(votes(2), ['v0', 'x', 'y'])).toMatchObject({ against: 1, annulled: false, open: true });
    expect(tally(votes(2), [])).toMatchObject({ annulled: false, open: false });
  });
});

describe('pontos de uma categoria', () => {
  const points = (...texts: string[]) => pointsFor(texts.map((text) => ({ text, status: statusOf(text, 'A', text.endsWith('*')) })));

  it('única, diferentes, repetidas, vazia, letra errada e anulada', () => {
    expect(points('Ana', '', 'Bia')).toEqual([15, 0, 0]);
    expect(points('Ana', 'Alex')).toEqual([10, 10]);
    expect(points('Água', 'agua!', 'Alex')).toEqual([5, 5, 10]);
    expect(points('Ana', 'Ana*', 'Alex')).toEqual([10, 0, 10]);
    expect(points('Ana', 'Alho*')).toEqual([15, 0]);
  });
});

describe('escrita e STOP', () => {
  it('letra, escrita e, sem STOP, conferência no fim do tempo', () => {
    const game = new Game();
    expect(game.view()).toMatchObject({ phase: 'letter', letter: 'A', round: 1, deadline: 4000 });
    game.wait(4000);
    expect(game.view()).toMatchObject({ phase: 'writing', deadline: 64_000 });
    game.wait(60_000);
    expect(game.view()).toMatchObject({ phase: 'review', review: { category: 0 }, stoppedBy: null });
  });

  it('respostas alheias não vazam; só o andamento é público e só ele gera reenvio', () => {
    const game = new Game();
    game.wait(4000);
    expect(game.fill('bia', 'Abacaxi')).toEqual([VIEW]);
    expect(game.fill('bia', 'Abacaxis')).toEqual([[]]);
    expect(JSON.stringify(game.view('ana'))).not.toContain('Abacaxi');
    expect(game.view('ana').scores[1]).toMatchObject({ filled: 1 });
    expect(game.view('bia').answers).toEqual(['Abacaxis', '', '', '']);
    game.fill('bia', 'Abacaxi', 'Anta secreta');
    game.wait(60_000);
    expect(JSON.stringify(game.view('ana'))).not.toContain('Anta');
  });

  it('STOP exige tudo com a letra certa e dá 5 s para terminar', () => {
    const game = new Game();
    game.wait(4000);
    const stop = { type: 'stop', round: 1 } as const;
    game.fill('bia', 'Ana', 'Anta', 'Arroz', 'Bola');
    expect(game.act('bia', stop)).toEqual([]);
    game.fill('bia', 'Ana', 'Anta', 'Arroz', 'Anel');
    expect(game.act('bia', stop)).toEqual(VIEW);
    expect(game.act('bia', stop)).toEqual([]);
    expect(game.view()).toMatchObject({ phase: 'stopping', stoppedBy: { name: 'BIA' }, deadline: 9000 });
    game.fill('caio', 'Alex');
    game.wait(5000);
    expect(game.answer('caio').text).toBe('Alex');
    expect(game.fill('caio', 'Aline')).toEqual([[]]);
  });

  it('STOP no fim não aumenta o tempo', () => {
    const game = new Game();
    game.wait(62_000);
    game.fill('bia', 'Ana', 'Anta', 'Arroz', 'Anel');
    game.act('bia', { type: 'stop', round: 1 });
    expect(game.view().deadline).toBe(64_000);
  });
});

describe('contestação', () => {
  const answers = { ana: ['Alice'], bia: ['Abc'], caio: ['Alex'], duda: ['alex'] };
  const four = () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    game.review(answers);
    return game;
  };

  it('termina quando todos votam: só aí anula, ajusta os pontos e trava', () => {
    const game = four();
    expect(game.view().review!.answers.map(({ points }) => points)).toEqual([10, 10, 5, 5]);
    expect(game.vote('ana', 'bia')).toEqual(VIEW);
    expect(game.answer('bia')).toMatchObject({ status: 'valid', contest: { against: 1, inFavor: 0, needed: 2, voters: 3, myVote: false, closed: false, waitingFor: ['CAIO', 'DUDA'] } });
    expect(game.answer('bia', 'caio').contest!.myVote).toBeNull();
    game.vote('caio', 'bia');
    expect(game.answer('bia')).toMatchObject({ status: 'valid', points: 10, contest: { closed: false, waitingFor: ['DUDA'] } });
    game.vote('caio', 'bia', true);
    game.vote('caio', 'bia');
    game.vote('duda', 'bia', true);
    expect(game.answer('bia')).toMatchObject({ status: 'annulled', points: 0, contest: { against: 2, inFavor: 1, closed: true, waitingFor: [] } });
    expect(game.vote('caio', 'bia', true)).toEqual([]);
    game.send({ type: 'connection', playerId: 'caio', connected: false });
    expect(game.answer('bia').status).toBe('annulled');
  });

  it('ninguém vota na própria palavra, nem contesta vazia, errada ou de outra categoria', () => {
    const game = new Game();
    game.review({ ana: ['Alice'], bia: ['Bruna'] });
    expect(game.vote('ana', 'ana')).toEqual([]);
    expect(game.vote('ana', 'bia')).toEqual([]);
    expect(game.vote('ana', 'caio')).toEqual([]);
    expect(game.vote('bia', 'ana', true)).toEqual([]);
    expect(game.act('bia', { type: 'vote', round: 1, category: 1, playerId: 'ana', accept: false })).toEqual([]);
    expect(game.answer('bia').status).toBe('wrongLetter');
    expect(game.answer('ana').points).toBe(15);
  });

  it('queda de conexão muda o total de votantes', () => {
    const game = four();
    game.vote('ana', 'bia');
    game.send({ type: 'connection', playerId: 'caio', connected: false });
    expect(game.answer('bia')).toMatchObject({ status: 'valid', contest: { needed: 2, voters: 2 } });
    game.send({ type: 'leave', playerId: 'duda' });
    expect(game.answer('bia')).toMatchObject({ status: 'annulled', contest: { needed: 1, voters: 1, closed: true } });
    expect(game.view().deadline).not.toBeNull();
  });

  it('o relógio espera a votação e volta com pelo menos 8 s; ninguém avança antes', () => {
    const game = four();
    game.wait(19_000);
    game.vote('ana', 'bia');
    expect(game.view().deadline).toBeNull();
    game.wait(10 * 60_000);
    expect(game.view().review!.voting).toBe(true);
    expect(game.next()).toEqual([]);
    game.vote('caio', 'bia', true);
    game.vote('ana', 'caio');
    game.vote('duda', 'bia', true);
    expect(game.view()).toMatchObject({ deadline: null, review: { category: 0, voting: true } });
    expect(game.next()).toEqual([]);
    game.vote('bia', 'caio', true);
    game.vote('duda', 'caio', true);
    expect(game.view().deadline).toBe(game.now + 8000);
    expect(game.next(false)).toEqual([]);
    expect(game.next()).toEqual(VIEW);
    expect(game.view().review).toMatchObject({ category: 1, voting: false });
    expect(game.view().scores.map(({ score }) => score)).toEqual([10, 10, 5, 5]);
  });

  it('pausa: só o anfitrião, sem relógio, com votos abertos; o play segue para a próxima categoria', () => {
    const game = four();
    const pause = { type: 'pause', stepId: game.view().stepId } as const;
    expect(game.act('bia', pause)).toEqual([]);
    expect(game.act('ana', pause, true)).toEqual(VIEW);
    expect(game.act('ana', pause, true)).toEqual([]);
    expect(game.view()).toMatchObject({ phase: 'review', paused: true, deadline: null });
    expect(game.session.nextDeadline()).toBeNull();
    game.wait(10 * 60_000);
    game.vote('ana', 'bia');
    game.vote('caio', 'bia');
    expect(game.next()).toEqual([]);
    game.vote('duda', 'bia');
    expect(game.view()).toMatchObject({ paused: true, deadline: null, review: { voting: false } });
    expect(game.next(false)).toEqual([]);
    expect(game.next()).toEqual(VIEW);
    expect(game.view()).toMatchObject({ paused: false, deadline: game.now + 20_000, review: { category: 1 } });
    expect(game.view().scores.map(({ score }) => score)).toEqual([10, 0, 5, 5]);
  });

  it('pausa só existe na conferência', () => {
    const game = new Game();
    game.wait(4000);
    expect(game.act('ana', { type: 'pause', stepId: game.view().stepId }, true)).toEqual([]);
  });

  it('o anfitrião encerra a votação de quem não vota; voto que faltou favorece a palavra', () => {
    const game = four();
    game.vote('ana', 'bia');
    const close = { type: 'closeVote', round: 1, category: 0, playerId: 'bia' } as const;
    expect(game.act('caio', close)).toEqual([]);
    expect(game.act('ana', { ...close, playerId: 'caio' }, true)).toEqual([]);
    expect(game.act('ana', close, true)).toEqual(VIEW);
    expect(game.act('ana', close, true)).toEqual([]);
    expect(game.answer('bia')).toMatchObject({ status: 'valid', contest: { closed: true, waitingFor: [] } });
    // A contestação não gastou o tempo da conferência.
    expect(game.view().deadline).toBe(game.now + 20_000);
    game.wait(20_000);
    expect(game.view().scores[1]!.score).toBe(10);
  });
});

describe('andamento', () => {
  it('rodadas com letras diferentes, placar entre elas e pódio no fim', () => {
    const game = new Game();
    const letters: string[] = [];
    for (let round = 1; round <= 3; round++) {
      letters.push(game.view().letter);
      game.review({ bia: [`${game.view().letter}xx`] });
      for (let category = 0; category < 4; category++) game.next();
      if (round === 3) break;
      expect(game.view()).toMatchObject({ phase: 'score', round });
      expect(game.view().scores[1]).toMatchObject({ score: 15 * round, turnPoints: 15 });
      game.next();
    }
    expect(letters).toEqual(['A', 'B', 'C']);
    expect(game.view()).toMatchObject({ phase: 'finished', deadline: null });
    expect(game.session.nextDeadline()).toBeNull();
    expect(game.session.result()!.ranking[0]).toEqual({ playerId: 'bia', name: 'BIA', team: null, score: 45 });
  });

  it('quem entra na escrita joga; quem entra na conferência espera a próxima letra', () => {
    const game = new Game();
    game.wait(4000);
    game.send({ type: 'join', player: player('duda') });
    game.fill('duda', 'Alex');
    game.wait(60_000);
    expect(game.answer('duda').points).toBe(15);
    game.send({ type: 'join', player: player('edu') });
    expect(game.view().review!.answers.map(({ playerId }) => playerId)).not.toContain('edu');
    game.wait(100_000);
    expect(game.view('edu')).toMatchObject({ round: 2, phase: 'letter' });
    game.wait(4000);
    expect(game.view('edu').answers).toEqual(['', '', '', '']);
  });

  it('com menos de duas pessoas, termina', () => {
    const game = new Game(['ana', 'bia']);
    game.send({ type: 'leave', playerId: 'bia' });
    expect(game.view().phase).toBe('finished');
  });
});
