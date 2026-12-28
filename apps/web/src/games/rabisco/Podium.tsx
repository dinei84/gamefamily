import { TEAMS, type RabiscoView } from '@gamefamily/shared';
import { joinNames, rank } from './labels';
import { Scoreboard } from './Scoreboard';

interface Step {
  key: string;
  name: string;
  score: number;
  position: number;
  team?: string;
}

const PODIUM_SIZE = 3;

export function headline(steps: Step[]): string {
  const winners = steps.filter((step) => step.position === 1).map((step) => step.name);
  return winners.length === 1 ? `${winners[0]} venceu!` : `Empate entre ${joinNames(winners)}!`;
}

function podiumSteps({ scores, teamScores }: RabiscoView): Step[] {
  if (!teamScores) return rank(scores).map(({ playerId, name, score, position }) => ({ key: playerId, name, score, position }));
  const best = Math.max(teamScores.A, teamScores.B);
  return TEAMS.map((team) => ({ key: team, name: `Equipe ${team}`, score: teamScores[team], position: teamScores[team] === best ? 1 : 2, team })).sort(
    (a, b) => a.position - b.position,
  );
}

export function Podium({ view, playerId }: { view: RabiscoView; playerId: string }) {
  const steps = podiumSteps(view);
  if (steps.length === 0) return <h1>Fim de jogo</h1>;
  const [first, second, third] = steps.slice(0, PODIUM_SIZE);
  return (
    <>
      <h1 className="podium__title">{headline(steps)}</h1>
      <ol className="podium">
        {/* Segundo, primeiro e terceiro, como num pódio de verdade. */}
        {[second, first, third].map(
          (step) =>
            step && (
              <li key={step.key} className={`podium__step podium__step--${step.position} ${step.team ? `podium__step--team-${step.team}` : ''}`}>
                <span className="podium__name">{step.name}</span>
                <span className="podium__block">
                  <strong>{step.position}º</strong>
                  <span>{step.score} pts</span>
                </span>
              </li>
            ),
        )}
      </ol>
      <Scoreboard view={{ ...view, scores: view.scores.map((entry) => ({ ...entry, turnPoints: 0 })) }} playerId={playerId} />
    </>
  );
}
