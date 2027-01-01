import {
  LETTER_SECONDS,
  REVIEW_SECONDS,
  ROUND_SCORE_SECONDS,
  STOP_CATEGORIES,
  STOP_LETTERS,
  STOPPING_SECONDS,
  type StopAction,
  type StopView,
} from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { Finished } from '../common/Finished';
import { Scoreboard } from '../common/Scoreboard';
import { ScoreSheet } from '../common/ScoreSheet';
import { Timer } from '../common/Timer';
import { TopActions, type HostControls } from '../common/TopActions';
import type { GameScreenProps } from '../types';
import { Review } from './Review';
import { Writing } from './Writing';
import './stop.css';

export default function StopScreen(props: GameScreenProps) {
  const { room, playerId, online, now } = props;
  const view = props.view as StopView;
  const send = props.send as (action: StopAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);
  const scores = { scores: view.scores, teamScores: null };

  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') return <Finished {...props} scores={scores} isHost={isHost} />;

  const onNext = isHost ? () => void send({ type: 'next', stepId: view.stepId }) : null;
  const onPause = isHost ? () => void send({ type: 'pause', stepId: view.stepId }) : null;
  const writing = view.phase === 'writing' || view.phase === 'stopping';
  return (
    <main className={`stop stop--${view.phase}`}>
      <TopBar view={view} now={now} host={isHost ? { inviteCode: room.code, onExitGame: props.onBackToLobby } : null} onOpenScores={() => setScoresOpen(true)} />
      {view.phase === 'letter' && <LetterDraw key={view.round} view={view} />}
      {writing && view.answers && <Writing key={view.round} view={view} answers={view.answers} online={online} send={send} />}
      {writing && !view.answers && <p className="stop__waiting">Você entra na próxima letra.</p>}
      {view.phase === 'review' && view.review && (
        <Review view={view} review={view.review} playerId={playerId} online={online} send={send} onPause={onPause} onNext={onNext} />
      )}
      {view.phase === 'score' && (
        <div className="stop__body stop__score">
          <h1>Placar da rodada {view.round}</h1>
          <Scoreboard view={scores} playerId={playerId} />
          {onNext && (
            <button type="button" className="button" disabled={!online} onClick={onNext}>
              Próxima letra
            </button>
          )}
        </div>
      )}
      {view.phase === 'stopping' && view.stoppedBy && (
        <p key={view.stepId} className="stop__shout" aria-hidden="true">
          STOP!
        </p>
      )}
      <ScoreSheet {...props} scores={scores} open={scoresOpen} onClose={() => setScoresOpen(false)} />
    </main>
  );
}

function TopBar({ view, now, host, onOpenScores }: { view: StopView; now(): number; host: HostControls | null; onOpenScores(): void }) {
  const totalSeconds = {
    letter: LETTER_SECONDS,
    writing: view.settings.writeSeconds,
    stopping: STOPPING_SECONDS,
    review: REVIEW_SECONDS,
    score: ROUND_SCORE_SECONDS,
    finished: 0,
  }[view.phase];
  return (
    <header className="topbar">
      <p className="topbar__round">
        Rodada {view.round}/{view.totalRounds}
      </p>
      {view.phase !== 'letter' && (
        <strong className="stop__letter" aria-label={`Letra ${view.letter}`}>
          {view.letter}
        </strong>
      )}
      {view.deadline !== null && <Timer key={view.stepId} deadline={view.deadline} totalSeconds={totalSeconds} now={now} />}
      {view.paused && <p className="stop__paused">Pausado</p>}
      {!view.paused && view.review?.voting && <p className="stop__paused">Em votação</p>}
      <TopActions host={host} onOpenScores={onOpenScores} />
    </header>
  );
}

const SPIN_MS = 80;
const SPIN_STEPS = 20;

/** Passa pelas letras até parar na sorteada. */
function LetterDraw({ view }: { view: StopView }) {
  const [step, setStep] = useState(0);
  const landed = step >= SPIN_STEPS;
  useEffect(() => {
    if (landed) return;
    const timer = setTimeout(() => setStep((n) => n + 1), SPIN_MS);
    return () => clearTimeout(timer);
  }, [step, landed]);

  const shown = landed ? view.letter : STOP_LETTERS[(step * 5 + view.round) % STOP_LETTERS.length];
  return (
    <div className="stop__body stop__draw">
      <h1>A letra é…</h1>
      <p className={`stop__big-letter ${landed ? 'stop__big-letter--landed' : ''}`} aria-hidden="true">
        {shown}
      </p>
      <p className="sr-only" role="status">
        {landed ? `Letra ${view.letter}` : ''}
      </p>
      <p className="stop__categories">{view.settings.categories.map((id) => STOP_CATEGORIES[id]).join(' · ')}</p>
    </div>
  );
}
