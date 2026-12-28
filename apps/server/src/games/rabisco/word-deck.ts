import { DIFFICULTIES, type Difficulty } from '@gamefamily/shared';
import type { Word } from '../../persistence/types';

/** Sorteia uma palavra por dificuldade, preferindo as que ninguém viu nesta partida. */
export class WordDeck {
  private readonly offered = new Set<string>();
  private readonly drawn = new Set<string>();

  constructor(private readonly words: Word[]) {
    for (const difficulty of DIFFICULTIES) {
      if (!words.some((word) => word.difficulty === difficulty)) {
        throw new Error(`Nenhuma palavra cadastrada com dificuldade "${difficulty}".`);
      }
    }
  }

  offer(random: () => number): Word[] {
    return DIFFICULTIES.map((difficulty) => this.pick(difficulty, random));
  }

  markDrawn(word: Word): void {
    this.drawn.add(word.id);
  }

  private pick(difficulty: Difficulty, random: () => number): Word {
    const pool = this.words.filter((word) => word.difficulty === difficulty);
    const undrawn = pool.filter(({ id }) => !this.drawn.has(id));
    const unseen = undrawn.filter(({ id }) => !this.offered.has(id));
    const candidates = [unseen, undrawn, pool].find((words) => words.length > 0)!;
    const word = pickRandom(candidates, random);
    this.offered.add(word.id);
    return word;
  }
}

export function pickRandom<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]!;
}
