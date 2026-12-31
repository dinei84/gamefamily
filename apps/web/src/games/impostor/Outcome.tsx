import type { ImpostorAction, ImpostorView } from '@gamefamily/shared';
import { useState } from 'react';
import { joinNames, signed } from '../common/scores';

interface OutcomeProps {
  view: ImpostorView;
  outcome: NonNullable<ImpostorView['outcome']>;
  playerId: string;
  online: boolean;
  send(action: ImpostorAction): boolean;
  onNext: (() => void) | null;
}

/** Quem era o impostor, quem votou em quem e, se ele foi pego, a última chance. */
export function Outcome({ view, outcome, playerId, online, send, onNext }: OutcomeProps) {
  const { impostor, caught, guess } = outcome;
  const isImpostor = impostor.id === playerId;
  const waiting = view.phase === 'lastChance';
  return (
    <div className="impostor__body">
      <div className={`verdict ${caught ? 'verdict--caught' : 'verdict--escaped'}`} role="status">
        <h1>{isImpostor ? (caught ? 'Pegaram você!' : 'Você escapou!') : caught ? `Era ${impostor.name}!` : `${impostor.name} escapou!`}</h1>
        {!caught && <p>{isImpostor ? 'O impostor não foi o mais votado.' : 'Era o impostor, e não foi o mais votado.'}</p>}
        {!waiting && (
          <p>
            A palavra era <strong className="verdict__word">{view.word}</strong>
          </p>
        )}
        {!waiting && caught && (
          <p>{guess ? `Palpite: “${guess.text}”. ${guess.correct ? 'Acertou e roubou os pontos!' : 'Errou!'}` : 'Não deu palpite.'}</p>
        )}
      </div>
      {waiting && (isImpostor ? <LastGuess view={view} online={online} send={send} /> : <p className="impostor__note">{impostor.name} tem uma chance de acertar a palavra…</p>)}
      <Votes view={view} outcome={outcome} />
      {!waiting && onNext && (
        <div className="impostor__controls">
          <button type="button" className="button" disabled={!online} onClick={onNext}>
            {view.round < view.totalRounds ? 'Próxima rodada' : 'Ver o pódio'}
          </button>
        </div>
      )}
    </div>
  );
}

function LastGuess({ view, online, send }: Pick<OutcomeProps, 'view' | 'online' | 'send'>) {
  const [text, setText] = useState('');
  return (
    <form
      className="last-guess"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) send({ type: 'guess', stepId: view.stepId, text });
      }}
    >
      <label className="field">
        Qual era a palavra? Tema: {view.theme}
        <input value={text} maxLength={60} autoFocus autoComplete="off" autoCapitalize="none" enterKeyHint="send" onChange={(event) => setText(event.target.value)} />
      </label>
      <button className="button" disabled={!online || !text.trim()}>
        Dar o palpite
      </button>
      <p className="hint">Só vale um. Se acertar, você rouba os pontos.</p>
    </form>
  );
}

function Votes({ view, outcome }: Pick<OutcomeProps, 'view' | 'outcome'>) {
  const targets = [...new Map(outcome.votes.map(({ target }) => [target.id, target])).values()];
  const votersOf = (id: string) => outcome.votes.filter(({ target }) => target.id === id).map(({ voter }) => voter.name);
  const gains = view.scores.filter(({ turnPoints }) => turnPoints > 0);
  return (
    <>
      <section className="impostor__card">
        <h2>Votos</h2>
        {targets.length === 0 && <p>Ninguém votou.</p>}
        <ul className="tally" aria-label="Votos">
          {targets
            .sort((a, b) => votersOf(b.id).length - votersOf(a.id).length)
            .map(({ id, name }) => (
              <li key={id} className={id === outcome.impostor.id ? 'tally--impostor' : ''}>
                <strong>
                  {name} · {votersOf(id).length}
                </strong>
                <span>{joinNames(votersOf(id))}</span>
              </li>
            ))}
        </ul>
      </section>
      {view.phase === 'result' && (
        <section className="impostor__card">
          <h2>Pontos da rodada</h2>
          {gains.length === 0 ? (
            <p>Ninguém pontuou.</p>
          ) : (
            <ul className="gains" aria-label="Pontos da rodada">
              {gains.map(({ playerId, name, turnPoints }) => (
                <li key={playerId}>
                  {name} <strong>{signed(turnPoints)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
