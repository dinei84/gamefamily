import { memoriaFiguresOf, type MemoriaAction, type MemoriaCard, type MemoriaSettings, type MemoriaView } from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { Finished } from '../common/Finished';
import { ScoreSheet } from '../common/ScoreSheet';
import { Timer } from '../common/Timer';
import { TopActions } from '../common/TopActions';
import type { GameScreenProps } from '../types';
import { FIGURE_NAMES, imageOf } from './figures';
import { HelpButton } from './HelpButton';
import './memoria.css';

/** Baixa a categoria inteira de uma vez: a carta não pode virar em branco, nem o que é baixado pode contar o que há na mesa. */
function usePreloadedFigures(theme: MemoriaSettings['theme']) {
  useEffect(() => {
    for (const figure of memoriaFiguresOf(theme)) new Image().src = imageOf(figure);
  }, [theme]);
}

export default function MemoriaScreen(props: GameScreenProps) {
  const { room, playerId, online, now } = props;
  const view = props.view as MemoriaView;
  const send = props.send as (action: MemoriaAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);
  const scores = { scores: view.scores, teamScores: null };
  usePreloadedFigures(view.settings.theme);

  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') return <Finished {...props} scores={scores} isHost={isHost} />;

  const pairsFound = view.cards.filter(({ owner }) => owner).length / 2;
  const canFlip = online && view.phase === 'turn' && view.turn.id === playerId;
  return (
    <main className="memoria">
      <header className="topbar">
        <p className="topbar__round">
          Pares {pairsFound}/{view.settings.pairs}
        </p>
        {view.phase === 'turn' && view.deadline !== null ? (
          <Timer key={view.stepId} deadline={view.deadline} totalSeconds={view.settings.turnSeconds} now={now} />
        ) : (
          <span className="memoria__pause" />
        )}
        <TopActions help={<HelpButton settings={view.settings} />} host={isHost ? { inviteCode: room.code, onExitGame: props.onBackToLobby } : null} onOpenScores={() => setScoresOpen(true)} />
      </header>
      <Status view={view} playerId={playerId} />
      <TurnOrder view={view} playerId={playerId} />
      <div className="table">
        <ol className={`table__cards table__cards--${view.settings.pairs}`} aria-label="Mesa">
          {view.cards.map((card, index) => (
            <li key={index}>
              <Card
                card={card}
                position={index + 1}
                playerId={playerId}
                wrong={view.phase === 'reveal' && view.flipped.includes(index) && !card.owner}
                onFlip={canFlip && !card.figure ? () => void send({ type: 'flip', stepId: view.stepId, card: index }) : null}
              />
            </li>
          ))}
        </ol>
      </div>
      <ScoreSheet {...props} scores={scores} open={scoresOpen} onClose={() => setScoresOpen(false)} />
    </main>
  );
}

function Status({ view: { turn, phase, found, flipped }, playerId }: { view: MemoriaView; playerId: string }) {
  const mine = turn.id === playerId;
  const [title, detail] = ((): [string, string] => {
    if (phase === 'reveal') return found ? ['Último par!', `${mine ? 'Você achou' : `${turn.name} achou`}: ${FIGURE_NAMES[found]}`] : ['Não é par', 'Guarde bem onde elas estão.'];
    if (!turn.connected) return [`Vez de ${turn.name}`, 'Sem conexão: a vez passa quando o tempo acabar.'];
    if (found && flipped.length === 0) return [mine ? 'Par! Jogue de novo' : `Par de ${turn.name}!`, mine ? 'Vire mais duas cartas.' : 'Quem acerta joga de novo.'];
    if (mine) return ['Sua vez!', flipped.length === 0 ? 'Vire duas cartas.' : 'Agora ache o par dela.'];
    return [`Vez de ${turn.name}`, 'Preste atenção nas cartas.'];
  })();
  return (
    <div className={`memoria__status ${mine && phase === 'turn' ? 'memoria__status--mine' : ''}`} role="status">
      <h1>{title}</h1>
      <p>{detail}</p>
    </div>
  );
}

/** Quem joga, na ordem, com os pares de cada um. */
function TurnOrder({ view, playerId }: { view: MemoriaView; playerId: string }) {
  return (
    <ul className="live" aria-label="Ordem e pares">
      {view.scores.map(({ playerId: id, name, connected, score }) => (
        <li
          key={id}
          aria-current={id === view.turn.id ? 'step' : undefined}
          className={`live__player ${id === playerId ? 'live__player--me' : ''} ${connected ? '' : 'live__player--away'}`}
        >
          <span className="live__name">{name}</span>{' '}
          <strong key={score} className="live__score">
            {score}
          </strong>
        </li>
      ))}
    </ul>
  );
}

interface CardProps {
  card: MemoriaCard;
  position: number;
  playerId: string;
  wrong: boolean;
  /** null = não dá para virar agora. */
  onFlip: (() => void) | null;
}

function Card({ card: { figure, owner }, position, playerId, wrong, onFlip }: CardProps) {
  const label = figure ? `Carta ${position}: ${FIGURE_NAMES[figure]}${owner ? `, par de ${owner.name}` : ''}` : `Carta ${position}, fechada`;
  return (
    <button type="button" className={`card ${owner ? 'card--found' : ''} ${wrong ? 'card--wrong' : ''}`} aria-label={label} aria-disabled={!onFlip} onClick={() => onFlip?.()}>
      {figure ? <img className="card__face" src={imageOf(figure)} alt="" draggable={false} /> : <span className="card__back">?</span>}
      {owner && <span className={`card__owner ${owner.id === playerId ? 'card__owner--me' : ''}`}>{owner.id === playerId ? 'Você' : owner.name}</span>}
    </button>
  );
}
