import { z } from 'zod';

/** Contrato do jogo RABISCO (desenhe e adivinhe). */
export const RABISCO_ID = 'rabisco';

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const BASE_POINTS: Record<Difficulty, number> = { easy: 100, medium: 200, hard: 300 };

/** Temas do banco de palavras. Cada um tem palavras das três dificuldades. */
export const THEMES = [
  'Animais',
  'Comidas',
  'Objetos',
  'Corpo e roupas',
  'Natureza e ciência',
  'Lugares e transportes',
  'Profissões',
  'Filmes e histórias',
  'Esportes e brincadeiras',
  'Festas e música',
  'Ações e expressões',
] as const;
export type Theme = (typeof THEMES)[number];
/** Mistura todos os temas. */
export const ANY_THEME = 'Sortido';

export const rabiscoSettingsSchema = z.object({
  mode: z.enum(['solo', 'teams']).default('solo'),
  theme: z.enum([ANY_THEME, ...THEMES]).default(ANY_THEME),
  rounds: z.number().int().min(1).max(5).default(2),
  drawSeconds: z.union([z.literal(60), z.literal(90), z.literal(120)]).default(90),
});
export type RabiscoSettings = z.output<typeof rabiscoSettingsSchema>;

// ---------- Desenho ----------
/** Tela lógica quadrada; coordenadas inteiras 0..CANVAS_SIZE, independentes do aparelho. */
export const CANVAS_SIZE = 1000;
export const COLORS = ['#1f2937', '#ffffff', '#ef4444', '#f97316', '#facc15', '#22c55e', '#0ea5e9', '#6366f1', '#ec4899', '#92400e'] as const;
/** Espessuras em unidades lógicas. A borracha é a cor branca (índice 1). */
export const WIDTHS = [6, 14, 32, 70] as const;
export const MAX_BATCH_OPS = 64;
export const MAX_POINTS_PER_OP = 256;
/** Teto de operações guardadas por turno; o excedente é ignorado. */
export const MAX_POINTS_PER_TURN = 40_000;

const coord = z.number().int().min(0).max(CANVAS_SIZE);
/** Tuplas compactas: trafegam muitas vezes por segundo. */
export const drawOpSchema = z.union([
  /** begin: começa um traço [b, cor, espessura, x, y] */
  z.tuple([z.literal('b'), z.number().int().min(0).max(COLORS.length - 1), z.number().int().min(0).max(WIDTHS.length - 1), coord, coord]),
  /** points: continua o traço atual [p, [x1, y1, x2, y2, ...]] */
  z.tuple([z.literal('p'), z.array(coord).min(2).max(MAX_POINTS_PER_OP * 2).refine((a) => a.length % 2 === 0)]),
  /** undo: remove o último traço */
  z.tuple([z.literal('u')]),
  /** clear: limpa a tela */
  z.tuple([z.literal('c')]),
]);
export type DrawOp = z.output<typeof drawOpSchema>;

export const rabiscoActionSchema = z.discriminatedUnion('type', [
  /** Marca uma palavra sem começar: é a que vale se o tempo de escolha acabar. */
  z.object({ type: z.literal('pick'), index: z.number().int().min(0).max(2) }),
  /** Confirma a palavra e começa o desenho. */
  z.object({ type: z.literal('choose'), index: z.number().int().min(0).max(2) }),
  /** Só o anfitrião, na revelação: não espera o intervalo acabar. turnId evita pular a vez seguinte num toque duplo. */
  z.object({ type: z.literal('next'), turnId: z.number().int() }),
  /** turnId evita que traço atrasado caia no turno seguinte. */
  z.object({ type: z.literal('draw'), turnId: z.number().int(), ops: z.array(drawOpSchema).min(1).max(MAX_BATCH_OPS) }),
  z.object({ type: z.literal('guess'), turnId: z.number().int(), text: z.string().trim().min(1).max(60) }),
]);
export type RabiscoAction = z.output<typeof rabiscoActionSchema>;

export type RabiscoStream =
  /** Substitui o desenho inteiro (entrada, reconexão). */
  | { type: 'sync'; turnId: number; ops: DrawOp[] }
  /** at = relógio do servidor na chegada; clientes exibem em at + PLAYOUT_DELAY_MS. */
  | { type: 'draw'; turnId: number; at: number; ops: DrawOp[] };

// ---------- Justiça / latência ----------
/** O desenhista agrupa pontos neste intervalo. */
export const DRAW_BATCH_MS = 33;
/** Todos exibem o traço no mesmo instante do relógio do servidor; absorve a oscilação do Wi-Fi. */
export const PLAYOUT_DELAY_MS = 100;
/** Máximo descontado do horário de um palpite por causa da latência medida pelo SERVIDOR. */
export const MAX_LAG_COMPENSATION_MS = 250;

export const CHOOSE_SECONDS = 30;
export const REVEAL_SECONDS = 20;
/** Desenhista desconectado por mais que isso perde a vez. */
export const DRAWER_GRACE_SECONDS = 10;

// ---------- Demora para desenhar ----------
/** Tempo livre para pensar antes do primeiro traço. */
export const LATE_START_SECONDS = 10;
/** Depois dele, perde LATE_STEP_POINTS na hora e de novo a cada LATE_STEP_SECONDS, até LATE_MAX_POINTS. */
export const LATE_STEP_SECONDS = 5;
export const LATE_STEP_POINTS = 10;
export const LATE_MAX_POINTS = 50;

/** Pontos perdidos por começar `lateMs` depois do tempo livre (negativo = a tempo). */
export function latePenalty(lateMs: number): number {
  if (lateMs < 0) return 0;
  return Math.min(LATE_MAX_POINTS, LATE_STEP_POINTS * (1 + Math.floor(lateMs / (LATE_STEP_SECONDS * 1000))));
}

// ---------- Visão ----------
export interface WordOption { text: string; difficulty: Difficulty; category: string }

export type RabiscoFeedItem = { id: number; playerId: string; name: string } & (
  | { kind: 'guess'; text: string }
  | { kind: 'correct'; points: number }
);

export interface RabiscoScore {
  playerId: string;
  name: string;
  team: 'A' | 'B';
  connected: boolean;
  score: number;
  /** Pontos ganhos no turno atual. */
  turnPoints: number;
  guessed: boolean;
}

export interface RabiscoView {
  gameId: typeof RABISCO_ID;
  phase: 'choosing' | 'drawing' | 'reveal' | 'finished';
  settings: RabiscoSettings;
  turnId: number;
  round: number;
  totalRounds: number;
  drawer: { id: string; name: string; team: 'A' | 'B' } | null;
  /** O que ESTE jogador pode fazer agora. */
  role: 'drawer' | 'guesser' | 'watcher';
  /** Fim da fase, no relógio do servidor (ms). null em finished. */
  deadline: number | null;
  serverNow: number;
  /** Só para o desenhista, em choosing. */
  options: WordOption[] | null;
  /** Só para o desenhista, ou todos em reveal. Quem acertou não a recebe: dá para espiar a tela do vizinho. */
  word: WordOption | null;
  /** Para os demais: '_' por letra, preservando espaços e hífens. Ex.: "____ __ ____" */
  mask: string | null;
  difficulty: Difficulty | null;
  category: string | null;
  /** Em drawing, sem nenhum traço ainda: a partir deste instante a demora custa pontos ao desenhista. */
  startBy: number | null;
  /** Pontos que o desenhista perdeu neste turno por demorar a começar. */
  latePenalty: number;
  /** Últimos 50 itens; nunca contém a palavra certa durante o turno. */
  feed: RabiscoFeedItem[];
  /** Feedback privado do ÚLTIMO palpite deste jogador no turno. */
  lastGuess: { id: number; result: 'correct' | 'close' | 'wrong' } | null;
  scores: RabiscoScore[];
  teamScores: { A: number; B: number } | null;
}
