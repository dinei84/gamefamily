import { memoriaFiguresOf, memoriaSettingsSchema, type MemoriaAction, type MemoriaSettings } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/core/game';
import { MemoriaSession } from '../../../src/games/memoria/session';
import { seededRandom } from '../../helpers/fixtures';
import { player } from '../../helpers/rabisco-game';

/** Conhece a mesa inteira por dentro, para jogar certo ou errado de propósito. */
class Game {
  now = 0;
  readonly random = seededRandom(7);
  readonly session: MemoriaSession;
  constructor(ids = ['ana', 'bia', 'caio'], settings: Partial<MemoriaSettings> = {}) {
    this.session = new MemoriaSession({ players: ids.map((id) => player(id)), settings: memoriaSettingsSchema.parse({ pairs: 6, ...settings }), ctx: { now: 0, random: this.random } });
  }
  get figures() {
    return (this.session as unknown as { cards: { figure: string }[] }).cards.map(({ figure }) => figure);
  }
  send(event: GameEvent<MemoriaAction>) {
    return this.session.handle(event, { now: this.now, random: this.random });
  }
  flip(card: number, playerId = this.turn, stepId = this.view().stepId) {
    return this.send({ type: 'action', playerId, action: { type: 'flip', stepId, card }, latencyMs: 0, fromHost: false });
  }
  view(id = 'ana') {
    return this.session.viewFor(id, this.now);
  }
  get turn() {
    return this.view().turn.id;
  }
  closed() {
    return this.view().cards.flatMap(({ owner }, index) => (owner ? [] : [index]));
  }
  hit() {
    const [first] = this.closed();
    const second = this.figures.lastIndexOf(this.figures[first!]!);
    this.flip(first!);
    this.flip(second);
    return [first!, second];
  }
  miss() {
    const [first, ...rest] = this.closed();
    const second = rest.find((index) => this.figures[index] !== this.figures[first!])!;
    this.flip(first!);
    this.flip(second);
    return [first!, second];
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
  get order() {
    return this.view().scores.map(({ playerId }) => playerId);
  }
}

describe('mesa', () => {
  it.each([6, 10, 15, 20] as const)('com %i pares, cada figura aparece duas vezes', (pairs) => {
    const { figures } = new Game(['ana', 'bia'], { pairs });
    expect(figures).toHaveLength(pairs * 2);
    expect(new Set(figures).size).toBe(pairs);
    for (const figure of figures) expect(figures.filter((other) => other === figure)).toHaveLength(2);
  });

  it.each(['Games', 'Diversos', 'Comidas', 'Sortido'] as const)('com %s, só saem figuras da categoria', (theme) => {
    const { figures } = new Game(['ana', 'bia'], { pairs: 20, theme });
    expect(memoriaFiguresOf(theme)).toEqual(expect.arrayContaining(figures));
  });

  it('carta fechada não revela a figura a ninguém, nem depois de um erro', () => {
    const game = new Game();
    expect(game.view().cards.every(({ figure }) => figure === null)).toBe(true);
    const [first, second] = game.miss();
    for (const id of ['ana', 'bia', 'caio']) {
      const shown = game.view(id).cards.flatMap(({ figure }, index) => (figure ? [index] : []));
      expect(shown.sort()).toEqual([first, second].sort());
    }
    game.wait(2000);
    expect(game.view().cards.every(({ figure }) => figure === null)).toBe(true);
  });
});

describe('vez', () => {
  it('par: ganha 1 ponto, a marca fica na carta e joga de novo com o tempo cheio', () => {
    const game = new Game();
    const mine = game.turn;
    game.wait(15_000);
    const pair = game.hit();
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { id: mine }, flipped: [], found: game.figures[pair[0]!], deadline: 35_000 });
    for (const index of pair) expect(game.view().cards[index]).toEqual({ figure: game.figures[index], owner: { id: mine, name: expect.any(String) } });
    expect(game.points()[mine]).toBe(1);
  });

  it('erro: 2 segundos à vista, sem ninguém virar nada, e a vez passa na ordem', () => {
    const game = new Game();
    const order = game.order;
    expect(game.turn).toBe(order[0]);
    game.miss();
    expect(game.view()).toMatchObject({ phase: 'reveal', turn: { id: order[0] } });
    for (const id of order) expect(game.flip(game.closed().at(-1)!, id)).toEqual([]);
    game.wait(1999);
    expect(game.view().phase).toBe('reveal');
    game.wait(1);
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { id: order[1] }, flipped: [] });
    for (const id of [order[2], order[0]]) {
      game.miss();
      game.wait(2000);
      expect(game.turn).toBe(id);
    }
  });

  it('tempo esgotado fecha a carta virada e passa a vez', () => {
    const game = new Game(undefined, { turnSeconds: 10 });
    const [first, second] = game.order;
    expect(game.turn).toBe(first);
    game.flip(0);
    game.wait(9_999);
    expect(game.view().flipped).toEqual([0]);
    game.wait(1);
    expect(game.view()).toMatchObject({ turn: { id: second }, flipped: [], cards: expect.arrayContaining([{ figure: null, owner: null }]) });
    expect(game.view().cards[0]!.figure).toBeNull();
  });

  it('ignora quem não está na vez, a mesma carta, par já achado, posição fora da mesa e toque atrasado', () => {
    const game = new Game();
    const { stepId } = game.view();
    expect(game.flip(0, game.order[1])).toEqual([]);
    expect(game.flip(12)).toEqual([]);
    expect(game.flip(0)).toEqual([{ type: 'view' }]);
    expect(game.flip(0)).toEqual([]);
    game.wait(20_000);
    const pair = game.hit();
    expect(game.flip(pair[0]!)).toEqual([]);
    expect(game.flip(game.closed()[0]!, game.turn, stepId)).toEqual([]);
  });
});

describe('fim', () => {
  it('o último par fica à vista antes do pódio, e o ranking conta os pares', () => {
    const game = new Game(['ana', 'bia']);
    const [first, second] = game.order;
    game.hit();
    game.miss();
    game.wait(2000);
    for (let i = 0; i < 5; i++) game.hit();
    expect(game.view().phase).toBe('reveal');
    expect(game.session.result()).toBeNull();
    game.wait(2000);
    expect(game.view().phase).toBe('finished');
    expect(game.session.result()).toMatchObject({ teamScores: null, ranking: [{ playerId: second, score: 5 }, { playerId: first, score: 1 }] });
    expect(game.session.nextDeadline()).toBeNull();
  });
});

describe('presença', () => {
  it('quem sai na sua vez passa a vez, e os pares dele continuam valendo', () => {
    const game = new Game();
    const [first, second] = game.order;
    game.hit();
    game.flip(game.closed()[0]!);
    game.leave(first!);
    expect(game.view()).toMatchObject({ phase: 'turn', turn: { id: second }, flipped: [] });
    expect(game.points()[first!]).toBe(1);
    while (game.view().phase === 'turn') game.hit();
    game.wait(2000);
    expect(game.session.result()!.ranking.map(({ playerId }) => playerId)).toContain(first);
  });

  it('quem sai enquanto as cartas estão à vista não faz ninguém perder a vez', () => {
    const game = new Game();
    const [first, second] = game.order;
    game.miss();
    game.leave(first!);
    expect(game.view().phase).toBe('reveal');
    game.wait(2000);
    expect(game.turn).toBe(second);
    expect(game.order).not.toContain(first);
  });

  it('quem saiu e voltou com o mesmo nome retoma os pares; gente nova entra no fim da ordem', () => {
    const game = new Game();
    const [first] = game.order;
    game.hit();
    const { name } = game.view().turn;
    game.leave(first!);
    game.send({ type: 'join', player: { ...player('novo'), name: name.toUpperCase() } });
    game.send({ type: 'join', player: player('duda') });
    expect(game.points()).toMatchObject({ novo: 1, duda: 0 });
    expect(game.order).toHaveLength(4);
    expect(game.order[0]).toBe('novo');
    expect(game.order.at(-1)).toBe('duda');
    expect(game.view().cards.filter(({ owner }) => owner?.id === 'novo')).toHaveLength(2);
  });

  it('sobrou uma pessoa: termina só com ela no pódio', () => {
    const game = new Game(['ana', 'bia']);
    const [first, second] = game.order;
    game.hit();
    game.leave(first!);
    expect(game.session.result()!.ranking).toEqual([{ playerId: second, name: expect.any(String), team: null, score: 0 }]);
  });

  it('conexão: a vez de quem caiu espera o tempo; depois ele é pulado até voltar', () => {
    const game = new Game();
    const [first, second, third] = game.order;
    game.connected(first!, false);
    expect(game.view().turn).toMatchObject({ id: first, connected: false });
    game.wait(20_000);
    expect(game.turn).toBe(second);
    game.wait(40_000);
    expect(game.turn).toBe(second);
    game.connected(first!, true);
    game.wait(20_000);
    expect(game.turn).toBe(third);
    game.wait(20_000);
    expect(game.turn).toBe(first);
  });

  it('todos fora do ar: a mesa espera o primeiro que voltar', () => {
    const game = new Game();
    const [, second, third] = game.order;
    for (const id of game.order) game.connected(id, false);
    game.wait(20_000);
    expect(game.session.nextDeadline()).toBeNull();
    game.wait(100_000);
    game.connected(third!, true);
    expect(game.view()).toMatchObject({ turn: { id: third }, deadline: game.now + 20_000 });
    game.connected(second!, true);
    expect(game.turn).toBe(third);
  });
});
