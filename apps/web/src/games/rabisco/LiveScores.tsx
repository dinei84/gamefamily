import type { RabiscoView } from '@gamefamily/shared';
import { rank } from '../common/scores';

/** Placar de uma linha, sempre à vista no celular. */
export function LiveScores({ view, playerId }: { view: RabiscoView; playerId: string }) {
  return (
    <ul className="live" aria-label="Placar ao vivo">
      {rank(view.scores).map((entry) => (
        <li
          key={entry.playerId}
          className={`live__player ${entry.playerId === playerId ? 'live__player--me' : ''} ${entry.guessed ? 'live__player--guessed' : ''} ${entry.connected ? '' : 'live__player--away'}`}
        >
          <span>{entry.position}º</span> <span className="live__name">{entry.name}</span>
          {entry.playerId === view.drawer?.id && (
            <span role="img" aria-label="desenhando">
              ✏️
            </span>
          )}{' '}
          {/* A chave refaz o elemento, e com ele a animação, quando os pontos mudam. */}
          <strong key={entry.score} className="live__score">
            {entry.score}
          </strong>
        </li>
      ))}
    </ul>
  );
}
