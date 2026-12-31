import { z } from 'zod';
import { ANY_THEME, THEMES } from './rabisco';

/** Contrato do jogo IMPOSTOR: todos sabem a palavra, menos um. As dicas são faladas, fora do aparelho. */
export const IMPOSTOR_ID = 'impostor';

export const impostorSettingsSchema = z.object({
  theme: z.enum([ANY_THEME, ...THEMES]).default(ANY_THEME),
  rounds: z.union([z.literal(3), z.literal(5), z.literal(8)]).default(5),
  /** Quantas vezes cada um dá dica na rodada. */
  laps: z.union([z.literal(1), z.literal(2)]).default(2),
});
export type ImpostorSettings = z.output<typeof impostorSettingsSchema>;

const stepId = z.number().int();

/** `stepId` evita que uma ação atrasada caia na etapa seguinte. */
export const impostorActionSchema = z.discriminatedUnion('type', [
  /** Já viu a própria carta. */
  z.object({ type: z.literal('seen'), stepId }),
  /** Quem está na vez já deu a dica. */
  z.object({ type: z.literal('spoke'), stepId }),
  /** Dá para trocar o voto até o último votar. */
  z.object({ type: z.literal('vote'), stepId, playerId: z.string().max(100) }),
  /** O impostor descoberto tem um único palpite. */
  z.object({ type: z.literal('guess'), stepId, text: z.string().trim().min(1).max(60) }),
  /** Só o anfitrião, na discussão. */
  z.object({ type: z.literal('pause'), stepId }),
  /** Só o anfitrião: pula a vez de falar, encerra a discussão, a votação ou o resultado. */
  z.object({ type: z.literal('next'), stepId }),
]);
export type ImpostorAction = z.output<typeof impostorActionSchema>;

/** Teto para todos verem a carta: um aparelho esquecido não trava a rodada. */
export const SECRET_SECONDS = 30;
export const CLUE_SECONDS = 30;
export const DISCUSSION_SECONDS = 60;
export const LAST_CHANCE_SECONDS = 20;
export const RESULT_SECONDS = 20;

export const IMPOSTOR_POINTS = {
  /** Para cada um que votou no impostor, mesmo que ele escape. */
  rightVote: 10,
  /** Para cada inocente, se o impostor é pego e erra a palavra. */
  caught: 10,
  /** Para o impostor que escapa. */
  escaped: 30,
  /** Para o impostor que é pego e acerta a palavra. */
  stolen: 20,
} as const;

export interface ImpostorScore {
  playerId: string;
  name: string;
  connected: boolean;
  score: number;
  /** Pontos da rodada atual. */
  turnPoints: number;
}

export interface ImpostorPerson {
  id: string;
  name: string;
}

export interface ImpostorOutcome {
  impostor: ImpostorPerson;
  caught: boolean;
  votes: { voter: ImpostorPerson; target: ImpostorPerson }[];
  /** null se não deu palpite. */
  guess: { text: string; correct: boolean } | null;
}

export interface ImpostorView {
  gameId: typeof IMPOSTOR_ID;
  phase: 'secret' | 'clues' | 'discussion' | 'voting' | 'lastChance' | 'result' | 'finished';
  settings: ImpostorSettings;
  round: number;
  totalRounds: number;
  /** Muda a cada etapa e a cada vez de falar. */
  stepId: number;
  /** null em voting, em finished e com a discussão pausada. */
  deadline: number | null;
  paused: boolean;
  serverNow: number;
  /** O tema da rodada; com Sortido, o que foi sorteado. */
  theme: string;
  /** watcher = chegou no meio e joga a partir da próxima rodada. */
  role: 'innocent' | 'impostor' | 'watcher';
  /** Só para os inocentes; para todos em result. */
  word: string | null;
  /** Por que a rodada recomeçou, durante secret. */
  restarted: { name: string; wasImpostor: boolean } | null;
  /** Na ordem de falar. */
  people: (ImpostorPerson & { connected: boolean })[];
  speaker: ImpostorPerson | null;
  /** Volta de dicas atual. */
  lap: number;
  /** Ids de quem falta: ver a carta (secret) ou votar (voting). */
  waitingFor: string[];
  myVote: string | null;
  /** Em lastChance e result. */
  outcome: ImpostorOutcome | null;
  scores: ImpostorScore[];
}
