import { z } from 'zod';

/** Contrato do jogo STOP (adedonha): uma letra, várias categorias, todos ao mesmo tempo. */
export const STOP_ID = 'stop';

export const STOP_CATEGORIES = {
  name: 'Nome',
  animal: 'Animal',
  food: 'Comida',
  object: 'Objeto',
  place: 'Lugar (CEP)',
  job: 'Profissão',
  fruit: 'Fruta',
  color: 'Cor',
  brand: 'Marca',
  movie: 'Filme ou série',
  artist: 'Cantor ou banda',
  body: 'Parte do corpo',
  sport: 'Esporte',
  motherInLaw: 'Minha sogra é',
} as const;
export type StopCategory = keyof typeof STOP_CATEGORIES;
export const STOP_CATEGORY_IDS = Object.keys(STOP_CATEGORIES) as [StopCategory, ...StopCategory[]];
export const MIN_CATEGORIES = 4;
export const MAX_CATEGORIES = 8;

/** Sem K, W, X, Y e Z: quase não há o que responder. */
export const STOP_LETTERS = 'ABCDEFGHIJLMNOPQRSTUV';

export const stopSettingsSchema = z.object({
  rounds: z.union([z.literal(3), z.literal(5), z.literal(8)]).default(5),
  writeSeconds: z.union([z.literal(60), z.literal(90), z.literal(120)]).default(90),
  categories: z
    .array(z.enum(STOP_CATEGORY_IDS))
    .min(MIN_CATEGORIES)
    .max(MAX_CATEGORIES)
    .refine((ids) => new Set(ids).size === ids.length)
    .default(['name', 'animal', 'food', 'object', 'place', 'job']),
});
export type StopSettings = z.output<typeof stopSettingsSchema>;

export const MAX_ANSWER_LENGTH = 30;
const categoryIndex = z.number().int().min(0).max(MAX_CATEGORIES - 1);

/** `round`, `category` e `stepId` evitam que uma ação atrasada caia na etapa seguinte. */
export const stopActionSchema = z.discriminatedUnion('type', [
  /** Enviada a cada tecla: quando o tempo acaba, o servidor já tem tudo. */
  z.object({ type: z.literal('fill'), round: z.number().int(), category: categoryIndex, text: z.string().max(MAX_ANSWER_LENGTH) }),
  z.object({ type: z.literal('stop'), round: z.number().int() }),
  /** accept=false numa resposta ainda não contestada abre a votação. */
  z.object({ type: z.literal('vote'), round: z.number().int(), category: categoryIndex, playerId: z.string().max(100), accept: z.boolean() }),
  /** Só o anfitrião: encerra a votação de uma palavra com os votos que já tem, se alguém não vota. */
  z.object({ type: z.literal('closeVote'), round: z.number().int(), category: categoryIndex, playerId: z.string().max(100) }),
  /** Só o anfitrião, na conferência: o relógio some e a discussão dura o que precisar, até o `next`. */
  z.object({ type: z.literal('pause'), stepId: z.number().int() }),
  /** Só o anfitrião: não espera o tempo da conferência ou do placar. */
  z.object({ type: z.literal('next'), stepId: z.number().int() }),
]);
export type StopAction = z.output<typeof stopActionSchema>;

export const LETTER_SECONDS = 4;
/** Depois do STOP, para terminar a palavra. */
export const STOPPING_SECONDS = 5;
export const REVIEW_SECONDS = 20;
/** O relógio para durante a votação; depois da última sobra pelo menos este tempo para ver o resultado. */
export const VOTE_RESULT_SECONDS = 8;
export const ROUND_SCORE_SECONDS = 20;

export const STOP_POINTS = { alone: 15, unique: 10, repeated: 5 } as const;

/** Letras e números, sem acento nem caixa: "Pé-de-Moleque" e "pe de moleque" são a mesma resposta. */
export const normalizeAnswer = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export const startsWithLetter = (text: string, letter: string) => normalizeAnswer(text).startsWith(letter.toLowerCase());

export interface StopReviewAnswer {
  playerId: string;
  name: string;
  text: string;
  /** annulled = a maioria votou contra. Só muda quando a votação termina. */
  status: 'valid' | 'annulled' | 'wrongLetter' | 'empty';
  points: number;
  /** null enquanto ninguém contestou. */
  contest: {
    against: number;
    inFavor: number;
    /** Votos contrários que anulam: mais da metade de quem pode votar. */
    needed: number;
    /** Quem está conectado, menos o autor. */
    voters: number;
    myVote: boolean | null;
    /** Todos votaram, ou o anfitrião encerrou: o resultado não muda mais. */
    closed: boolean;
    /** Nomes de quem ainda não votou; vazio depois de encerrada. */
    waitingFor: string[];
  } | null;
}

export interface StopScore {
  playerId: string;
  name: string;
  connected: boolean;
  score: number;
  /** Pontos da rodada atual. */
  turnPoints: number;
  /** Quantas categorias já preencheu. */
  filled: number;
}

export interface StopView {
  gameId: typeof STOP_ID;
  phase: 'letter' | 'writing' | 'stopping' | 'review' | 'score' | 'finished';
  settings: StopSettings;
  round: number;
  totalRounds: number;
  /** Muda a cada etapa. */
  stepId: number;
  letter: string;
  /** null em finished, com a conferência pausada e durante uma votação. */
  deadline: number | null;
  paused: boolean;
  serverNow: number;
  stoppedBy: { id: string; name: string } | null;
  /** As respostas DESTE jogador, enquanto se escreve; as dos outros só aparecem na conferência. */
  answers: string[] | null;
  review: { category: number; answers: StopReviewAnswer[]; /** Há votação sem terminar: ninguém avança. */ voting: boolean } | null;
  scores: StopScore[];
}
