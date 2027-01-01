import {
  CLUE_SECONDS,
  DISCUSSION_SECONDS,
  LAST_CHANCE_SECONDS,
  RESULT_SECONDS,
  SECRET_SECONDS,
  type ImpostorAction,
  type ImpostorView,
} from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { ConfirmButton } from '../../platform/ui';
import { Finished } from '../common/Finished';
import { joinNames } from '../common/scores';
import { ScoreSheet } from '../common/ScoreSheet';
import { Timer } from '../common/Timer';
import { TopActions } from '../common/TopActions';
import type { GameScreenProps } from '../types';
import { HelpButton } from './HelpButton';
import { Outcome } from './Outcome';
import { SecretCard } from './SecretCard';
import './impostor.css';

const TOTAL_SECONDS: Record<ImpostorView['phase'], number> = {
  secret: SECRET_SECONDS,
  clues: CLUE_SECONDS,
  discussion: DISCUSSION_SECONDS,
  voting: 0,
  lastChance: LAST_CHANCE_SECONDS,
  result: RESULT_SECONDS,
  finished: 0,
};

export default function ImpostorScreen(props: GameScreenProps) {
  const { room, playerId, online, now } = props;
  const view = props.view as ImpostorView;
  const send = props.send as (action: ImpostorAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);
  const scores = { scores: view.scores, teamScores: null };

  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') return <Finished {...props} scores={scores} isHost={isHost} />;

  const onNext = isHost ? () => void send({ type: 'next', stepId: view.stepId }) : null;
  const step = { view, playerId, online, send, onNext };
  return (
    <main className={`impostor impostor--${view.phase}`}>
      <header className="topbar">
        <p className="topbar__round">
          Rodada {view.round}/{view.totalRounds}
        </p>
        {view.deadline !== null && <Timer key={view.stepId} deadline={view.deadline} totalSeconds={TOTAL_SECONDS[view.phase]} now={now} />}
        {view.deadline === null && <p className="impostor__status">{view.paused ? 'Pausado' : 'Votação'}</p>}
        <TopActions help={<HelpButton settings={view.settings} />} host={isHost ? { inviteCode: room.code, onExitGame: props.onBackToLobby } : null} onOpenScores={() => setScoresOpen(true)} />
      </header>
      {view.phase === 'secret' && <Secret key={view.stepId} {...step} />}
      {view.phase === 'clues' && <Clues {...step} />}
      {view.phase === 'discussion' && <Discussion {...step} />}
      {view.phase === 'voting' && <Voting {...step} />}
      {view.outcome && <Outcome {...step} outcome={view.outcome} />}
      <ScoreSheet {...props} scores={scores} open={scoresOpen} onClose={() => setScoresOpen(false)} />
    </main>
  );
}

interface StepProps {
  view: ImpostorView;
  playerId: string;
  online: boolean;
  send(action: ImpostorAction): boolean;
  /** Só o anfitrião passa adiante. */
  onNext: (() => void) | null;
}

const Theme = ({ view }: { view: ImpostorView }) => (
  <p className="impostor__theme">
    Tema: <strong>{view.theme}</strong>
  </p>
);

const Watching = () => <p className="impostor__note">Você entrou no meio: assista e jogue na próxima rodada.</p>;

function Waiting({ view, what }: { view: ImpostorView; what: string }) {
  const names = view.people.filter(({ id }) => view.waitingFor.includes(id)).map(({ name }) => name);
  return names.length > 0 ? (
    <p className="impostor__waiting" role="status">
      {names.length === 1 ? 'Falta' : 'Faltam'} {what}: {joinNames(names)}
    </p>
  ) : null;
}

function Secret({ view, playerId, online, send }: StepProps) {
  const [looked, setLooked] = useState(false);
  const ready = !view.waitingFor.includes(playerId);
  return (
    <div className="impostor__body impostor__body--center">
      {view.restarted && (
        <p className="impostor__notice" role="status">
          {view.restarted.name} saiu{view.restarted.wasImpostor ? ' e era o impostor' : ''}. A rodada recomeça com outra palavra, sem pontos.
        </p>
      )}
      {view.role === 'watcher' ? (
        <Watching />
      ) : (
        <>
          <h1>Sua carta secreta</h1>
          <Theme view={view} />
          <SecretCard view={view} onSeen={() => setLooked(true)} />
          <button type="button" className="button" disabled={!online || !looked || ready} onClick={() => send({ type: 'seen', stepId: view.stepId })}>
            {ready ? 'Esperando os outros' : 'Já vi'}
          </button>
        </>
      )}
      <Waiting view={view} what="ver a carta" />
    </div>
  );
}

function Clues({ view, playerId, online, send, onNext }: StepProps) {
  const speaker = view.speaker!;
  const mine = speaker.id === playerId;
  return (
    <div className="impostor__body">
      <div className={`turn ${mine ? 'turn--mine' : ''}`} role="status">
        <h1>{mine ? 'Sua vez!' : `Vez de ${speaker.name}`}</h1>
        <p>{mine ? 'Dê uma dica curta em voz alta.' : 'Preste atenção na dica.'}</p>
      </div>
      <Theme view={view} />
      {view.role === 'watcher' ? <Watching /> : <SecretCard view={view} />}
      <section className="impostor__card">
        <h2>
          Ordem{' '}
          <small>
            volta {view.lap} de {view.settings.laps}
          </small>
        </h2>
        <ol className="order">
          {view.people.map(({ id, name, connected }) => (
            <li key={id} aria-current={id === speaker.id ? 'step' : undefined} className={connected ? '' : 'order--away'}>
              {id === playerId ? 'Você' : name}
            </li>
          ))}
        </ol>
      </section>
      {(mine || onNext) && (
        <div className="impostor__controls">
          {mine ? (
            <button type="button" className="button" disabled={!online} onClick={() => send({ type: 'spoke', stepId: view.stepId })}>
              Já falei
            </button>
          ) : (
            <button type="button" className="button button--quiet" disabled={!online} onClick={onNext!}>
              Pular a vez de {speaker.name}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Discussion({ view, online, send, onNext }: StepProps) {
  return (
    <div className="impostor__body">
      <div className="turn" role="status">
        <h1>Quem é o impostor?</h1>
        <p>{view.paused ? 'Discussão pausada: conversem à vontade.' : 'Acusem, desconfiem e se defendam.'}</p>
      </div>
      <Theme view={view} />
      {view.role === 'watcher' ? <Watching /> : <SecretCard view={view} />}
      {onNext && (
        <div className="impostor__controls">
          {!view.paused && (
            <button type="button" className="button button--quiet" disabled={!online} onClick={() => send({ type: 'pause', stepId: view.stepId })}>
              Pausar
            </button>
          )}
          <button type="button" className="button" disabled={!online} onClick={onNext}>
            Ir para a votação
          </button>
        </div>
      )}
    </div>
  );
}

function Voting({ view, playerId, online, send, onNext }: StepProps) {
  const canVote = view.role !== 'watcher';
  return (
    <div className="impostor__body">
      <h1>Em quem você vota?</h1>
      {canVote ? (
        <>
          <p>O voto é secreto. Dá para trocar até o último votar.</p>
          <ul className="ballot" aria-label="Votação">
            {view.people
              .filter(({ id }) => id !== playerId)
              .map(({ id, name }) => (
                <li key={id}>
                  <button type="button" aria-pressed={view.myVote === id} disabled={!online} onClick={() => send({ type: 'vote', stepId: view.stepId, playerId: id })}>
                    {name}
                  </button>
                </li>
              ))}
          </ul>
        </>
      ) : (
        <Watching />
      )}
      <Waiting view={view} what="votar" />
      {onNext && (
        <div className="impostor__controls">
          <ConfirmButton className="button button--quiet" question="Encerrar sem esperar?" onConfirm={onNext}>
            Encerrar votação
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
