import { normalizeAnswer, startsWithLetter, STOP_POINTS, type StopReviewAnswer } from '@gamefamily/shared';

/** Votos de uma resposta contestada: quem votou → a resposta vale? */
export type Votes = Map<string, boolean>;

export interface Tally {
  against: number;
  inFavor: number;
  needed: number;
  voters: number;
  annulled: boolean;
  /** Os votos que faltam ainda podem mudar o resultado. */
  open: boolean;
}

/**
 * Anula com mais da metade de quem pode votar. Empate e abstenção favorecem a resposta.
 * Só contam os votos de `voters`: quem caiu ou saiu deixa de pesar.
 */
export function tally(votes: Votes, voters: string[]): Tally {
  const cast = voters.map((id) => votes.get(id)).filter((vote) => vote !== undefined);
  const against = cast.filter((accept) => !accept).length;
  const needed = Math.floor(voters.length / 2) + 1;
  const missing = voters.length - cast.length;
  const annulled = against >= needed;
  return { against, inFavor: cast.length - against, needed, voters: voters.length, annulled, open: !annulled && against + missing >= needed };
}

type Status = StopReviewAnswer['status'];

export function statusOf(text: string, letter: string, annulled: boolean): Status {
  if (normalizeAnswer(text) === '') return 'empty';
  if (!startsWithLetter(text, letter)) return 'wrongLetter';
  return annulled ? 'annulled' : 'valid';
}

/** Pontos de cada resposta de uma categoria, na mesma ordem. Só respostas válidas contam como repetidas. */
export function pointsFor(answers: { text: string; status: Status }[]): number[] {
  const valid = answers.filter(({ status }) => status === 'valid').map(({ text }) => normalizeAnswer(text));
  return answers.map(({ text, status }) => {
    if (status !== 'valid') return 0;
    if (valid.length === 1) return STOP_POINTS.alone;
    const same = valid.filter((other) => other === normalizeAnswer(text)).length;
    return same > 1 ? STOP_POINTS.repeated : STOP_POINTS.unique;
  });
}
