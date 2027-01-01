import {
  MICO_CARD,
  MICO_DEAL_SECONDS,
  MICO_DRAWN_SECONDS,
  MICO_TURN_SECONDS,
  type MicoAction,
  type MicoDraw,
  type MicoFigure,
  type MicoPerson,
  type MicoView,
} from '@gamefamily/shared';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { PauseIcon, PlayIcon } from '../../platform/icons';
import { Finished } from '../common/Finished';
import { signed } from '../common/scores';
import { ScoreSheet } from '../common/ScoreSheet';
import { Timer } from '../common/Timer';
import { TopActions } from '../common/TopActions';
import type { GameScreenProps } from '../types';
import { FIGURE_NAMES, imageOf, MICO_FIGURES } from './figures';
import { HelpButton } from './HelpButton';
import './mico.css';

const TOTAL_SECONDS = {
  deal: MICO_DEAL_SECONDS,
  turn: MICO_TURN_SECONDS,
  drawn: MICO_DRAWN_SECONDS,
};

/** Baixa o baralho inteiro no início: a carta não pode aparecer em branco. */
function usePreloadedDeck() {
  useEffect(() => {
    for (const figure of MICO_FIGURES) new Image().src = imageOf(figure);
  }, []);
}

export default function MicoScreen(props: GameScreenProps) {
  const { room, playerId, online, now } = props;
  const view = props.view as MicoView;
  const send = props.send as (action: MicoAction) => boolean;
  const isHost = room.players.some((player) => player.id === playerId && player.isHost);
  const [scoresOpen, setScoresOpen] = useState(false);
  const scores = { scores: view.scores, teamScores: null };
  usePreloadedDeck();

  // O placar aberto some no pódio; sem isto reapareceria sozinho na partida seguinte.
  useEffect(() => {
    if (view.phase === 'finished') setScoresOpen(false);
  }, [view.phase]);

  if (view.phase === 'finished') return <Finished {...props} scores={scores} isHost={isHost} />;

  return (
    <main className={`mico mico--${view.phase}`}>
      <header className="topbar">
        <p className="topbar__round">
          Rodada {view.round}/{view.totalRounds}
        </p>
        {view.phase !== 'drawn' && view.deadline !== null ? (
          <Timer key={view.stepId} deadline={view.deadline} totalSeconds={view.phase === 'result' ? view.settings.breakSeconds : TOTAL_SECONDS[view.phase]} now={now} />
        ) : (
          <p className="mico__clock">{view.paused && 'Pausado'}</p>
        )}
        <TopActions help={<HelpButton />} host={isHost ? { inviteCode: room.code, onExitGame: props.onBackToLobby } : null} onOpenScores={() => setScoresOpen(true)} />
      </header>
      <Status view={view} playerId={playerId} onPause={isHost && online ? () => void send({ type: 'pause', paused: !view.paused }) : null} />
      <People view={view} playerId={playerId} />
      {view.phase === 'result' ? (
        <Result view={view} playerId={playerId} onNext={isHost && online ? () => void send({ type: 'next', stepId: view.stepId }) : null} />
      ) : (
        <div className="mico__play">
          <section className="mico__table">
            {view.phase === 'deal' && <Dealt view={view} playerId={playerId} />}
            {view.phase === 'turn' && (
              <NeighborHand view={view} onDraw={online && !view.paused && view.turn?.by === playerId ? (card) => void send({ type: 'draw', stepId: view.stepId, card }) : null} />
            )}
            {view.phase === 'drawn' && view.lastDraw && <Drawn draw={view.lastDraw} playerId={playerId} />}
          </section>
          <MyHand view={view} playerId={playerId} onShuffle={online ? () => void send({ type: 'shuffle' }) : null} />
        </div>
      )}
      <ScoreSheet {...props} scores={scores} open={scoresOpen} onClose={() => setScoresOpen(false)} />
    </main>
  );
}

// ---------- Situação ----------

/** O que aconteceu na última puxada, do ponto de vista de quem lê. */
function drawText({ by, from, figure, paired }: MicoDraw, playerId: string): string {
  const who = by.id === playerId ? 'Você' : by.name;
  const whose = from.id === playerId ? 'de você' : `de ${from.name}`;
  if (paired) return `${who} puxou ${whose} e fez par: ${FIGURE_NAMES[figure!]}.`;
  if (figure === MICO_CARD) return by.id === playerId ? `Você puxou o Mico ${whose}. Disfarce!` : `${who} levou o Mico. Disfarce!`;
  return figure ? `${who} puxou ${whose}: ${FIGURE_NAMES[figure]}.` : `${who} puxou ${whose} e não fez par.`;
}

function Status({ view, playerId, onPause }: { view: MicoView; playerId: string; onPause: (() => void) | null }) {
  const { phase, turn, lastDraw, leaver, loser } = view;
  const personOf = (id: string) => view.people.find((person) => person.id === id)!;
  const news = leaver ? `${leaver} saiu, e as cartas foram repartidas.` : lastDraw ? drawText(lastDraw, playerId) : null;
  const mine = turn?.by === playerId && !view.paused;
  const [title, detail] = ((): [string, string] => {
    if (view.paused) return ['Jogo pausado', onPause ? 'Toque no botão ao lado para continuar.' : 'O anfitrião já retoma.'];
    if (loser) return loser.id === playerId ? ['Você pagou o mico!', 'Os outros já se livraram das cartas.'] : [`${loser.name} pagou o mico!`, 'Terminou com a carta sem par.'];
    if (phase === 'deal') return ['Cartas na mesa', news ?? 'Os pares que saíram na distribuição já foram baixados.'];
    if (turn) {
      const by = personOf(turn.by);
      const from = personOf(turn.from);
      if (mine) return ['Sua vez!', `Puxe uma carta de ${from.name}.`];
      if (!by.connected) return [`Vez de ${by.name}`, 'Sem conexão: o jogo já vai puxar a carta.'];
      if (from.id === playerId) return [`${by.name} vai puxar de você`, news ?? 'Quer embaralhar antes?'];
      return [`${by.name} puxa de ${from.name}`, news ?? 'Aguarde a sua vez.'];
    }
    if (!lastDraw) return ['Cartas repartidas', news ?? ''];
    const title = lastDraw.paired ? 'Par!' : lastDraw.figure === MICO_CARD ? 'O Mico!' : 'Não fez par';
    return [lastDraw.auto && lastDraw.by.id === playerId ? `${title} O jogo puxou por você` : title, drawText(lastDraw, playerId)];
  })();
  return (
    <div className={`mico__status ${mine ? 'mico__status--mine' : ''} ${loser && !view.paused ? 'mico__status--loser' : ''}`}>
      <div className="mico__message" role="status">
        <h1>{title}</h1>
        <p>{detail}</p>
      </div>
      {onPause && (
        <button type="button" className="mico__pause" onClick={onPause} aria-label={view.paused ? 'Continuar o jogo' : 'Pausar o jogo'}>
          {view.paused ? <PlayIcon /> : <PauseIcon />}
        </button>
      )}
    </div>
  );
}

/** Quem joga, na ordem, e quantas cartas cada um ainda tem. */
function People({ view, playerId }: { view: MicoView; playerId: string }) {
  return (
    <ul className="live" aria-label="Ordem e cartas na mão">
      {view.people.map(({ id, name, connected, cards, place }) => (
        <li
          key={id}
          aria-current={id === view.turn?.by ? 'step' : undefined}
          className={`live__player ${id === playerId ? 'live__player--me' : ''} ${place ? 'live__player--guessed' : ''} ${connected ? '' : 'live__player--away'}`}
        >
          <span className="live__name">{name}</span>{' '}
          {place ? (
            <strong aria-label={`se salvou em ${place}º`}>{place}º</strong>
          ) : cards > 0 ? (
            <strong key={cards} className="live__score" aria-label={cardCount(cards)}>
              {cards}
            </strong>
          ) : (
            <small>na próxima</small>
          )}
        </li>
      ))}
    </ul>
  );
}

const cardCount = (cards: number) => `${cards} ${cards === 1 ? 'carta' : 'cartas'}`;

// ---------- Mesa ----------

function Dealt({ view, playerId }: { view: MicoView; playerId: string }) {
  const lucky = view.people.filter(({ pairs }) => pairs.length > 0);
  if (lucky.length === 0) return <p className="mico__note">Ninguém recebeu um par.</p>;
  return (
    <ul className="dealt" aria-label="Pares baixados">
      {lucky.map(({ id, name, pairs }) => (
        <li key={id}>
          <strong>{id === playerId ? 'Você' : name}</strong>
          {pairs.map((figure) => (
            <img key={figure} src={imageOf(figure)} alt={FIGURE_NAMES[figure]} />
          ))}
        </li>
      ))}
    </ul>
  );
}

/** A mão fechada de quem vai perder uma carta. Todos a veem; só quem está na vez puxa. */
function NeighborHand({ view, onDraw }: { view: MicoView; onDraw: ((card: number) => void) | null }) {
  const { name, cards } = view.people.find(({ id }) => id === view.turn!.from)!;
  // O segundo toque, antes de a resposta chegar, não conta.
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => setChosen(null), [view.stepId]);
  const draw = onDraw && chosen === null ? onDraw : null;
  return (
    <CardGrid label={`Mão de ${name}`} count={cards}>
      {Array.from({ length: cards }, (_, index) => (
        <li key={index}>
          <button
            type="button"
            className={`mico-card ${draw ? 'mico-card--open' : ''} ${chosen === index ? 'mico-card--chosen' : ''}`}
            aria-label={`Carta ${index + 1} de ${name}, fechada`}
            aria-disabled={!draw}
            onClick={() => {
              if (!draw) return;
              setChosen(index);
              draw(index);
            }}
          >
            <CardBack />
          </button>
        </li>
      ))}
    </CardGrid>
  );
}

function Drawn({ draw: { by, figure, paired }, playerId }: { draw: MicoDraw; playerId: string }) {
  const shown = figure ? Array.from({ length: paired ? 2 : 1 }, () => figure) : [null];
  return (
    <CardGrid label={by.id === playerId ? 'Carta que você puxou' : `Carta que ${by.name} puxou`} count={shown.length}>
      {shown.map((each, index) => (
        <li key={index}>
          <span className="mico-card mico-card--arriving">{each ? <CardFace figure={each} /> : <CardBack label="Carta fechada" />}</span>
        </li>
      ))}
    </CardGrid>
  );
}

function MyHand({ view, playerId, onShuffle }: { view: MicoView; playerId: string; onShuffle: (() => void) | null }) {
  const me = view.people.find(({ id }) => id === playerId) as MicoPerson;
  if (view.hand.length === 0) {
    return (
      <section className="mico__hand">
        <p className="mico__note">{me.place ? `Você se salvou em ${me.place}º! Agora é só assistir.` : 'Você entrou no meio: assista e jogue na próxima rodada.'}</p>
      </section>
    );
  }
  const news = view.lastDraw?.by.id === playerId && !view.lastDraw.paired ? view.lastDraw.figure : null;
  return (
    <section className="mico__hand">
      <div className="mico__hand-top">
        <h2>
          Sua mão <small>{cardCount(view.hand.length)}</small>
        </h2>
        <button type="button" className="button button--quiet" disabled={!onShuffle || view.hand.length < 2} onClick={() => onShuffle?.()}>
          Embaralhar
        </button>
      </div>
      <CardGrid label="Sua mão" count={view.hand.length}>
        {view.hand.map((figure) => (
          <li key={figure}>
            <span className={`mico-card ${figure === news ? 'mico-card--new' : ''}`}>
              <CardFace figure={figure} />
            </span>
          </li>
        ))}
      </CardGrid>
    </section>
  );
}

/** Ocupa o espaço que houver com as maiores cartas que couberem, sem rolar. */
function CardGrid({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const rows = count <= 5 ? 1 : count <= 12 ? 2 : 3;
  const wideRows = count <= 7 ? 1 : count <= 14 ? 2 : 3;
  const style = { '--rows': rows, '--cols': Math.ceil(count / rows), '--wide-rows': wideRows, '--wide-cols': Math.ceil(count / wideRows) } as CSSProperties;
  return (
    <div className="card-grid">
      <ol className="card-grid__cards" aria-label={label} style={style}>
        {children}
      </ol>
    </div>
  );
}

const CardFace = ({ figure }: { figure: MicoFigure }) => <img className="mico-card__face" src={imageOf(figure)} alt={FIGURE_NAMES[figure]} draggable={false} />;

const CardBack = ({ label }: { label?: string }) => (
  <span className="mico-card__back" role={label ? 'img' : undefined} aria-label={label}>
    ?
  </span>
);

// ---------- Resultado ----------

function Result({ view, playerId, onNext }: { view: MicoView; playerId: string; onNext: (() => void) | null }) {
  const placed = view.people.filter(({ place }) => place !== null).sort((a, b) => a.place! - b.place!);
  const gain = (id: string) => view.scores.find((score) => score.playerId === id)?.turnPoints ?? 0;
  return (
    <div className="mico__result">
      <img className="mico__loser-card" src={imageOf(MICO_CARD)} alt="Mico" />
      <ol className="saved" aria-label="Quem se salvou">
        {placed.map(({ id, name, place }) => (
          <li key={id}>
            <span>{place}º</span>
            <span className="saved__name">{id === playerId ? 'Você' : name}</span>
            <strong>{signed(gain(id))}</strong>
          </li>
        ))}
      </ol>
      {onNext && (
        <button type="button" className="button" onClick={onNext}>
          {view.round < view.totalRounds ? 'Próxima rodada' : 'Ver o pódio'}
        </button>
      )}
    </div>
  );
}
