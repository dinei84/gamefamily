import { z } from 'zod';
import { drawOpSchema, MAX_BATCH_OPS, type DrawOp } from './rabisco';

/** Contrato do DESENHO SEM FIO: uma frase passa de mão em mão, ora desenhada, ora descrita. */
export const SEMFIO_ID = 'semfio';

export const semfioSettingsSchema = z.object({
  drawSeconds: z.union([z.literal(60), z.literal(90), z.literal(120)]).default(90),
  rounds: z.number().int().min(1).max(3).default(1),
});
export type SemfioSettings = z.output<typeof semfioSettingsSchema>;

export const MAX_PHRASE_LENGTH = 80;
/** Em grupos grandes o caderno para aqui, para não cansar. */
export const MAX_PAGES = 8;

const stepId = z.number().int();

/** `stepId` evita que uma ação atrasada caia na etapa seguinte. */
export const semfioActionSchema = z.discriminatedUnion('type', [
  /** Enviada a cada tecla: quando o tempo acaba, o servidor já tem tudo. */
  z.object({ type: z.literal('write'), stepId, text: z.string().max(MAX_PHRASE_LENGTH) }),
  /** Pede uma frase sorteada; só ao abrir o caderno. */
  z.object({ type: z.literal('suggest'), stepId }),
  z.object({ type: z.literal('draw'), stepId, ops: z.array(drawOpSchema).min(1).max(MAX_BATCH_OPS) }),
  /** false = quer mexer mais um pouco, enquanto os outros não terminam. */
  z.object({ type: z.literal('ready'), stepId, ready: z.boolean() }),
  /** Página favorita do caderno; dá para trocar até o último votar. */
  z.object({ type: z.literal('vote'), stepId, page: z.number().int().min(0).max(MAX_PAGES - 1) }),
  /** Só o anfitrião, da apresentação em diante. */
  z.object({ type: z.literal('next'), stepId }),
]);
export type SemfioAction = z.output<typeof semfioActionSchema>;

export type SemfioStream =
  /** O desenho que ESTE jogador está fazendo (reconexão). turnId = stepId da etapa. */
  | { type: 'sync'; turnId: number; ops: DrawOp[] }
  /** Um desenho pronto que este jogador já pode ver. */
  | { type: 'page'; key: string; ops: DrawOp[] }
  | { type: 'suggestion'; stepId: number; text: string };

export const PHRASE_SECONDS = 60;
export const DESCRIBE_SECONDS = 45;
export const VOTE_POINTS = 10;

/** Identifica um desenho entre a visão e o evento que traz os traços. */
export const drawingKey = (round: number, book: number, page: number) => `${round}-${book}-${page}`;

export interface SemfioPage {
  author: { id: string; name: string };
  kind: 'text' | 'drawing';
  /** null em desenho. */
  text: string | null;
  /** null em texto e em desenho que ninguém fez. */
  drawing: string | null;
  /** Frase sorteada, pedida ou no lugar de quem não escreveu: não recebe votos. */
  fromGame: boolean;
  /** Só em tally. */
  votes: number | null;
}

export interface SemfioScore {
  playerId: string;
  name: string;
  connected: boolean;
  score: number;
  /** Pontos da rodada atual. */
  turnPoints: number;
}

export interface SemfioView {
  gameId: typeof SEMFIO_ID;
  /** Criação: phrase, drawing, describing. Apresentação, caderno por caderno: showing, voting, tally. */
  phase: 'phrase' | 'drawing' | 'describing' | 'showing' | 'voting' | 'tally' | 'finished';
  settings: SemfioSettings;
  round: number;
  totalRounds: number;
  /** Muda a cada etapa e a cada página mostrada. */
  stepId: number;
  /** null fora da criação: na apresentação não há relógio. */
  deadline: number | null;
  serverNow: number;
  /** Página que está sendo feita ou mostrada, a partir de 0. */
  page: number;
  totalPages: number;
  /** Só na criação, para quem joga a rodada; null para quem chegou no meio. */
  task: {
    /** A página anterior; null ao abrir o caderno. */
    given: { text: string } | { drawing: string | null; author: string } | null;
    /** O que este jogador já escreveu. */
    text: string;
    ready: boolean;
  } | null;
  /** Nomes de quem falta terminar ou votar. */
  waitingFor: string[];
  /** O caderno aberto, só com as páginas já mostradas. */
  book: { index: number; count: number; owner: string; pages: SemfioPage[]; myVote: number | null; canVote: boolean } | null;
  scores: SemfioScore[];
}
