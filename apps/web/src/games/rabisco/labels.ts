import type { Difficulty } from '@gamefamily/shared';
import { joinNames } from '../common/scores';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Fácil', medium: 'Média', hard: 'Difícil' };

export const COLOR_LABELS = ['Preto', 'Borracha', 'Vermelho', 'Laranja', 'Amarelo', 'Verde', 'Azul-claro', 'Anil', 'Rosa', 'Marrom'] as const;
export const WIDTH_LABELS = ['Ponta fina', 'Ponta média', 'Ponta grossa', 'Ponta muito grossa'] as const;

/** "____ __ ____" → "Palavras com 4, 2 e 4 letras" */
export function describeMask(mask: string): string {
  const sizes = mask.split(/[\s-]+/).filter(Boolean).map((word) => word.length);
  if (sizes.length === 1) return `Palavra com ${sizes[0]} ${sizes[0] === 1 ? 'letra' : 'letras'}`;
  return `Palavras com ${joinNames(sizes.map(String))} letras`;
}
