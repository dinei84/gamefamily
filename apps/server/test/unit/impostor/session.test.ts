import { impostorSettingsSchema, type ImpostorAction, type ImpostorSettings } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/core/game';
import { isRightGuess, mostVoted, pointsFor } from '../../../src/games/impostor/rules';
import { ImpostorSession } from '../../../src/games/impostor/session';
import { seededRandom, WORDS } from '../../helpers/fixtures';
import { player } from '../../helpers/rabisco-game';

const VIEW = [{ type: 'view' }];
type Loose = ImpostorAction extends infer A ? (A extends { stepId: number } ? Omit<A, 'stepId'> : never) : never;

/** random = 0: a palavra é a primeira ("gato"), o impostor é ana e a ordem de falar é a que a visão mostrar. */
class Game {
  now = 0;
  readonly session: ImpostorSession;
  constructor(readonly ids = ['ana', 'bia', 'caio', 'duda'], settings: Partial<ImpostorSettings> = {}, readonly random = () => 0) {
    this.session = new ImpostorSession({
      players: ids.map((id) => player(id)),
      settings: impostorSettingsSchema.parse({ rounds: 3, laps: 1, ...settings }),
      words: WORDS.filter(({ difficulty }) => difficulty !== 'hard'),
      bank: WORDS.map(({ text }) => text),
      ctx: { now: 0, random },
    });
  }
  send(event: GameEvent<ImpostorAction>) {
    return this.session.handle(event, { now: this.now, random: this.random });
  }
  act(playerId: string, action: Loose, { fromHost = false, stepId = this.view().stepId } = {}) {
    return this.send({ type: 'action', playerId, action: { ...action, stepId } as ImpostorAction, latencyMs: 0, fromHost });
  }
  host(type: 'next' | 'pause') {
    return this.act('ana', { type }, { fromHost: true });
  }
  view(id = 'ana') {
    return this.session.viewFor(id, this.now);
  }
  wait(ms: number) {
    const end = this.now + ms;
    for (let next = this.session.nextDeadline(); next !== null && next <= end; next = this.session.nextDeadline()) {
      this.now = next;
      this.send({ type: 'timeout' });
    }
    this.now = end;
  }
  allSeen() {
    for (const { id } of this.view().people) this.act(id, { type: 'seen' });
  }
  toDiscussion() {
    this.allSeen();
    while (this.view().phase === 'clues') this.act(this.view().speaker!.id, { type: 'spoke' });
  }
  toVoting() {
    this.toDiscussion();
    this.host('next');
  }
  votes(ballot: Record<string, string>) {
    return Object.entries(ballot).map(([voter, playerId]) => this.act(voter, { type: 'vote', playerId }));
  }
  connected(playerId: string, connected: boolean) {
    return this.send({ type: 'connection', playerId, connected });
  }
  leave(playerId: string) {
    return this.send({ type: 'leave', playerId });
  }
  points() {
    return Object.fromEntries(this.view().scores.map(({ playerId, turnPoints }) => [playerId, turnPoints]));
  }
}

const CAUGHT = { ana: 'bia', bia: 'ana', caio: 'ana', duda: 'bia' };
const caught = () => {
  const game = new Game();
  game.toVoting();
  game.votes({ ...CAUGHT, duda: 'ana' });
  return game;
};

describe('regras', () => {
  it('só acusa quem é o mais votado sozinho', () => {
    expect(mostVoted(new Map([['a', 'x'], ['b', 'x'], ['c', 'y']]))).toBe('x');
    expect(mostVoted(new Map([['a', 'x'], ['b', 'y']]))).toBeNull();
    expect(mostVoted(new Map())).toBeNull();
  });

  it('pontos dos três desfechos', () => {
    const ballot = new Map([['a', 'x'], ['b', 'a'], ['x', 'a']]);
    const points = (result: { caught: boolean; guessed: boolean }) => ['a', 'b', 'x'].map((id) => pointsFor(id, { impostorId: 'x', ballot, ...result }));
    expect(points({ caught: false, guessed: false })).toEqual([10, 0, 30]);
    expect(points({ caught: true, guessed: true })).toEqual([10, 0, 20]);
    expect(points({ caught: true, guessed: false })).toEqual([20, 10, 0]);
  });

  it.each([
    ['Gato', 'gato', true],
    ['o gato', 'gato', true],
    ['gatos', 'gato', true],
    ['gtao', 'gato', true],
    ['violao', 'violão', true],
    ['violoa', 'violão', true],
    ['pe de muleque', 'pé de moleque', true],
    ['guarda chuva', 'guarda-chuva', true],
    ['pato', 'gato', false],
    ['guarda', 'guarda-chuva', false],
    ['gato cachorro', 'gato', false],
    ['so', 'sol', false],
    ['!!!', 'gato', false],
  ])('palpite "%s" para "%s": %s', (guess, word, right) => {
    expect(isRightGuess(guess, word, ['gato', 'pato', 'violão', 'sol'])).toBe(right);
  });
});

describe('segredo', () => {
  it('a palavra e o papel só vão a quem é de direito', () => {
    const game = new Game();
    expect(game.view('ana')).toMatchObject({ phase: 'secret', role: 'impostor', word: null, theme: 'Teste', deadline: 30_000 });
    expect(game.view('bia')).toMatchObject({ role: 'innocent', word: 'gato' });
    const { role: _role, word: _word, ...impostor } = game.view('ana');
    const { role: _r, word: _w, ...innocent } = game.view('bia');
    expect(impostor).toEqual(innocent);
  });

  it('o impostor não recebe a palavra em nenhuma etapa antes do resultado', () => {
    const game = new Game();
    const check = () => expect(JSON.stringify(game.view('ana'))).not.toContain('gato');
    check();
    game.allSeen();
    check();
    game.toDiscussion();
    check();
    game.host('next');
    check();
    game.votes({ ...CAUGHT, duda: 'ana' });
    expect(game.view().phase).toBe('lastChance');
    check();
    game.wait(20_000);
    expect(game.view('ana').word).toBe('gato');
  });

  it('começa quando todos os conectados viram, ou no fim do tempo', () => {
    const game = new Game();
    for (const id of ['ana', 'bia', 'caio']) game.act(id, { type: 'seen' });
    expect(game.act('caio', { type: 'seen' })).toEqual([]);
    expect(game.view()).toMatchObject({ phase: 'secret', waitingFor: ['duda'] });
    expect(game.host('next')).toEqual([]);
    game.connected('duda', false);
    expect(game.view().phase).toBe('clues');
    const slow = new Game();
    slow.wait(30_000);
    expect(slow.view().phase).toBe('clues');
  });

  it('todos fora do ar não encerram a etapa', () => {
    const game = new Game();
    for (const id of game.ids) game.connected(id, false);
    expect(game.view().phase).toBe('secret');
  });
});

describe('dicas e discussão', () => {
  it('cada um fala uma vez por volta; só quem está na vez encerra, e o anfitrião pula', () => {
    const game = new Game(undefined, { laps: 2 });
    game.allSeen();
    const order = game.view().people.map(({ id }) => id);
    const spoken: string[] = [];
    while (game.view().phase === 'clues') {
      const { speaker, lap } = game.view();
      expect(lap).toBe(spoken.length < 4 ? 1 : 2);
      const other = order.find((id) => id !== speaker!.id)!;
      expect(game.act(other, { type: 'spoke' })).toEqual([]);
      spoken.push(speaker!.id);
      if (spoken.length === 3) game.host('next');
      else if (spoken.length === 5) game.wait(30_000);
      else game.act(speaker!.id, { type: 'spoke' });
    }
    expect(spoken).toEqual([...order, ...order]);
    expect(game.view()).toMatchObject({ phase: 'discussion', deadline: game.now + 60_000 });
  });

  it('toque duplo não pula a vez seguinte', () => {
    const game = new Game();
    game.allSeen();
    const { stepId } = game.view();
    game.host('next');
    expect(game.act('ana', { type: 'next' }, { fromHost: true, stepId })).toEqual([]);
  });

  it('quem está sem conexão perde a vez, e quem sai passa a palavra', () => {
    const game = new Game();
    const [first, second, third] = game.view().people.map(({ id }) => id).filter((id) => id !== 'ana') as [string, string, string];
    game.connected(first, false);
    game.allSeen();
    while (game.view().speaker!.id !== second) game.act(game.view().speaker!.id, { type: 'spoke' });
    game.leave(second);
    expect([third, 'ana']).toContain(game.view().speaker!.id);
    expect(game.view().people).toHaveLength(3);
  });

  it('pausa: só o anfitrião, sem relógio, até ir para a votação', () => {
    const game = new Game();
    game.toDiscussion();
    expect(game.act('bia', { type: 'pause' })).toEqual([]);
    expect(game.host('pause')).toEqual(VIEW);
    game.wait(10 * 60_000);
    expect(game.view()).toMatchObject({ phase: 'discussion', paused: true, deadline: null });
    game.host('next');
    expect(game.view()).toMatchObject({ phase: 'voting', paused: false, deadline: null });
  });
});

describe('votação e desfecho', () => {
  it('voto é secreto, pode mudar, não vale em si mesmo e termina com o último', () => {
    const game = new Game();
    game.toVoting();
    expect(game.votes({ bia: 'bia', caio: 'ninguém' })).toEqual([[], []]);
    game.votes({ bia: 'caio' });
    game.votes({ bia: 'ana', caio: 'ana', duda: 'ana' });
    expect(game.view('bia').myVote).toBe('ana');
    expect(game.view('ana')).toMatchObject({ phase: 'voting', myVote: null, outcome: null, waitingFor: ['ana'] });
    game.wait(10 * 60_000);
    game.votes({ ana: 'bia' });
    expect(game.view('duda')).toMatchObject({ phase: 'lastChance', deadline: game.now + 20_000, outcome: { caught: true, impostor: { id: 'ana' } } });
  });

  it('empate salva o impostor', () => {
    const game = new Game();
    game.toVoting();
    game.votes(CAUGHT);
    expect(game.view()).toMatchObject({ phase: 'result', outcome: { caught: false } });
    expect(game.points()).toEqual({ ana: 30, bia: 10, caio: 10, duda: 0 });
  });

  it('pego: um palpite só, e só dele', () => {
    const right = caught();
    expect(right.act('bia', { type: 'guess', text: 'gato' })).toEqual([]);
    expect(right.host('next')).toEqual([]);
    right.act('ana', { type: 'guess', text: 'GATO' });
    expect(right.view()).toMatchObject({ phase: 'result', outcome: { guess: { text: 'GATO', correct: true } } });
    expect(right.points()).toEqual({ ana: 20, bia: 10, caio: 10, duda: 10 });

    const wrong = caught();
    wrong.act('ana', { type: 'guess', text: 'casa' });
    expect(wrong.act('ana', { type: 'guess', text: 'gato' })).toEqual([]);
    expect(wrong.points()).toEqual({ ana: 0, bia: 20, caio: 20, duda: 20 });
  });

  it('o anfitrião encerra a votação com os votos que há', () => {
    const game = new Game();
    game.toVoting();
    game.votes({ bia: 'ana' });
    expect(game.act('bia', { type: 'next' })).toEqual([]);
    game.host('next');
    expect(game.view().outcome).toMatchObject({ caught: true, votes: [{ voter: { id: 'bia' } }] });
  });
});

describe('quem entra e quem sai', () => {
  it('impostor sai: rodada anulada, sem pontos, com outra palavra', () => {
    const game = new Game();
    game.toVoting();
    game.leave('ana');
    expect(game.view('bia')).toMatchObject({ phase: 'secret', round: 1, restarted: { name: 'ANA', wasImpostor: true }, role: 'impostor' });
    expect(game.view('caio').word).not.toBe('gato');
    expect(game.view('bia').scores.every(({ score }) => score === 0)).toBe(true);
  });

  it('impostor pego que sai não escapa', () => {
    const game = caught();
    game.leave('ana');
    expect(game.view('bia')).toMatchObject({ phase: 'result', outcome: { caught: true, impostor: { name: 'ANA' }, guess: null } });
    expect(game.points()).toEqual({ bia: 20, caio: 20, duda: 20 });
  });

  it('inocente sai na votação: os votos nele caem e a votação segue', () => {
    const game = new Game();
    game.toVoting();
    game.votes({ ana: 'duda', bia: 'ana', caio: 'ana' });
    game.leave('duda');
    expect(game.view()).toMatchObject({ phase: 'voting', waitingFor: ['ana'], myVote: null });
  });

  it('quem chega no meio assiste sem a palavra e joga na próxima rodada', () => {
    const game = new Game();
    game.toVoting();
    game.send({ type: 'join', player: player('edu') });
    expect(game.view('edu')).toMatchObject({ role: 'watcher', word: null });
    expect(game.act('edu', { type: 'vote', playerId: 'ana' })).toEqual([]);
    game.votes(CAUGHT);
    game.host('next');
    expect(game.view('edu')).toMatchObject({ round: 2, phase: 'secret', role: 'innocent' });
  });

  it('com menos de três, termina', () => {
    const game = new Game(['ana', 'bia', 'caio']);
    game.leave('caio');
    expect(game.view().phase).toBe('finished');
    expect(game.session.nextDeadline()).toBeNull();
  });
});

it('partida inteira: palavras não se repetem e o placar soma até o pódio', () => {
  const game = new Game(undefined, { rounds: 8 }, seededRandom(7));
  const words = new Set<string>();
  const impostors = new Set<string>();
  for (let round = 1; round <= 8; round++) {
    expect(game.view().round).toBe(round);
    const impostorId = game.ids.find((id) => game.view(id).role === 'impostor')!;
    expect(game.ids.filter((id) => game.view(id).role === 'impostor')).toHaveLength(1);
    impostors.add(impostorId);
    game.toVoting();
    game.host('next');
    words.add(game.view().word!);
    game.host('next');
  }
  expect(words.size).toBe(8);
  expect(impostors.size).toBeGreaterThan(1);
  expect(game.view()).toMatchObject({ phase: 'finished', deadline: null });
  expect(game.session.result()!.ranking.reduce((sum, { score }) => sum + score, 0)).toBe(240);
});
