import { MAX_ANSWER_LENGTH, normalizeAnswer, startsWithLetter, STOP_CATEGORIES, type StopAction, type StopView } from '@gamefamily/shared';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface WritingProps {
  view: StopView;
  /** As respostas que o servidor já tem: valem ao abrir ou recarregar a tela. */
  answers: string[];
  online: boolean;
  send(action: StopAction): boolean;
}

export function Writing({ view, answers: saved, online, send }: WritingProps) {
  const { letter, round, settings, phase, stoppedBy } = view;
  // Daqui em diante vale o que está sendo digitado, não o eco do servidor.
  const [answers, setAnswers] = useState(saved);
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  const missing = answers.filter((text) => !startsWithLetter(text, letter)).length;

  // O que foi digitado sem conexão ainda não chegou ao servidor.
  const latest = useRef(answers);
  latest.current = answers;
  const wasOffline = useRef(!online);
  useEffect(() => {
    if (online && wasOffline.current) latest.current.forEach((text, category) => send({ type: 'fill', round, category, text }));
    wasOffline.current = !online;
  }, [online]);

  const write = (category: number, text: string) => {
    setAnswers((current) => current.map((other, index) => (index === category ? text : other)));
    send({ type: 'fill', round, category, text });
  };
  const goToNext = (event: KeyboardEvent, category: number) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    fields.current[category + 1]?.focus();
  };

  return (
    <>
      <ul className="live" aria-label="Andamento">
        {view.scores.map((entry) => (
          <li
            key={entry.playerId}
            className={`live__player ${entry.filled === settings.categories.length ? 'live__player--guessed' : ''} ${entry.connected ? '' : 'live__player--away'}`}
          >
            <span className="live__name">{entry.name}</span>{' '}
            <strong>
              {entry.filled}/{settings.categories.length}
            </strong>
          </li>
        ))}
      </ul>
      <div className="stop__body">
        <div className="stop__fields">
          {settings.categories.map((id, category) => {
            const text = answers[category] ?? '';
            const wrong = normalizeAnswer(text) !== '' && !startsWithLetter(text, letter);
            return (
              <label key={id} className={`stop__field ${wrong ? 'stop__field--wrong' : ''}`}>
                <span>{STOP_CATEGORIES[id]}</span>
                <input
                  ref={(field) => void (fields.current[category] = field)}
                  value={text}
                  onChange={(event) => write(category, event.target.value)}
                  onKeyDown={(event) => goToNext(event, category)}
                  maxLength={MAX_ANSWER_LENGTH}
                  placeholder={`${letter}…`}
                  aria-invalid={wrong}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                />
                {wrong && <small>Precisa começar com {letter}</small>}
              </label>
            );
          })}
        </div>
      </div>
      {phase === 'stopping' ? (
        <p className="stop__called" role="status">
          {stoppedBy?.name} pediu STOP! Termine a palavra.
        </p>
      ) : (
        <button type="button" className="button stop__button" disabled={missing > 0 || !online} onClick={() => send({ type: 'stop', round })}>
          {missing === 0 ? 'STOP!' : missing === 1 ? 'Falta 1' : `Faltam ${missing}`}
        </button>
      )}
    </>
  );
}
