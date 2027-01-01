import { MICO_ANIMALS, micoPairsFor, micoSettingsSchema, type MicoAction, type MicoFigure, type MicoSettings } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/core/game';
import { MicoSession } from '../../../src/games/mico/session';
import { seededRandom } from '../../helpers/fixtures';
import { player } from '../../helpers/rabisco-game';

interface Inside {
  players: { id: string; hand: MicoFigure[]; pairs: MicoFigure[]; place: number | null; score: number; roundPoints: number; inRound: boolean }[];
}

/** Conhece todas as mãos por dentro e pode trocá-las, para montar a situação de cada teste. */
class Game {
  now = 0;
  readonly random;
  readonly session: MicoSession;
  constructor(ids = ['ana', 'bia', 'caio'], settings: Partial<MicoSettings> = {}, seed = 7) {
    this.random = seededRandom(seed);
    this.session = new MicoSession({ players: ids.map((id) => player(id)), settings: micoSettingsSchema.parse(settings), ctx: { now: 0, random: this.random } });
  }
  get inside() {
    return (this.session as unknown as Inside).players;
  }
  get order() {
    return this.view().people.map(({ id }) => id);
  }
  hand(id: string) {
    return this.inside.find((each) => each.id === id)!.hand;
  }
  /** Mãos novas, na ordem de jogar, com o primeiro da ordem na vez. */
  deal(...hands: MicoFigure[][]) {
    this.inside.forEach((each, index) => Object.assign(each, { hand: hands[index] ?? [], pairs: [], place: null, score: 0, roundPoints: 0, inRound: index < hands.length }));
    this.wait(6000);
    expect(this.view()).toMatchObject({ phase: 'turn', turn: { by: this.order[0] } });
    return this.order as [string, string, string, string];
  }
  send(event: GameEvent<MicoAction>) {
    return this.session.handle(event, { now: this.now, random: this.random });
  }
  act(playerId: string, action: MicoAction, fromHost = false) {
    return this.send({ type: 'action', playerId, action, latencyMs: 0, fromHost });
  }
  draw(card = 0, playerId = this.view().turn!.by, stepId = this.view().stepId) {
    return this.act(playerId, { type: 'draw', stepId, card });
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
  connected(playerId: string, connected: boolean) {
    return this.send({ type: 'connection', playerId, connected });
  }
  leave(playerId: string) {
    return this.send({ type: 'leave', playerId });
  }
  points() {
    return Object.fromEntries(this.view().scores.map(({ playerId, score }) => [playerId, score]));
  }
  cards() {
    return this.inside.flatMap(({ hand, pairs }) => [...hand, ...pairs, ...pairs]).sort();
  }
}

const PEOPLE = Array.from({ length: 10 }, (_, index) => `p${index}`);

describe('distribuição', () => {
  it.each([2, 3, 4, 5, 6, 10])('com %i pessoas: um Mico, dois de cada animal, e nenhum par na mão', (count) => {
    const game = new Game(PEOPLE.slice(0, count));
    const cards = game.cards();
    expect(cards).toHaveLength(micoPairsFor(count) * 2 + 1);
    expect(cards.filter((card) => card === 'mico')).toHaveLength(1);
    for (const animal of MICO_ANIMALS) expect([0, 2]).toContain(cards.filter((card) => card === animal).length);
    for (const { hand } of game.inside) expect(new Set(hand).size).toBe(hand.length);
    const dealt = game.inside.map(({ hand, pairs }) => hand.length + pairs.length * 2);
    expect(Math.max(...dealt) - Math.min(...dealt)).toBeLessThanOrEqual(1);
  });

  it('os pares baixados ficam à vista; das outras mãos só se sabe a quantidade', () => {
    const game = new Game();
    for (const id of game.order) {
      const view = game.view(id);
      expect(view.hand).toEqual(game.hand(id));
      expect(view.people.map(({ cards, pairs }) => ({ cards, pairs }))).toEqual(game.inside.map(({ hand, pairs }) => ({ cards: hand.length, pairs })));
      expect(Object.keys(view.people[0]!).sort()).toEqual(['cards', 'connected', 'id', 'name', 'pairs', 'place']);
    }
  });
});

describe('vez', () => {
  it('par: as duas cartas saem da mão, todos veem qual foi, e a vez passa', () => {
    const game = new Game();
    const [a, b, c] = game.deal(['gato', 'urso'], ['gato', 'mico'], ['urso', 'sapo']);
    game.draw(0);
    expect(game.hand(a)).toEqual(['urso']);
    expect(game.hand(b)).toEqual(['mico']);
    for (const id of [a, b, c]) expect(game.view(id)).toMatchObject({ phase: 'drawn', lastDraw: { by: { id: a }, from: { id: b }, figure: 'gato', paired: true, auto: false } });
    game.wait(2000);
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { by: b, from: c } });
  });

  it('sem par: a carta fica com quem puxou, e só os dois sabem qual é', () => {
    const game = new Game();
    const [a, b, c] = game.deal(['gato', 'urso'], ['mico', 'gato'], ['urso', 'sapo']);
    game.draw(0);
    expect([...game.hand(a)].sort()).toEqual(['gato', 'mico', 'urso']);
    expect(game.view(a).lastDraw!.figure).toBe('mico');
    expect(game.view(b).lastDraw!.figure).toBe('mico');
    expect(game.view(c).lastDraw).toMatchObject({ figure: null, paired: false });
    expect(game.view(c).hand).toEqual(['urso', 'sapo']);
  });

  it('a carta nova entra em qualquer lugar da mão', () => {
    const places = new Set(
      Array.from({ length: 30 }, (_, seed) => {
        const game = new Game(undefined, {}, seed);
        const [a] = game.deal(['gato', 'urso', 'panda'], ['mico', 'gato'], ['urso', 'panda']);
        game.draw(0);
        return game.hand(a).indexOf('mico');
      }),
    );
    expect(places).toEqual(new Set([0, 1, 2, 3]));
  });

  it('tempo esgotado: o jogo puxa uma carta qualquer', () => {
    const game = new Game();
    const [a] = game.deal(['gato', 'urso'], ['gato', 'mico'], ['urso']);
    game.wait(14_999);
    expect(game.view().phase).toBe('turn');
    game.wait(1);
    expect(game.view()).toMatchObject({ phase: 'drawn', lastDraw: { by: { id: a }, auto: true } });
  });

  it('ignora quem não está na vez, posição que não existe e toque atrasado ou repetido', () => {
    const game = new Game();
    const [a, b] = game.deal(['gato', 'urso'], ['gato', 'mico'], ['urso']);
    const { stepId } = game.view();
    expect(game.draw(0, b)).toEqual([]);
    expect(game.draw(2)).toEqual([]);
    expect(game.draw(0)).toEqual([{ type: 'view' }]);
    expect(game.draw(0, a, game.view().stepId)).toEqual([]);
    game.wait(2000);
    expect(game.draw(0, a, stepId)).toEqual([]);
    expect(game.draw(0, b, stepId)).toEqual([]);
  });

  it('embaralhar muda só a ordem da própria mão, mesmo fora da vez, e não mexe no relógio', () => {
    const game = new Game();
    const [, b] = game.deal(['gato'], ['gato', 'mico', 'urso', 'sapo', 'panda', 'leao'], ['urso', 'sapo', 'panda', 'leao']);
    const before = game.hand(b);
    const { stepId, deadline } = game.view();
    expect(game.act(b, { type: 'shuffle' })).toEqual([{ type: 'view' }]);
    expect(game.hand(b)).not.toEqual(before);
    expect([...game.hand(b)].sort()).toEqual([...before].sort());
    expect(game.view()).toMatchObject({ stepId, deadline });
  });
});

describe('salvar-se e pagar o mico', () => {
  it('quem fica sem cartas é pulado; o último paga o mico e não ganha pontos', () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    const [a, b, c, d] = game.deal(['gato', 'urso'], ['gato'], ['urso', 'sapo'], ['sapo', 'mico']);
    game.draw(0); // a faz par de gatos, e b perde a última carta.
    expect(game.view().people.map(({ place }) => place)).toEqual([null, 1, null, null]);
    game.wait(2000);
    expect(game.view().turn).toEqual({ by: c, from: d });
    game.draw(0); // par de sapos
    game.wait(2000);
    expect(game.view().turn).toEqual({ by: d, from: a });
    game.draw(0); // d leva o urso; a se salva
    game.wait(2000);
    expect(game.view().turn).toEqual({ by: c, from: d });
    game.draw(game.hand(d).indexOf('urso'));
    expect(game.view().phase).toBe('drawn');
    game.wait(2000);
    expect(game.view()).toMatchObject({ phase: 'result', loser: { id: d } });
    expect(game.points()).toEqual({ [b]: 3, [a]: 2, [c]: 1, [d]: 0 });
  });

  it('dois salvos na mesma jogada dividem o lugar, e o seguinte pula um', () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    const [a, b, c, d] = game.deal(['gato'], ['gato'], ['urso'], ['urso', 'mico']);
    game.draw(0);
    game.wait(2000);
    expect(game.view().turn).toEqual({ by: c, from: d });
    game.draw(0);
    expect(game.view().people.map(({ place }) => place)).toEqual([1, 1, 3, null]);
    expect(game.points()).toEqual({ [a]: 3, [b]: 3, [c]: 1, [d]: 0 });
  });

  it.each([5, 30] as const)('o intervalo de %i segundos separa as rodadas', (breakSeconds) => {
    const game = new Game(['ana', 'bia'], { breakSeconds });
    game.deal(['gato'], ['gato', 'mico']);
    game.draw(0);
    game.wait(2000 + breakSeconds * 1000 - 1);
    expect(game.view()).toMatchObject({ phase: 'result', round: 1 });
    game.wait(1);
    expect(game.view()).toMatchObject({ phase: 'deal', round: 2 });
  });

  it('o anfitrião encurta o resultado; só ele', () => {
    const game = new Game(['ana', 'bia']);
    const [a, b] = game.deal(['gato'], ['gato', 'mico']);
    expect(game.act(a, { type: 'next', stepId: game.view().stepId }, true)).toEqual([]);
    game.draw(0);
    game.wait(2000);
    const next = { type: 'next', stepId: game.view().stepId } as const;
    expect(game.act(b, next)).toEqual([]);
    game.act(a, next, true);
    expect(game.view()).toMatchObject({ phase: 'deal', round: 2, loser: null, lastDraw: null });
  });

  it.each([2, 3, 6, 10])('com %i pessoas, sozinho o jogo sempre chega ao fim, com um mico por rodada', (count) => {
    for (let seed = 0; seed < 15; seed++) {
      const game = new Game(PEOPLE.slice(0, count), { rounds: 3 }, seed);
      const losers = new Map<number, string>();
      for (let steps = 0; game.view().phase !== 'finished'; steps++) {
        expect(steps).toBeLessThan(3000);
        expect(game.cards()).toHaveLength(micoPairsFor(count) * 2 + 1);
        game.now = game.session.nextDeadline()!;
        game.send({ type: 'timeout' });
        const { phase, round, loser } = game.view();
        if (phase === 'result') {
          losers.set(round, loser!.id);
          expect(game.hand(loser!.id)).toEqual(['mico']);
        }
      }
      expect(losers.size).toBe(3);
      expect(game.session.nextDeadline()).toBeNull();
      const { ranking } = game.session.result()!;
      expect(ranking).toHaveLength(count);
      expect(ranking.map(({ score }) => score)).toEqual(ranking.map(({ score }) => score).sort((x, y) => y - x));
    }
  });
});

describe('presença', () => {
  it('quem sai tem as cartas repartidas, formando pares, e a vez continua', () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    const [a, b, c, d] = game.deal(['gato', 'urso', 'mico'], ['gato', 'urso', 'panda'], ['sapo', 'leao'], ['sapo', 'leao', 'panda']);
    const total = game.cards().length;
    game.leave(b);
    expect(game.cards()).toHaveLength(total);
    for (const { hand } of game.inside) expect(new Set(hand).size).toBe(hand.length);
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { by: a, from: c }, leaver: expect.any(String) });
    expect(game.order).toEqual([a, c, d]);
  });

  it('quem sai na própria vez passa a vez', () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    const [a, b, c] = game.deal(['gato'], ['urso', 'panda', 'tigre'], ['sapo', 'leao', 'mico'], ['gato', 'urso', 'panda', 'tigre', 'sapo', 'leao']);
    game.leave(a);
    expect(game.view('bia')).toMatchObject({ phase: 'turn', turn: { by: b, from: c }, deadline: game.now + 15_000 });
  });

  it('restavam dois com cartas: quem sai paga o mico, e o outro se salva', () => {
    const game = new Game();
    const [a, b, c] = game.deal(['gato'], ['gato', 'urso', 'mico'], ['urso']);
    game.draw(0);
    game.wait(2000);
    expect(game.view().turn).toEqual({ by: b, from: c });
    game.leave(b);
    expect(game.view(a)).toMatchObject({ phase: 'result', loser: { id: b } });
    expect(game.points()).toEqual({ [a]: 3, [c]: 2 });
  });

  it('sobrou uma pessoa: termina só com ela no pódio', () => {
    const game = new Game(['ana', 'bia']);
    const [a, b] = game.order;
    game.leave(a!);
    expect(game.session.result()!.ranking).toEqual([{ playerId: b, name: expect.any(String), team: null, score: expect.any(Number) }]);
  });

  it('quem chega no meio espera a próxima rodada; quem volta com o mesmo nome retoma os pontos', () => {
    const game = new Game();
    const [a, b, c] = game.deal(['gato', 'urso'], ['gato'], ['urso', 'mico']);
    game.draw(0); // b se salva em 1º
    const { name } = game.view().people.find(({ id }) => id === b)!;
    game.leave(b);
    expect(game.points()[b]).toBe(3);
    game.send({ type: 'join', player: player('novo') });
    game.send({ type: 'join', player: { ...player('volta'), name: name.toUpperCase() } });
    expect(game.order).toEqual([a, 'volta', c, 'novo']);
    expect(game.points()).toMatchObject({ volta: 3, novo: 0 });
    expect(game.view('novo')).toMatchObject({ hand: [] });
    expect(game.view().people.at(-1)).toMatchObject({ cards: 0, place: null });
    while (game.view().round === 1) game.wait(1000);
    expect(game.view('novo').hand.length + game.view().people.at(-1)!.pairs.length).toBeGreaterThan(0);
  });

  it('sem conexão na vez: o jogo puxa em 4 segundos; se voltar antes, o tempo é o de sempre', () => {
    const game = new Game();
    const [a] = game.deal(['gato', 'urso'], ['gato', 'mico'], ['urso']);
    const start = game.now;
    game.wait(1000);
    game.connected(a, false);
    expect(game.view().deadline).toBe(start + 5000);
    game.wait(3000);
    game.connected(a, true);
    expect(game.view().deadline).toBe(start + 15_000);
    game.connected(a, false);
    game.wait(4000);
    expect(game.view().lastDraw).toMatchObject({ by: { id: a }, auto: true });
  });

  it('todos fora do ar: a partida espera, e a etapa recomeça com o primeiro que voltar', () => {
    const game = new Game();
    const [a, b, c] = game.deal(['gato', 'urso'], ['gato', 'mico'], ['urso']);
    for (const id of [a, b, c]) game.connected(id, false);
    game.wait(100_000);
    expect(game.view()).toMatchObject({ phase: 'turn', deadline: null, lastDraw: null });
    game.connected(a, true);
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { by: a }, deadline: game.now + 15_000 });
  });
});

describe('pausa', () => {
  const pause = (game: Game, paused: boolean, fromHost = true) => game.act('ana', { type: 'pause', paused }, fromHost);

  it('só o anfitrião pausa; ninguém puxa, e ao continuar vale o tempo que faltava', () => {
    const game = new Game();
    const [, b] = game.deal(['gato', 'urso'], ['gato', 'mico', 'sapo'], ['urso', 'sapo']);
    game.wait(5000);
    expect(pause(game, true, false)).toEqual([]);
    pause(game, true);
    expect(game.view()).toMatchObject({ paused: true, deadline: null, phase: 'turn' });
    expect(pause(game, true)).toEqual([]);
    game.wait(600_000);
    expect(game.draw(0)).toEqual([]);
    expect(game.act(b, { type: 'shuffle' })).toEqual([{ type: 'view' }]);
    pause(game, false);
    expect(game.view()).toMatchObject({ paused: false, deadline: game.now + 10_000 });
    expect(game.draw(0)).toEqual([{ type: 'view' }]);
  });

  it('vale em todas as etapas, e o anfitrião pode ir direto à próxima rodada', () => {
    const game = new Game(['ana', 'bia']);
    pause(game, true);
    game.wait(60_000);
    expect(game.view().phase).toBe('deal');
    pause(game, false);
    game.deal(['gato'], ['gato', 'mico']);
    game.draw(0);
    pause(game, true);
    game.wait(60_000);
    expect(game.view().phase).toBe('drawn');
    pause(game, false);
    game.wait(2000);
    pause(game, true);
    game.wait(60_000);
    expect(game.view().phase).toBe('result');
    game.act('ana', { type: 'next', stepId: game.view().stepId }, true);
    expect(game.view()).toMatchObject({ phase: 'deal', round: 2, paused: false, deadline: game.now + 6000 });
  });

  it('quem sai, cai ou volta durante a pausa não a desfaz', () => {
    const game = new Game(['ana', 'bia', 'caio', 'duda']);
    const [a, b, c, d] = game.deal(['gato', 'urso'], ['gato', 'sapo'], ['urso', 'leao'], ['sapo', 'leao', 'mico']);
    pause(game, true);
    game.wait(30_000);
    game.leave(a);
    for (const id of [b, c, d]) game.connected(id, false);
    game.wait(30_000);
    for (const id of [b, c, d]) game.connected(id, true);
    expect(game.view(b)).toMatchObject({ paused: true, deadline: null, phase: 'turn', turn: { by: b } });
    pause(game, false);
    expect(game.view(b).deadline).toBe(game.now + 15_000);
  });
});
