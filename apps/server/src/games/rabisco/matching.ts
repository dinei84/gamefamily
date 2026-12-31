import { foldText } from '../../core/text';

/** Só `wrong` é publicado aos demais; na dúvida é `close`, que fica entre o jogo e quem palpitou. */
export type GuessResult = 'correct' | 'close' | 'wrong';

const MIN_LETTERS_FOR_CLOSE = 4;
const CONNECTIVES = new Set(['com', 'das', 'dos', 'nas', 'nos', 'uma', 'pelo', 'pela', 'pelos', 'pelas']);

export function compareGuess(guess: string, word: string): GuessResult {
  const targets = tokensOf(word);
  const target = targets.join('');
  const tokens = tokensOf(guess);
  const typed = tokens.join('');
  if (typed === target) return 'correct';
  // "meugato" para "gato".
  if (target.length >= MIN_LETTERS_FOR_CLOSE && typed.includes(target)) return 'close';
  // "um elefnate" para "elefante": o erro pode estar em qualquer trecho.
  if (phrasesOf(tokens).some((phrase) => givesAway(phrase, target))) return 'close';
  // "escova dente" ou só "escova" para "escova de dentes".
  const parts = targets.length > 1 ? targets.filter((part) => part.length > 2 && !CONNECTIVES.has(part)) : [];
  return parts.some((part) => tokens.some((token) => givesAway(token, part))) ? 'close' : 'wrong';
}

const ARTICLES = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas']);
const MIN_LETTERS_FOR_TYPO = 4;

/** É a palavra inteira? Artigo na frente e plural não importam; com `typos`, nem uma letra errada a cada cinco. */
export function isSameWord(guess: string, word: string, { typos }: { typos: boolean }): boolean {
  const target = tokensOf(word).join('');
  const tokens = tokensOf(guess);
  const typed = (tokens.length > 1 && ARTICLES.has(tokens[0]!) ? tokens.slice(1) : tokens).join('');
  if (typed === '') return false;
  if (typed === target || tokens.join('') === target || singular(typed) === singular(target)) return true;
  return typos && target.length >= MIN_LETTERS_FOR_TYPO && isWithinEdits(typed, target, Math.max(1, Math.floor(target.length / 5)));
}

function tokensOf(text: string): string[] {
  return foldText(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Todas as sequências de palavras vizinhas, sem espaços. */
function phrasesOf(tokens: string[]): string[] {
  return tokens.flatMap((_, start) => tokens.slice(start).map((__, length) => tokens.slice(start, start + length + 1).join('')));
}

/** Quem ler `typed` descobre `target`? */
function givesAway(typed: string, target: string): boolean {
  if (typed === target || singular(typed) === singular(target) || stem(typed) === stem(target)) return true;
  // Palavra curta com uma letra a mais ("soll"); com uma trocada já é outra palavra ("sal").
  if (target.length < MIN_LETTERS_FOR_CLOSE) return typed.length === target.length + 1 && typed.startsWith(target);
  return isWithinEdits(typed, target, Math.min(3, Math.floor(target.length / 4)));
}

/** "leoes" -> "leao", "nuvens" -> "nuvem", "farois" -> "farol". */
function singular(word: string): string {
  return word
    .replace(/(oes|aes|aos)$/, 'ao')
    .replace(/ns$/, 'm')
    .replace(/([aeou])is$/, '$1l')
    .replace(/([rz])es$/, '$1')
    .replace(/s$/, '');
}

/** "gatinho" e "gato" -> "gat". */
const stem = (word: string) => singular(word).replace(/(z?inh)?[aeo]$/, '');

/** Letras a mais, a menos, trocadas por outra ou invertidas com a vizinha. */
function isWithinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const replace = previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      row[j] = Math.min(replace, previous[j]! + 1, row[j - 1]! + 1);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, beforePrevious[j - 2]! + 1);
    }
    beforePrevious = previous;
    previous = row;
  }
  return previous[b.length]! <= max;
}
