import { STOP_CATEGORIES, type StopAction, type StopReviewAnswer, type StopView } from '@gamefamily/shared';

interface ReviewProps {
  view: StopView;
  review: NonNullable<StopView['review']>;
  playerId: string;
  online: boolean;
  send(action: StopAction): boolean;
  /** Só o anfitrião pausa e passa adiante. */
  onPause: (() => void) | null;
  onNext: (() => void) | null;
}

export function Review({ view, review, playerId, online, send, onPause, onNext }: ReviewProps) {
  const { categories } = view.settings;
  const vote = (authorId: string, accept: boolean) =>
    send({ type: 'vote', round: view.round, category: review.category, playerId: authorId, accept });

  const closeVote = (authorId: string) => send({ type: 'closeVote', round: view.round, category: review.category, playerId: authorId });

  return (
    <div className="stop__body stop__review">
      <h1>
        {STOP_CATEGORIES[categories[review.category]!]}{' '}
        <small>
          {review.category + 1} de {categories.length}
        </small>
      </h1>
      <ul className="answers" aria-label="Respostas">
        {review.answers.map((answer) => (
          <li key={answer.playerId} className={`answer answer--${answer.status}`}>
            <div className="answer__main">
              <span className="answer__author">{answer.playerId === playerId ? 'Você' : answer.name}</span>
              <span className="answer__text">{answer.text || '—'}</span>
              {NOTES[answer.status] && <small>{NOTES[answer.status]}</small>}
            </div>
            <strong className="answer__points">{answer.points > 0 ? `+${answer.points}` : '0'}</strong>
            <Contest
              answer={answer}
              mine={answer.playerId === playerId}
              online={online}
              onVote={(accept) => vote(answer.playerId, accept)}
              onClose={onNext && (() => void closeVote(answer.playerId))}
            />
          </li>
        ))}
      </ul>
      {view.paused && (
        <p className="stop__discuss" role="status">
          Conferência pausada. Discutam à vontade: os votos continuam abertos.
        </p>
      )}
      {onNext && onPause && (
        <div className="stop__controls">
          {view.paused ? (
            <button type="button" className="button" disabled={!online || review.voting} onClick={onNext}>
              {review.voting ? (
                'Esperando os votos'
              ) : (
                <>
                  <span aria-hidden="true">▶</span> Play
                </>
              )}
            </button>
          ) : (
            <>
              <button type="button" className="button button--quiet" disabled={!online} onClick={onPause}>
                Pausar
              </button>
              <button type="button" className="button" disabled={!online || review.voting} onClick={onNext}>
                {review.voting ? 'Esperando os votos' : 'Continuar'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const NOTES: Record<StopReviewAnswer['status'], string> = {
  valid: '',
  annulled: '',
  wrongLetter: 'letra errada',
  empty: '',
};

interface ContestProps {
  answer: StopReviewAnswer;
  mine: boolean;
  online: boolean;
  onVote(accept: boolean): void;
  /** Só o anfitrião encerra sem esperar quem falta. */
  onClose: (() => void) | null;
}

function Contest({ answer, mine, online, onVote, onClose }: ContestProps) {
  const { contest, status } = answer;
  const author = mine ? 'sua resposta' : `a resposta de ${answer.name}`;
  if (!contest) {
    if (mine || status !== 'valid') return null;
    return (
      <button type="button" className="button button--quiet button--small answer__contest" disabled={!online} aria-label={`Contestar ${author}`} onClick={() => onVote(false)}>
        Contestar
      </button>
    );
  }
  if (contest.closed) {
    return (
      <div className="contest contest--closed" role="group" aria-label={`Votação sobre ${author}`}>
        <p role="status">
          <strong>Votação concluída:</strong> {status === 'annulled' ? 'palavra anulada' : 'a palavra vale'}
        </p>
        <p className="contest__result">
          {contest.inFavor} vale · {contest.against} não vale
        </p>
      </div>
    );
  }
  return (
    <div className="contest" role="group" aria-label={`Votação sobre ${author}`}>
      <p role="status">
        <strong>
          {contest.against} de {contest.needed}
        </strong>{' '}
        {contest.needed === 1 ? 'voto' : 'votos'} para anular
      </p>
      {mine ? (
        <p className="contest__mine">Sua palavra está em votação</p>
      ) : (
        <div className="contest__votes">
          <button type="button" className="vote vote--yes" aria-pressed={contest.myVote === true} disabled={!online} onClick={() => onVote(true)}>
            Vale {contest.inFavor > 0 && <span>{contest.inFavor}</span>}
          </button>
          <button type="button" className="vote vote--no" aria-pressed={contest.myVote === false} disabled={!online} onClick={() => onVote(false)}>
            Não vale {contest.against > 0 && <span>{contest.against}</span>}
          </button>
        </div>
      )}
      <div className="contest__waiting">
        <p>
          {contest.waitingFor.length === 1 ? 'Falta votar' : 'Faltam votar'}: {contest.waitingFor.join(', ')}
        </p>
        {onClose && (
          <button type="button" className="button button--quiet button--small" disabled={!online} aria-label={`Encerrar votação sobre ${author}`} onClick={onClose}>
            Encerrar votação
          </button>
        )}
      </div>
    </div>
  );
}
