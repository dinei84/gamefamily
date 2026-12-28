import type { Difficulty, RabiscoView } from '@gamefamily/shared';
import type { CSSProperties } from 'react';
import { describeMask, DIFFICULTY_LABEL } from './labels';

export const DifficultyTag = ({ difficulty }: { difficulty: Difficulty }) => (
  <span className={`tag tag--${difficulty}`}>{DIFFICULTY_LABEL[difficulty]}</span>
);

/** O que este jogador pode saber da palavra agora: ela inteira ou só os espaços. */
export function Prompt({ view }: { view: RabiscoView }) {
  const { word, mask, category, difficulty } = view;
  const shownCategory = word?.category ?? category;
  const shownDifficulty = word?.difficulty ?? difficulty;
  return (
    <div className="prompt">
      {word ? (
        <p className="prompt__word">
          <span className="sr-only">{view.role === 'drawer' ? 'Desenhe: ' : 'A palavra é '}</span>
          {word.text}
        </p>
      ) : (
        mask && <Mask mask={mask} />
      )}
      <p className="prompt__about">
        {shownCategory && <span>{shownCategory}</span>}
        {shownDifficulty && <DifficultyTag difficulty={shownDifficulty} />}
      </p>
    </div>
  );
}

function Mask({ mask }: { mask: string }) {
  return (
    <p className="mask" role="img" aria-label={describeMask(mask)} style={{ '--length': mask.length } as CSSProperties}>
      {[...mask].map((char, index) => (
        <span key={index} className={char === '_' ? 'mask__letter' : 'mask__gap'}>
          {char === '_' ? '' : char}
        </span>
      ))}
    </p>
  );
}
