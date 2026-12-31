import { z } from 'zod';

/** Contrato do jogo da MEMÓRIA: uma mesa só, a mesma em todos os aparelhos, e cada um vira duas cartas na sua vez. */
export const MEMORIA_ID = 'memoria';

/** Cada figura é uma imagem de mesmo nome em `apps/web/src/games/memoria/cards`. */
export const MEMORIA_FIGURES = [
  'fliperama',
  'cogumelo',
  'controle',
  'estrela',
  'coracao',
  'bau',
  'chave',
  'pocao',
  'cartucho',
  'espada',
  'fantasma',
  'portatil',
  'trofeu',
  'escudo',
  'moeda',
  'caveira',
  'pistola',
  'bomba',
  'fone',
  'oculos',
] as const;
export type MemoriaFigure = (typeof MEMORIA_FIGURES)[number];

export const memoriaSettingsSchema = z.object({
  pairs: z.union([z.literal(6), z.literal(10), z.literal(15), z.literal(20)]).default(10),
  /** Para virar as duas cartas; recomeça a cada par achado. */
  turnSeconds: z.union([z.literal(10), z.literal(20), z.literal(30)]).default(20),
});
export type MemoriaSettings = z.output<typeof memoriaSettingsSchema>;

/** `stepId` evita que um toque atrasado vire carta na vez seguinte. */
export const memoriaActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('flip'), stepId: z.number().int(), card: z.number().int().min(0).max(MEMORIA_FIGURES.length * 2 - 1) }),
]);
export type MemoriaAction = z.output<typeof memoriaActionSchema>;

/** Quanto as cartas erradas, ou o último par, ficam à vista. */
export const PEEK_SECONDS = 2;

export interface MemoriaScore {
  playerId: string;
  name: string;
  connected: boolean;
  /** Pares achados. */
  score: number;
  turnPoints: number;
}

export interface MemoriaCard {
  /** null = virada para baixo: a figura não sai do servidor. */
  figure: MemoriaFigure | null;
  /** Quem achou o par. */
  owner: { id: string; name: string } | null;
}

export interface MemoriaView {
  gameId: typeof MEMORIA_ID;
  /** reveal = cartas à vista por um instante, sem ninguém jogar. */
  phase: 'turn' | 'reveal' | 'finished';
  settings: MemoriaSettings;
  /** Muda a cada vez, a cada par e a cada erro. */
  stepId: number;
  deadline: number | null;
  serverNow: number;
  turn: { id: string; name: string; connected: boolean };
  /** A posição na lista é a posição na mesa. */
  cards: MemoriaCard[];
  /** Posições viradas nesta tentativa. */
  flipped: number[];
  /** Par que acabou de sair, até a próxima tentativa terminar. */
  found: MemoriaFigure | null;
  /** Na ordem de jogar. */
  scores: MemoriaScore[];
}
