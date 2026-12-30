import { LATE_START_SECONDS, latePenalty, type Difficulty, type RabiscoView } from '@gamefamily/shared';
import type { CSSProperties } from 'react';
import { useRemaining } from '../common/Timer';
import { describeMask, DIFFICULTY_LABEL } from './labels';

export const DifficultyTag = ({ difficulty }: { difficulty: Difficulty }) => (
  <span className={`tag tag--${difficulty}`}>{DIFFICULTY_LABEL[difficulty]}</span>
);

/** O que este jogador pode saber da palavra agora: ela inteira ou só os espaços. */
export function Prompt({ view, now }: { view: RabiscoView; now(): number }) {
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
        {view.role === 'drawer' && view.startBy !== null && <StartWarning startBy={view.startBy} now={now} />}
      </p>
    </div>
  );
}

/** Some no primeiro traço. */
function StartWarning({ startBy, now }: { startBy: number; now(): number }) {
  // Muda de número até o fim do turno, então não para no prazo.
  useRemaining(Infinity, now);
  const lateMs = now() - startBy;
  const penalty = latePenalty(lateMs);
  return (
    <strong className={`start-warning ${penalty > 0 ? 'start-warning--late' : ''}`}>
      {penalty > 0 ? `Demorou: −${penalty}!` : `Comece em ${Math.min(LATE_START_SECONDS, Math.ceil(-lateMs / 1000))} s`}
    </strong>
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
