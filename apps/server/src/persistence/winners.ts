import type { MatchResult } from './types';

/**
 * Quem venceu, na ordem do ranking. Empate no topo dá vitória a todos os empatados.
 * Ninguém vence sozinho na sala nem sem fazer pontos.
 */
export function winners({ ranking, teamScores }: Pick<MatchResult, 'ranking' | 'teamScores'>): boolean[] {
  const points = ranking.map(({ team, score }) => (teamScores ? (team ? teamScores[team] : 0) : score));
  const best = Math.max(0, ...points);
  return points.map((value) => ranking.length > 1 && value > 0 && value === best);
}
