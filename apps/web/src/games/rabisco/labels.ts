import type { Difficulty, RabiscoScore } from '@gamefamily/shared';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Fácil', medium: 'Média', hard: 'Difícil' };

export const COLOR_LABELS = ['Preto', 'Borracha', 'Vermelho', 'Laranja', 'Amarelo', 'Verde', 'Azul-claro', 'Anil', 'Rosa', 'Marrom'] as const;
export const WIDTH_LABELS = ['Ponta fina', 'Ponta média', 'Ponta grossa', 'Ponta muito grossa'] as const;

const listFormat = new Intl.ListFormat('pt-BR', { type: 'conjunction' });
export const joinNames = (names: string[]) => listFormat.format(names);

/** "____ __ ____" → "Palavras com 4, 2 e 4 letras" */
export function describeMask(mask: string): string {
  const sizes = mask.split(/[\s-]+/).filter(Boolean).map((word) => word.length);
  if (sizes.length === 1) return `Palavra com ${sizes[0]} ${sizes[0] === 1 ? 'letra' : 'letras'}`;
  return `Palavras com ${joinNames(sizes.map(String))} letras`;
}

export interface Ranked extends RabiscoScore {
  /** Empatados dividem a mesma posição. */
  position: number;
}

export function rank(scores: RabiscoScore[]): Ranked[] {
  return [...scores]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt-BR'))
    .map((entry, _, sorted) => ({ ...entry, position: sorted.findIndex((other) => other.score === entry.score) + 1 }));
}
