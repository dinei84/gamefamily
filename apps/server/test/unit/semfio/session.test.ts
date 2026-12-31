import { MAX_PHRASE_LENGTH, semfioSettingsSchema, type DrawOp, type SemfioAction, type SemfioSettings, type SemfioStream } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import type { GameEffect, GameEvent } from '../../../src/core/game';
import { PHRASES } from '../../../src/games/semfio/phrases';
import { SemfioSession } from '../../../src/games/semfio/session';
import { seededRandom, STROKE } from '../../helpers/fixtures';
import { player } from '../../helpers/rabisco-game';

const VIEW = [{ type: 'view' }];
type Loose = SemfioAction extends infer A ? (A extends { stepId: number } ? Omit<A, 'stepId'> : never) : never;
/** Um desenho diferente por autor e página. */
const strokeOf = (id: string, page: number): DrawOp[] => [['b', 0, 1, id.charCodeAt(0), page]];

class Game {
  now = 0;
  readonly session: SemfioSession;
  readonly random = seededRandom(3);
  constructor(readonly ids = ['ana', 'bia', 'caio', 'duda'], settings: Partial<SemfioSettings> = {}) {
    this.session = new SemfioSession({
      players: ids.map((id) => player(id)),
      settings: semfioSettingsSchema.parse(settings),
      phrases: ['sorteada 1', 'sorteada 2', 'sorteada 3', 'sorteada 4', 'sorteada 5', 'sorteada 6'],
      ctx: { now: 0, random: this.random },
    });
  }
  send(event: GameEvent<SemfioAction>): GameEffect[] {
    return this.session.handle(event, { now: this.now, random: this.random });
  }
  act(playerId: string, action: Loose, { fromHost = false, stepId = this.view().stepId } = {}) {
    return this.send({ type: 'action', playerId, action: { ...action, stepId } as SemfioAction, latencyMs: 0, fromHost });
  }
  next() {
    return this.act('ana', { type: 'next' }, { fromHost: true });
  }
  view(id = 'ana') {
    return this.session.viewFor(id, this.now);
  }
  timeout() {
    this.now = this.session.nextDeadline()!;
    return this.send({ type: 'timeout' });
  }
  /** Faz a página desta etapa e toca em Pronto. */
  make(id: string) {
    const { phase, page } = this.view();
    if (phase === 'drawing') this.act(id, { type: 'draw', ops: strokeOf(id, page) });
    else this.act(id, { type: 'write', text: `${id} ${page}` });
    return this.act(id, { type: 'ready', ready: true });
  }
  makeAll(ids = this.ids) {
    let effects: GameEffect[] = [];
    for (const id of ids) effects = this.make(id);
    return effects;
  }
  toShowing() {
    while (this.view().phase !== 'showing') this.makeAll();
  }
  toVoting() {
    this.toShowing();
    while (this.view().phase === 'showing') this.next();
  }
  leave(playerId: string) {
    return this.send({ type: 'leave', playerId });
  }
  connected(playerId: string, connected: boolean) {
    return this.send({ type: 'connection', playerId, connected });
  }
}

const streamsTo = (effects: GameEffect[], playerId: string) =>
  effects.flatMap((effect) => (effect.type === 'streamTo' && effect.playerId === playerId ? [effect.payload as SemfioStream] : []));

describe('criação', () => {
  it('alterna frase, desenho e descrição, e cada um passa uma vez por cada caderno', () => {
    const game = new Game();
    const phases: string[] = [];
    while (game.view().phase !== 'showing') {
      phases.push(game.view().phase);
      game.makeAll();
    }
    expect(phases).toEqual(['phrase', 'drawing', 'describing', 'drawing']);
    for (let book = 0; book < 4; book++) {
      while (game.view().phase === 'showing') game.next();
      const { pages, owner } = game.view().book!;
      expect(new Set(pages.map(({ author }) => author.id)).size).toBe(4);
      expect(pages.map(({ kind }) => kind)).toEqual(['text', 'drawing', 'text', 'drawing']);
      expect(pages[0]!.author.name).toBe(owner);
      game.next();
      game.next();
    }
  });

  it('cada um recebe a página anterior do caderno certo, e só ela', () => {
    const game = new Game();
    game.makeAll();
    const received = game.ids.map((id) => (game.view(id).task!.given as { text: string }).text);
    expect([...received].sort()).toEqual(['ana 0', 'bia 0', 'caio 0', 'duda 0']);
    game.ids.forEach((id, i) => expect(received[i]).not.toBe(`${id} 0`));

    const effects = game.makeAll();
    expect(game.view().phase).toBe('describing');
    for (const id of game.ids) {
      const given = game.view(id).task!.given as { drawing: string; author: string };
      const streams = streamsTo(effects, id);
      expect(streams).toEqual([{ type: 'page', key: given.drawing, ops: strokeOf(given.author.toLowerCase(), 1) }]);
      expect(game.session.syncFor(id)).toEqual(streams);
      expect(JSON.stringify(game.view(id))).not.toMatch(/(ana|bia|caio|duda) 0/);
      expect(game.view(id).book).toBeNull();
    }
    expect(effects.at(-1)).toEqual({ type: 'view' });
  });

  it('com muita gente o caderno para em 8 páginas', () => {
    const game = new Game(Array.from({ length: 10 }, (_, i) => `${String.fromCharCode(97 + i)}x`));
    expect(game.view('ax').totalPages).toBe(8);
  });

  it('Pronto exige alguma coisa feita, pode ser desfeito e trava a página', () => {
    const game = new Game();
    expect(game.act('ana', { type: 'ready', ready: true })).toEqual([]);
    game.act('ana', { type: 'write', text: '   ' });
    expect(game.act('ana', { type: 'ready', ready: true })).toEqual([]);
    game.act('ana', { type: 'write', text: 'oi' });
    expect(game.act('ana', { type: 'ready', ready: true })).toEqual(VIEW);
    expect(game.view('bia').waitingFor).toEqual(['BIA', 'CAIO', 'DUDA']);
    game.act('ana', { type: 'write', text: 'outra' });
    expect(game.view('ana').task).toMatchObject({ text: 'oi', ready: true });
    game.act('ana', { type: 'ready', ready: false });
    game.act('ana', { type: 'write', text: 'outra' });
    expect(game.view('ana').task).toMatchObject({ text: 'outra', ready: false });
    game.makeAll();
    expect(game.act('ana', { type: 'ready', ready: true })).toEqual([]);
  });

  it('no fim do tempo vale o que estiver feito; frase que falta é sorteada e desenho que falta vira convite', () => {
    const game = new Game();
    game.act('ana', { type: 'write', text: ' meio caminho ' });
    game.timeout();
    expect(game.now).toBe(60_000);
    const texts = game.ids.map((id) => (game.view(id).task!.given as { text: string }).text);
    expect(texts).toContain('meio caminho');
    expect(texts.filter((text) => text.startsWith('sorteada'))).toHaveLength(3);
    game.act('bia', { type: 'draw', ops: STROKE });
    const effects = game.timeout();
    expect(game.now).toBe(150_000);
    const given = game.ids.map((id) => game.view(id).task!.given as { drawing: string | null; author: string });
    expect(given.filter(({ drawing }) => drawing !== null)).toEqual([expect.objectContaining({ author: 'BIA' })]);
    expect(effects.filter(({ type }) => type === 'streamTo')).toHaveLength(1);
  });

  it('sortear: só ao abrir o caderno; mexer na frase a torna de quem mexeu', () => {
    const game = new Game();
    const [effect] = game.act('ana', { type: 'suggest' });
    const { text } = (effect as { payload: { text: string } }).payload;
    expect(effect).toMatchObject({ type: 'streamTo', playerId: 'ana', payload: { type: 'suggestion', stepId: 1 } });
    expect(game.view('ana').task!.text).toBe(text);
    game.act('bia', { type: 'suggest' });
    game.act('bia', { type: 'write', text: `${game.view('bia').task!.text} de chapéu` });
    game.timeout();
    expect(game.act('ana', { type: 'suggest' })).toEqual([]);
    game.toShowing();
    const first: Record<string, boolean> = {};
    for (let book = 0; book < 4; book++) {
      const page = game.view().book!.pages[0]!;
      first[page.author.id] = page.fromGame;
      while (game.view().phase !== 'showing' || game.view().book!.index === book) if (game.next().length === 0) break;
    }
    expect(first).toEqual({ ana: true, bia: false, caio: true, duda: true });
  });

  it('reconexão devolve o próprio desenho; ações atrasadas não caem na etapa seguinte', () => {
    const game = new Game();
    const { stepId } = game.view();
    game.makeAll();
    expect(game.act('ana', { type: 'write', text: 'tarde' }, { stepId })).toEqual([]);
    game.act('ana', { type: 'draw', ops: STROKE });
    expect(game.session.syncFor('ana')).toEqual([{ type: 'sync', turnId: game.view().stepId, ops: STROKE }]);
    expect(game.session.syncFor('bia')).toEqual([{ type: 'sync', turnId: game.view().stepId, ops: [] }]);
  });
});

describe('presença', () => {
  it('não espera quem está sem conexão, mas com todos fora do ar espera alguém voltar', () => {
    const game = new Game();
    game.makeAll(['ana', 'bia', 'caio']);
    expect(game.view().phase).toBe('phrase');
    game.connected('duda', false);
    expect(game.view().phase).toBe('drawing');
    for (const id of ['ana', 'bia', 'caio']) game.connected(id, false);
    expect(game.view().phase).toBe('drawing');
  });

  it('quem sai deixa as páginas feitas, e as que faltam ficam em branco ou são sorteadas', () => {
    const game = new Game();
    game.makeAll();
    game.leave('duda');
    game.makeAll(['ana', 'bia', 'caio']);
    expect(game.view().phase).toBe('describing');
    const given = ['ana', 'bia', 'caio'].map((id) => game.view(id).task!.given as { drawing: string | null; author: string });
    expect(given).toContainEqual({ drawing: null, author: 'DUDA' });
  });

  it('com menos de três na criação, termina; na apresentação, dois ainda veem tudo', () => {
    const early = new Game(['ana', 'bia', 'caio']);
    early.leave('caio');
    expect(early.view().phase).toBe('finished');
    const late = new Game(['ana', 'bia', 'caio'], { rounds: 2 });
    late.toShowing();
    late.leave('caio');
    expect(late.view().phase).toBe('showing');
    for (let i = 0; i < 40 && late.view().phase !== 'finished'; i++) late.next();
    expect(late.view()).toMatchObject({ phase: 'finished', round: 1 });
  });

  it('quem chega no meio espera, vê a apresentação, vota e joga na próxima rodada', () => {
    const game = new Game(undefined, { rounds: 2 });
    game.send({ type: 'join', player: player('edu') });
    expect(game.view('edu')).toMatchObject({ task: null, book: null });
    expect(game.view().waitingFor).not.toContain('EDU');
    expect(game.act('edu', { type: 'write', text: 'x' })).toEqual([]);
    game.toVoting();
    expect(game.view('edu').book!.canVote).toBe(true);
    expect(game.act('edu', { type: 'vote', page: 1 })).toEqual(VIEW);
    for (let i = 0; i < 40 && game.view().round === 1; i++) game.next();
    expect(game.view('edu')).toMatchObject({ round: 2, phase: 'phrase', totalPages: 5, task: { ready: false } });
  });
});

describe('apresentação e votos', () => {
  it('mostra uma página por vez, sem relógio, e só o anfitrião passa', () => {
    const game = new Game();
    game.toShowing();
    expect(game.view()).toMatchObject({ deadline: null, page: 0, book: { index: 0, count: 4 } });
    expect(game.view().book!.pages).toHaveLength(1);
    expect(game.act('bia', { type: 'next' })).toEqual([]);
    const { stepId } = game.view();
    const effects = game.next();
    const { pages } = game.view().book!;
    expect(effects).toEqual([{ type: 'stream', payload: { type: 'page', key: pages[1]!.drawing, ops: strokeOf(pages[1]!.author.id, 1) } }, { type: 'view' }]);
    // Toque duplo não pula página.
    expect(game.act('ana', { type: 'next' }, { fromHost: true, stepId })).toEqual([]);
    expect(game.session.syncFor('bia')).toHaveLength(1);
  });

  it('um voto por caderno, nunca nas próprias; cada voto vale 10 e o total só aparece no fim', () => {
    const game = new Game();
    game.toVoting();
    const { pages } = game.view().book!;
    const [first, second] = pages.map(({ author }) => author.id) as [string, string];
    expect(game.act(first, { type: 'vote', page: 0 })).toEqual([]);
    game.act(first, { type: 'vote', page: 2 });
    game.act(first, { type: 'vote', page: 1 });
    for (const id of game.ids.filter((id) => id !== first && id !== second)) game.act(id, { type: 'vote', page: 1 });
    expect(game.view(first).book).toMatchObject({ myVote: 1, pages: pages.map(() => expect.objectContaining({ votes: null })) });
    game.act(second, { type: 'vote', page: 0 });
    expect(game.view()).toMatchObject({ phase: 'tally' });
    expect(game.view().book!.pages.map(({ votes }) => votes)).toEqual([1, 3, 0, 0]);
    const scoreOf = (id: string) => game.view().scores.find(({ playerId }) => playerId === id);
    expect(scoreOf(second)).toMatchObject({ score: 30, turnPoints: 30 });
    expect(scoreOf(first)).toMatchObject({ score: 10 });
  });

  it('o anfitrião encerra a votação; caderno sem nada votável vai direto ao resultado', () => {
    const game = new Game();
    game.toVoting();
    expect(game.next()).toEqual(VIEW);
    expect(game.view().phase).toBe('tally');
    const empty = new Game(['ana', 'bia', 'caio']);
    while (empty.view().phase !== 'showing') empty.timeout();
    while (empty.view().phase === 'showing') empty.next();
    expect(empty.view().phase).toBe('tally');
  });

  it('partida inteira chega ao pódio', () => {
    const game = new Game(undefined, { rounds: 2 });
    for (let round = 1; round <= 2; round++) {
      expect(game.view().round).toBe(round);
      for (let book = 0; book < 4; book++) {
        game.toVoting();
        for (const id of game.ids) game.act(id, { type: 'vote', page: game.view().book!.pages.findIndex(({ author }) => author.id !== id) });
        expect(game.view().phase).toBe('tally');
        game.next();
      }
    }
    expect(game.view()).toMatchObject({ phase: 'finished', deadline: null });
    expect(game.session.nextDeadline()).toBeNull();
    expect(game.session.result()!.ranking.reduce((sum, { score }) => sum + score, 0)).toBe(2 * 4 * 4 * 10);
  });
});

it('frases do jogo: bastantes, sem repetir e dentro do limite', () => {
  expect(PHRASES.length).toBeGreaterThanOrEqual(100);
  expect(new Set(PHRASES).size).toBe(PHRASES.length);
  for (const phrase of PHRASES) {
    expect(phrase).toBe(phrase.trim());
    expect(phrase.length).toBeLessThanOrEqual(MAX_PHRASE_LENGTH);
  }
});
