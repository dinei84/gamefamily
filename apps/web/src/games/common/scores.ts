import type { Team } from '@gamefamily/shared';

/** O que os placares precisam saber de um jogador, em qualquer jogo. */
export interface ScoreEntry {
  playerId: string;
  name: string;
  connected: boolean;
  score: number;
  /** Pontos ganhos na vez ou rodada atual. */
  turnPoints: number;
  team?: Team;
}

export interface Scores {
  scores: ScoreEntry[];
  teamScores: Record<Team, number> | null;
}

export type Ranked<T extends ScoreEntry = ScoreEntry> = T & {
  /** Empatados dividem a mesma posição. */
  position: number;
};

export function rank<T extends ScoreEntry>(scores: T[]): Ranked<T>[] {
  return [...scores]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt-BR'))
    .map((entry, _, sorted) => ({ ...entry, position: sorted.findIndex((other) => other.score === entry.score) + 1 }));
}

/** "+75", "−20" */
export const signed = (points: number) => (points < 0 ? `−${-points}` : `+${points}`);

const listFormat = new Intl.ListFormat('pt-BR', { type: 'conjunction' });
export const joinNames = (names: string[]) => listFormat.format(names);
