import { IMPOSTOR_POINTS } from '@gamefamily/shared';
import { isSameWord } from '../rabisco/matching';

/** Quem votou → em quem. */
export type Ballot = Map<string, string>;

/** O mais votado, sozinho. Empate (ou ninguém votar) não acusa ninguém. */
export function mostVoted(ballot: Ballot): string | null {
  const counts = new Map<string, number>();
  for (const target of ballot.values()) counts.set(target, (counts.get(target) ?? 0) + 1);
  const most = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === most);
  return leaders.length === 1 ? leaders[0]![0] : null;
}

/** Pontos de um participante na rodada. */
export function pointsFor(playerId: string, { impostorId, ballot, caught, guessed }: { impostorId: string; ballot: Ballot; caught: boolean; guessed: boolean }): number {
  if (playerId === impostorId) {
    if (!caught) return IMPOSTOR_POINTS.escaped;
    return guessed ? IMPOSTOR_POINTS.stolen : 0;
  }
  return (ballot.get(playerId) === impostorId ? IMPOSTOR_POINTS.rightVote : 0) + (caught && !guessed ? IMPOSTOR_POINTS.caught : 0);
}

/** Aceita erro de digitação, a não ser que o texto seja outra palavra do banco ("pato" não é "gato" mal escrito). */
export function isRightGuess(guess: string, word: string, bank: string[]): boolean {
  if (isSameWord(guess, word, { typos: false })) return true;
  return isSameWord(guess, word, { typos: true }) && !bank.some((other) => isSameWord(guess, other, { typos: false }));
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return shuffled;
}
