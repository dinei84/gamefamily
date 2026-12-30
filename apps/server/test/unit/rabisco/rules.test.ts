import { drawOpSchema, MAX_POINTS_PER_TURN, type DrawOp, type Team } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import { DrawOrder } from '../../../src/games/rabisco/draw-order';
import { Drawing } from '../../../src/games/rabisco/drawing';
import { compareGuess } from '../../../src/games/rabisco/matching';
import { drawerPoints, guesserPoints } from '../../../src/games/rabisco/scoring';
import { WordDeck } from '../../../src/games/rabisco/word-deck';
import { seededRandom, STROKE, WORDS } from '../../helpers/fixtures';

describe('comparação de palpites', () => {
  it.each([
    ['PAO', 'pão'],
    ['  Pé   de  moleque! ', 'pé de moleque'],
    ['guarda chuva', 'guarda-chuva'],
    ['guardachuva', 'guarda-chuva'],
    ['coracao', 'coração'],
  ])('"%s" acerta "%s"', (guess, word) => expect(compareGuess(guess, word)).toBe('correct'));

  it.each([
    ['gat', 'gato'],
    ['gatos', 'gato'],
    ['rato', 'gato'],
    ['xgato', 'gato'],
    ['violla', 'viola'],
  ])('"%s" é quase "%s"', (guess, word) => expect(compareGuess(guess, word)).toBe('close'));

  it.each([
    ['gato preto', 'gato'],
    ['é o sol', 'sol'],
    ['os gatos', 'gato'],
    ['meugato', 'gato'],
    ['um guarda chuva azul', 'guarda-chuva'],
  ])('"%s" contém "%s" e por isso não pode ser publicado', (guess, word) =>
    expect(compareGuess(guess, word)).toBe('close'));

  it.each([
    ['gtao', 'gato'],
    ['um elefnate', 'elefante'],
    ['taxtaruxa', 'tartaruga'],
    ['leões', 'leão'],
    ['nuvens', 'nuvem'],
    ['faróis', 'farol'],
    ['uvas', 'uva'],
    ['gatinho', 'gato'],
    ['escova dente', 'escova de dentes'],
    ['escova', 'escova de dentes'],
    ['cavalo troia', 'Cavalo de Troia'],
  ])('"%s" entregaria "%s" e por isso não pode ser publicado', (guess, word) =>
    expect(compareGuess(guess, word)).toBe('close'));

  it.each([
    ['sal', 'sol'],
    ['cadeira', 'escova de dentes'],
    ['leite', 'leão'],
    ['tartaruga', 'elefante'],
    ['soldado', 'sol'],
    ['otga', 'gato'],
    ['cachorro', 'gato'],
    ['???', 'gato'],
  ])('"%s" erra "%s"', (guess, word) => expect(compareGuess(guess, word)).toBe('wrong'));
});

describe('pontuação', () => {
  it('vai do valor cheio à metade conforme o tempo', () => {
    expect(guesserPoints(300, 90_000, 90_000)).toBe(300);
    expect(guesserPoints(300, 45_000, 90_000)).toBe(225);
    expect(guesserPoints(300, 0, 90_000)).toBe(150);
  });

  it('dá ao desenhista metade da base, proporcional aos acertos', () => {
    expect(drawerPoints(200, 3, 3)).toBe(100);
    expect(drawerPoints(200, 1, 3)).toBe(33);
    expect(drawerPoints(200, 0, 0)).toBe(0);
  });
});

describe('ordem dos turnos', () => {
  const members = (...list: string[]) => list.map((id) => ({ id, team: id[0]!.toUpperCase() as Team }));
  const drain = (order: DrawOrder, players: { id: string; team: Team }[]) => {
    const ids: string[] = [];
    for (let next = order.next(players); next; next = order.next(players)) ids.push(next.id);
    return ids;
  };

  it('individual: todos desenham uma vez por rodada', () => {
    const order = new DrawOrder('solo');
    const players = members('a1', 'b1', 'a2');
    order.startRound(players);
    expect(drain(order, players)).toEqual(['a1', 'b1', 'a2']);
  });

  it('individual: quem chega no meio só desenha na rodada seguinte e quem sai é pulado', () => {
    const order = new DrawOrder('solo');
    order.startRound(members('a1', 'a2', 'a3'));
    const later = members('a1', 'a3', 'a4');
    expect(drain(order, later)).toEqual(['a1', 'a3']);
    order.startRound(later);
    expect(drain(order, later).sort()).toEqual(['a1', 'a3', 'a4']);
  });

  it('equipes: alternam, e a menor repete desenhistas em rodízio entre rodadas', () => {
    const order = new DrawOrder('teams');
    const players = members('a1', 'a2', 'a3', 'b1', 'b2');
    order.startRound(players);
    expect(drain(order, players)).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'b1']);
    order.startRound(players);
    expect(drain(order, players)).toEqual(['a1', 'b2', 'a2', 'b1', 'a3', 'b2']);
  });

  it('equipes: a vez de quem saiu fica com um colega', () => {
    const order = new DrawOrder('teams');
    order.startRound(members('a1', 'a2', 'b1', 'b2'));
    expect(drain(order, members('a2', 'b1', 'b2'))).toEqual(['a2', 'b1', 'a2', 'b2']);
  });

  it('equipes: quem chegou no meio desenha se for o único da equipe', () => {
    const order = new DrawOrder('teams');
    order.startRound(members('a1', 'b1'));
    expect(drain(order, members('a9', 'b1', 'b9'))).toEqual(['a9', 'b1']);
  });
});

describe('sorteio de palavras', () => {
  it('oferece uma fácil, uma média e uma difícil', () => {
    const offer = new WordDeck(WORDS).offer(seededRandom(1));
    expect(offer.map((word) => word.difficulty)).toEqual(['easy', 'medium', 'hard']);
  });

  it('não repete enquanto houver inéditas e, depois, prefere as que não foram desenhadas', () => {
    const deck = new WordDeck(WORDS);
    const random = seededRandom(7);
    const offers = Array.from({ length: 6 }, () => deck.offer(random)[0]!);
    expect(new Set(offers.map(({ id }) => id)).size).toBe(6);
    offers.slice(0, 5).forEach((word) => deck.markDrawn(word));
    expect(deck.offer(random)[0]).toEqual(offers[5]);
    deck.markDrawn(offers[5]!);
    expect(deck.offer(random)).toHaveLength(3);
  });

  it('recusa um banco sem alguma dificuldade', () => {
    expect(() => new WordDeck(WORDS.filter((word) => word.difficulty !== 'hard'))).toThrow('hard');
  });
});

describe('histórico do desenho', () => {
  const begin = (x: number): DrawOp => ['b', 0, 0, x, x];
  const points = (...coords: number[]): DrawOp => ['p', coords];

  it('reproduz os traços juntando os pontos de cada um', () => {
    const drawing = new Drawing();
    drawing.apply([...STROKE, points(40, 40), begin(5)]);
    expect(drawing.toOps()).toEqual([['b', 0, 1, 10, 10], points(20, 20, 30, 30, 40, 40), begin(5)]);
  });

  it('ignora pontos sem traço aberto, inclusive depois de desfazer ou limpar', () => {
    const drawing = new Drawing();
    expect(drawing.apply([points(1, 1)])).toEqual([]);
    expect(drawing.apply([begin(1), begin(2), ['u'], points(3, 3)])).toEqual([begin(1), begin(2), ['u']]);
    expect(drawing.toOps()).toEqual([begin(1)]);
    expect(drawing.apply([['c'], points(4, 4)])).toEqual([['c']]);
  });

  it('desfazer remove o traço inteiro, um por vez, e não restaura o que foi limpo', () => {
    const drawing = new Drawing();
    drawing.apply([begin(1), points(2, 2), begin(3), points(4, 4), ['u']]);
    expect(drawing.toOps()).toEqual([begin(1), points(2, 2)]);
    expect(drawing.apply([['c'], ['u']])).toEqual([['c']]);
    expect(drawing.toOps()).toEqual([]);
  });

  it('no teto, descarta o excedente sem emendar no traço anterior', () => {
    const drawing = new Drawing();
    const big = points(...Array.from({ length: 512 }, () => 7));
    drawing.apply([begin(1), ...Array.from({ length: 156 }, () => big)]);
    const rest = MAX_POINTS_PER_TURN - 1 - 156 * 256;
    drawing.apply([points(...Array.from({ length: rest * 2 }, () => 8))]);
    const full = drawing.toOps();
    expect(drawing.apply([begin(2), points(9, 9)])).toEqual([]);
    expect(drawing.toOps()).toEqual(full);
    expect(drawing.apply([['u'], begin(2)])).toHaveLength(2);
  });

  it('gera sincronização válida segundo o contrato, mesmo com traço longo', () => {
    const drawing = new Drawing();
    drawing.apply([begin(1), ...Array.from({ length: 700 }, (_, i) => points(i, i))]);
    const ops = drawing.toOps();
    for (const op of ops) expect(drawOpSchema.safeParse(op).success).toBe(true);
    expect(ops.flatMap((op) => (op[0] === 'p' ? op[1] : []))).toHaveLength(1400);
  });
});
