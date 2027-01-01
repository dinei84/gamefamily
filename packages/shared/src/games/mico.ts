import { z } from 'zod';

/** Contrato do jogo do MICO: cada um puxa uma carta fechada do próximo, e quem fica com a carta sem par paga o mico. */
export const MICO_ID = 'mico';

/** A carta sem par. */
export const MICO_CARD = 'mico';

/** Cada animal, e o próprio Mico, é uma imagem de mesmo nome em `apps/web/src/games/mico/cards`. */
export const MICO_ANIMALS = [
  'cachorro',
  'coelho',
  'coruja',
  'tigre',
  'elefante',
  'girafa',
  'ourico',
  'guaxinim',
  'ovelha',
  'raposa',
  'urso',
  'sapo',
  'panda',
  'gato',
  'coala',
  'porco',
  'pato',
  'leao',
  'pinguim',
] as const;
export type MicoAnimal = (typeof MICO_ANIMALS)[number];
export type MicoFigure = MicoAnimal | typeof MICO_CARD;

export const MAX_MICO_PLAYERS = 10;

/** Poucos jogadores com o baralho inteiro teriam a mão grande demais para o celular. */
export const micoPairsFor = (players: number): number => ({ 2: 8, 3: 10, 4: 12, 5: 15 })[players] ?? MICO_ANIMALS.length;

export const micoSettingsSchema = z.object({
  rounds: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
  /** Intervalo entre uma rodada e outra, com o resultado na tela. */
  breakSeconds: z.union([z.literal(5), z.literal(10), z.literal(20), z.literal(30)]).default(10),
});
export type MicoSettings = z.output<typeof micoSettingsSchema>;

const stepId = z.number().int();

/** `stepId` evita que um toque atrasado caia na etapa seguinte. */
export const micoActionSchema = z.discriminatedUnion('type', [
  /** Puxa a carta que está nesta posição da mão do próximo. Pares não ficam na mão: ela nunca tem duas cartas iguais. */
  z.object({ type: z.literal('draw'), stepId, card: z.number().int().min(0).max(MICO_ANIMALS.length) }),
  /** Embaralha a própria mão, a qualquer momento. */
  z.object({ type: z.literal('shuffle') }),
  /** Só o anfitrião: para e retoma o relógio, em qualquer etapa. */
  z.object({ type: z.literal('pause'), paused: z.boolean() }),
  /** Só o anfitrião: encerra o resultado da rodada. */
  z.object({ type: z.literal('next'), stepId }),
]);
export type MicoAction = z.output<typeof micoActionSchema>;

/** Para ver os pares que saíram na distribuição. */
export const MICO_DEAL_SECONDS = 6;
export const MICO_TURN_SECONDS = 15;
/** Espera pela volta de quem está sem conexão, antes de o jogo puxar por ele. */
export const MICO_AWAY_SECONDS = 4;
/** Quanto a carta puxada fica em destaque. */
export const MICO_DRAWN_SECONDS = 2;

/** Pelo lugar em que se salvou; do terceiro em diante vale o último valor. Quem paga o mico não ganha nada. */
export const MICO_POINTS = [3, 2, 1] as const;

export interface MicoScore {
  playerId: string;
  name: string;
  connected: boolean;
  score: number;
  /** Pontos da rodada atual. */
  turnPoints: number;
}

export interface MicoPlayerRef {
  id: string;
  name: string;
}

export interface MicoPerson extends MicoPlayerRef {
  connected: boolean;
  /** Cartas na mão. */
  cards: number;
  /** Pares já baixados na rodada. */
  pairs: MicoAnimal[];
  /** Lugar em que se salvou na rodada; null = ainda tem cartas, ou chegou no meio e espera a próxima. */
  place: number | null;
}

export interface MicoDraw {
  by: MicoPlayerRef;
  from: MicoPlayerRef;
  /** Só para os dois envolvidos, a não ser que tenha formado par. */
  figure: MicoFigure | null;
  paired: boolean;
  /** O jogo puxou: o tempo acabou ou a pessoa está sem conexão. */
  auto: boolean;
}

export interface MicoView {
  gameId: typeof MICO_ID;
  /** deal = pares da distribuição à vista; drawn = carta puxada em destaque. */
  phase: 'deal' | 'turn' | 'drawn' | 'result' | 'finished';
  settings: MicoSettings;
  round: number;
  totalRounds: number;
  stepId: number;
  /** null no fim, na pausa e com todos sem conexão. */
  deadline: number | null;
  paused: boolean;
  serverNow: number;
  /** Quem puxa e de quem, em turn. */
  turn: { by: string; from: string } | null;
  /** A mão de quem recebe esta visão. Das outras só vai a quantidade. */
  hand: MicoFigure[];
  /** Na ordem de jogar. */
  people: MicoPerson[];
  /** Última carta puxada; fica até a próxima. */
  lastDraw: MicoDraw | null;
  /** Quem acabou de sair com cartas na mão, repartidas entre os outros. */
  leaver: string | null;
  /** Quem pagou o mico, em result. */
  loser: MicoPlayerRef | null;
  scores: MicoScore[];
}
