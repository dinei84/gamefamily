import { foldText } from '../../core/text';

export type GuessResult = 'correct' | 'close' | 'wrong';

const MIN_LETTERS_FOR_CLOSE = 4;

export function compareGuess(guess: string, word: string): GuessResult {
  const target = tokensOf(word).join('');
  const tokens = tokensOf(guess);
  const typed = tokens.join('');
  if (typed === target) return 'correct';
  if (target.length >= MIN_LETTERS_FOR_CLOSE && isOneEditAway(typed, target)) return 'close';
  // "gato preto" para "gato": publicar entregaria a palavra aos demais.
  if (containsPhrase(tokens, target)) return 'close';
  // "os gatos" ou "meugato" também entregariam.
  if (target.length >= MIN_LETTERS_FOR_CLOSE && typed.includes(target)) return 'close';
  return 'wrong';
}

function tokensOf(text: string): string[] {
  return foldText(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function containsPhrase(tokens: string[], target: string): boolean {
  return tokens.some((_, start) => {
    let phrase = '';
    for (let i = start; i < tokens.length && phrase.length < target.length; i++) phrase += tokens[i];
    return phrase === target;
  });
}

function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}
