export function guesserPoints(base: number, remainingMs: number, totalMs: number): number {
  return Math.round(base * (0.5 + (0.5 * remainingMs) / totalMs));
}

export function drawerPoints(base: number, correct: number, guessers: number): number {
  return guessers === 0 ? 0 : Math.round((base * 0.5 * correct) / guessers);
}
