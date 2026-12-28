import { BASE_POINTS, CHOOSE_SECONDS, REVEAL_SECONDS, type RabiscoAction, type RabiscoStream, type RabiscoView } from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { TrophyIcon } from '../../platform/icons';
import { ConfirmButton, Sheet } from '../../platform/ui';
import type { GameScreenProps } from '../types';
import { Celebration } from './Celebration';
import { Board } from './drawing/Board';
import { DrawingController } from './drawing/controller';
import type { Tool } from './drawing/useDrawInput';
import { Feed, Feedback, GuessForm } from './Guessing';
import { LiveScores } from './LiveScores';
import { Podium } from './Podium';
import { DifficultyTag, Prompt } from './Prompt';
import { Scoreboard } from './Scoreboard';
import { Timer } from './Timer';
import { Toolbar } from './Toolbar';
import './rabisco.css';

const INITIAL_TOOL: Tool = { color: 0, width: 1 };

export default function RabiscoScreen(props: GameScreenProps) {
  const { room, playerId, online, now, onStream, onRestart, onBackToLobby, onLeave } = props;
  const view = props.view as RabiscoView;
  const send = props.send as (action: RabiscoAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);

  // Criado uma vez: recebe os traços mesmo quando a folha não está na tela.
  const [drawing] = useState(() => new DrawingController({ now, send: (turnId, ops) => void send({ type: 'draw', turnId, ops }) }));
  useEffect(() => {
    const unsubscribe = onStream((event) => drawing.receive(event as RabiscoStream));
    return () => {
      unsubscribe();
      drawing.dispose();
    };
  }, [drawing, onStream]);
  useEffect(() => drawing.setTurn(view.turnId), [drawing, view.turnId]);
  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') {
    return (
      <main className="finished">
        <Podium view={view} playerId={playerId} />
        <div className="finished__actions">
          {isHost ? (
            <>
              <button className="button" onClick={onRestart}>
                Jogar de novo
              </button>
              <button className="button button--quiet" onClick={onBackToLobby}>
                Voltar para a sala
              </button>
            </>
          ) : (
            <p role="status">O anfitrião decide se tem outra partida.</p>
          )}
          <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
            Sair
          </ConfirmButton>
        </div>
      </main>
    );
  }

  return (
    <main className={`rabisco rabisco--${view.phase} rabisco--${view.role}`}>
      <div className="rabisco__layout">
        <TopBar view={view} now={now} onOpenScores={() => setScoresOpen(true)} />
        {view.phase === 'choosing' && <Choosing key={view.turnId} view={view} playerId={playerId} online={online} send={send} />}
        {(view.phase === 'drawing' || view.phase === 'reveal') && <LiveScores view={view} playerId={playerId} />}
        {view.phase === 'drawing' && <Drawing {...props} view={view} send={send} drawing={drawing} />}
        {view.phase === 'reveal' && (
          <Reveal key={view.turnId} view={view} playerId={playerId} drawing={drawing} online={online} onNext={isHost ? () => send({ type: 'next', turnId: view.turnId }) : null} />
        )}
      </div>
      <Celebration view={view} playerId={playerId} />
      <Sheet open={scoresOpen} title="Placar" onClose={() => setScoresOpen(false)}>
        <Scoreboard view={view} playerId={playerId} />
        <div className="dialog__actions">
          {isHost && (
            <ConfirmButton className="button button--quiet" question="Encerrar para todos?" onConfirm={onBackToLobby}>
              Encerrar partida
            </ConfirmButton>
          )}
          <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
            Sair da sala
          </ConfirmButton>
        </div>
      </Sheet>
    </main>
  );
}

function TopBar({ view, now, onOpenScores }: { view: RabiscoView; now(): number; onOpenScores(): void }) {
  const totalSeconds = { choosing: CHOOSE_SECONDS, drawing: view.settings.drawSeconds, reveal: REVEAL_SECONDS, finished: 0 }[view.phase];
  return (
    <header className="topbar">
      <p className="topbar__round">
        <span>
          Rodada {view.round}/{view.totalRounds}
        </span>
        {view.teamScores && (
          <span className="topbar__teams">
            <b className="team-chip team-chip--A">A {view.teamScores.A}</b> <b className="team-chip team-chip--B">B {view.teamScores.B}</b>
          </span>
        )}
      </p>
      {view.deadline !== null && <Timer key={view.phase + view.turnId} deadline={view.deadline} totalSeconds={totalSeconds} now={now} />}
      <button type="button" className="button button--quiet button--icon" onClick={onOpenScores} aria-label="Ver placar e opções">
        <TrophyIcon />
      </button>
    </header>
  );
}

function Choosing({ view, playerId, online, send }: { view: RabiscoView; playerId: string; online: boolean; send(action: RabiscoAction): boolean }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  // A confirmação pode ter se perdido na queda: deixa confirmar de novo.
  useEffect(() => {
    if (!online) setReady(false);
  }, [online]);

  if (!view.options) {
    return (
      <div className="choosing">
        <h1>
          {view.drawer?.name ?? 'Alguém'} está escolhendo a palavra
          {view.teamScores && view.drawer && <small> pela equipe {view.drawer.team}</small>}
        </h1>
        <Scoreboard view={view} playerId={playerId} />
      </div>
    );
  }
  return (
    <div className="choosing">
      <h1>Sua vez! O que você vai desenhar?</h1>
      <div className="choosing__options">
        {view.options.map((option, index) => (
          <button
            key={index}
            type="button"
            className={`word-card word-card--${option.difficulty}`}
            disabled={ready && chosen !== index}
            aria-pressed={chosen === index}
            onClick={() => !ready && send({ type: 'pick', index }) && setChosen(index)}
          >
            <strong>{option.text}</strong>
            <span className="word-card__about">{option.category}</span>
            <DifficultyTag difficulty={option.difficulty} />
            <span className="word-card__points">{BASE_POINTS[option.difficulty]} pts</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="button choosing__ready"
        disabled={chosen === null || ready || !online}
        onClick={() => chosen !== null && setReady(send({ type: 'choose', index: chosen }))}
      >
        {chosen === null ? 'Escolha uma palavra' : 'PRONTO!'}
      </button>
    </div>
  );
}

interface DrawingProps extends Omit<GameScreenProps, 'view' | 'send'> {
  view: RabiscoView;
  send(action: RabiscoAction): boolean;
  drawing: DrawingController;
}

function Drawing({ view, send, playerId, online, drawing }: DrawingProps) {
  const [tool, setTool] = useState(INITIAL_TOOL);

  if (view.role === 'drawer') {
    return (
      <>
        <Prompt view={view} />
        <Board controller={drawing} tool={tool} enabled={online} label="Sua folha de desenho" />
        <div className="side">
          <Feed items={view.feed} playerId={playerId} />
          <Toolbar
            tool={tool}
            onChange={setTool}
            onUndo={() => online && drawing.undo()}
            onClear={() => online && drawing.clear()}
          />
          <SideScores view={view} playerId={playerId} />
        </div>
      </>
    );
  }
  // Quem já acertou continua com o papel de adivinhador, mas não tem mais o que enviar.
  const canGuess = view.role === 'guesser' && !view.scores.some((score) => score.playerId === playerId && score.guessed);
  return (
    <>
      <Prompt view={view} />
      <Board controller={drawing} label={`Desenho de ${view.drawer?.name ?? 'outro jogador'}`} />
      <div className="side">
        <Feed items={view.feed} playerId={playerId} />
        {canGuess ? (
          <>
            <Feedback lastGuess={view.lastGuess} />
            <GuessForm onGuess={(text) => send({ type: 'guess', turnId: view.turnId, text })} />
          </>
        ) : (
          <p className="watching" role="status">
            {watchReason(view, playerId)}
          </p>
        )}
        <SideScores view={view} playerId={playerId} />
      </div>
    </>
  );
}

/** Em telas largas o placar fica sempre à vista. */
const SideScores = ({ view, playerId }: { view: RabiscoView; playerId: string }) => (
  <section className="side__scores" aria-label="Placar">
    <Scoreboard view={view} playerId={playerId} />
  </section>
);

export function watchReason(view: RabiscoView, playerId: string): string {
  const me = view.scores.find((score) => score.playerId === playerId);
  if (me?.guessed) return `Você acertou! +${me.turnPoints}. Agora é só assistir.`;
  if (view.teamScores && view.drawer && me && me.team !== view.drawer.team) {
    return `Vez da equipe ${view.drawer.team}: só ela dá palpites agora.`;
  }
  return 'Neste turno você só assiste.';
}

interface RevealProps {
  view: RabiscoView;
  playerId: string;
  drawing: DrawingController;
  online: boolean;
  /** Só o anfitrião pode adiantar a próxima vez. */
  onNext: (() => void) | null;
}

function Reveal({ view, playerId, drawing, online, onNext }: RevealProps) {
  const gains = view.scores.filter((score) => score.turnPoints > 0).sort((a, b) => b.turnPoints - a.turnPoints);
  const someoneGuessed = view.scores.some((score) => score.guessed);
  return (
    <>
      <div className="prompt reveal__word" role="status">
        <p>A palavra era</p>
        <p className="prompt__word">{view.word?.text ?? '…'}</p>
      </div>
      <Board controller={drawing} label={`Desenho de ${view.drawer?.name ?? 'outro jogador'}`} />
      <div className="side">
        {someoneGuessed ? (
          <ul className="gains" aria-label="Pontos do turno">
            {gains.map((score) => (
              <li key={score.playerId}>
                <span>
                  {score.playerId === playerId ? 'Você' : score.name}
                  {score.playerId === view.drawer?.id && <small> desenhou</small>}
                </span>
                <strong>+{score.turnPoints}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="gains__none">Ninguém acertou desta vez.</p>
        )}
        {onNext && (
          <button type="button" className="button reveal__next" disabled={!online} onClick={onNext}>
            Continuar agora
          </button>
        )}
        <SideScores view={view} playerId={playerId} />
      </div>
    </>
  );
}
