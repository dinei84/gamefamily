import { DESCRIBE_SECONDS, PHRASE_SECONDS, type DrawOp, type SemfioAction, type SemfioStream, type SemfioView } from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { Finished } from '../common/Finished';
import { ScoreSheet } from '../common/ScoreSheet';
import { Timer } from '../common/Timer';
import { TopActions } from '../common/TopActions';
import { DrawingController } from '../rabisco/drawing/controller';
import type { GameScreenProps } from '../types';
import { Drawing, Waiting, Writing } from './Creating';
import { HelpButton } from './HelpButton';
import { Showing, Voting } from './Presenting';
import './semfio.css';

/** Desenhos prontos que este jogador já pode ver, pela chave que vem na visão. */
export type Drawings = Record<string, DrawOp[] | undefined>;

export default function SemfioScreen(props: GameScreenProps) {
  const { room, playerId, online, now, onStream } = props;
  const view = props.view as SemfioView;
  const send = props.send as (action: SemfioAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [drawings, setDrawings] = useState<Drawings>({});
  const [suggestion, setSuggestion] = useState<{ stepId: number; text: string } | null>(null);
  const scores = { scores: view.scores, teamScores: null };

  // Criado uma vez: o desenho em andamento sobrevive a trocas de tela.
  const [drawing] = useState(() => new DrawingController({ now, send: (stepId, ops) => void send({ type: 'draw', stepId, ops }) }));
  useEffect(() => {
    const unsubscribe = onStream((raw) => {
      const event = raw as SemfioStream;
      if (event.type === 'sync') drawing.receive(event);
      else if (event.type === 'page') setDrawings((current) => ({ ...current, [event.key]: event.ops }));
      else setSuggestion({ stepId: event.stepId, text: event.text });
    });
    return () => {
      unsubscribe();
      drawing.dispose();
    };
  }, [drawing, onStream]);
  useEffect(() => drawing.setTurn(view.stepId), [drawing, view.stepId]);
  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') return <Finished {...props} scores={scores} isHost={isHost} />;

  const onNext = isHost ? () => void send({ type: 'next', stepId: view.stepId }) : null;
  const totalSeconds = view.phase === 'phrase' ? PHRASE_SECONDS : view.phase === 'drawing' ? view.settings.drawSeconds : DESCRIBE_SECONDS;
  const { task, book } = view;
  return (
    <main className={`semfio semfio--${view.phase}`}>
      <header className="topbar">
        <p className="topbar__round">
          {view.totalRounds > 1 && (
            <span>
              Rodada {view.round}/{view.totalRounds}
            </span>
          )}
          {view.deadline !== null && (
            <span>
              Página {view.page + 1}/{view.totalPages}
            </span>
          )}
        </p>
        {view.deadline !== null ? (
          <Timer key={view.stepId} deadline={view.deadline} totalSeconds={totalSeconds} now={now} />
        ) : (
          <p className="semfio__status">{view.phase === 'showing' ? 'Apresentação' : 'Votação'}</p>
        )}
        <TopActions help={<HelpButton settings={view.settings} />} host={isHost ? { inviteCode: room.code, onExitGame: props.onBackToLobby } : null} onOpenScores={() => setScoresOpen(true)} />
      </header>
      {task && view.phase === 'drawing' && <Drawing key={view.stepId} view={view} task={task} online={online} send={send} drawing={drawing} />}
      {task && view.phase !== 'drawing' && (
        <Writing
          key={view.stepId}
          view={view}
          task={task}
          online={online}
          send={send}
          drawings={drawings}
          suggestion={suggestion?.stepId === view.stepId ? suggestion.text : null}
        />
      )}
      {!task && !book && (
        <div className="semfio__body semfio__body--center">
          <h1>Os cadernos estão passando…</h1>
          <p>Você entrou no meio: logo vê no que deu, pode votar e joga a partir da próxima rodada.</p>
          <Waiting names={view.waitingFor} verb="terminar" />
        </div>
      )}
      {book && view.phase === 'showing' && <Showing view={view} book={book} playerId={playerId} online={online} drawings={drawings} send={send} onNext={onNext} />}
      {book && view.phase !== 'showing' && (
        <Voting key={book.index} view={view} book={book} playerId={playerId} online={online} drawings={drawings} send={send} onNext={onNext} />
      )}
      <ScoreSheet {...props} scores={scores} open={scoresOpen} onClose={() => setScoresOpen(false)} />
    </main>
  );
}
