import { TEAMS } from '@gamefamily/shared';
import { rank, signed, type Ranked, type Scores } from './scores';
import './common.css';

export function Scoreboard({ view, playerId }: { view: Scores; playerId: string }) {
  const ranked = rank(view.scores);
  if (!view.teamScores) return <ScoreList entries={ranked} playerId={playerId} />;
  const { teamScores } = view;
  return (
    <div className="team-scores">
      {TEAMS.map((team) => (
        <section key={team} className={`team team--${team}`}>
          <h3>
            Equipe {team} <strong>{teamScores[team]}</strong>
          </h3>
          <ScoreList entries={ranked.filter((entry) => entry.team === team)} playerId={playerId} ordered={false} />
        </section>
      ))}
    </div>
  );
}

function ScoreList({ entries, playerId, ordered = true }: { entries: Ranked[]; playerId: string; ordered?: boolean }) {
  return (
    <ul className="scores">
      {entries.map((entry) => (
        <li key={entry.playerId} className={`score ${entry.playerId === playerId ? 'score--me' : ''} ${entry.connected ? '' : 'score--away'}`}>
          {ordered && <span className="score__position">{entry.position}º</span>}
          <span className="score__name">
            {entry.name}
            {entry.playerId === playerId && <small> você</small>}
            {!entry.connected && <small> sem conexão</small>}
          </span>
          {entry.turnPoints !== 0 && <span className={`score__gain ${entry.turnPoints < 0 ? 'score__gain--loss' : ''}`}>{signed(entry.turnPoints)}</span>}
          <span className="score__total">{entry.score}</span>
        </li>
      ))}
    </ul>
  );
}
