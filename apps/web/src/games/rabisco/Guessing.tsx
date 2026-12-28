import type { RabiscoFeedItem, RabiscoView } from '@gamefamily/shared';
import { useRef, useState, type FormEvent } from 'react';
import { SendIcon } from '../../platform/icons';

/** `onGuess` devolve false se não deu para enviar; nesse caso o texto fica no campo. */
export function GuessForm({ onGuess }: { onGuess(text: string): boolean }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const guess = text.trim();
    if (guess && onGuess(guess)) setText('');
    field.current?.focus(); // o teclado do celular continua aberto
  };

  return (
    <form className="guess" onSubmit={submit}>
      <input
        ref={field}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={60}
        aria-label="Seu palpite"
        placeholder="O que é isso?"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
      />
      {/* Sem isto, tocar no botão tira o foco do campo e fecha o teclado. */}
      <button className="button" aria-label="Enviar palpite" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
        <SendIcon />
      </button>
    </form>
  );
}

const FEEDBACK = {
  correct: 'Acertou!',
  close: 'Quase! Está muito perto.',
  wrong: 'Ainda não. Tente outra!',
} as const;

export function Feedback({ lastGuess }: { lastGuess: RabiscoView['lastGuess'] }) {
  return (
    <div className="feedback" role="status">
      {lastGuess && (
        <p key={lastGuess.id} className={`feedback__text feedback__text--${lastGuess.result}`}>
          {FEEDBACK[lastGuess.result]}
        </p>
      )}
    </div>
  );
}

export function Feed({ items, playerId }: { items: RabiscoFeedItem[]; playerId: string }) {
  return (
    <section className="feed" aria-label="Palpites">
      {items.length === 0 && <p className="hint">Os palpites aparecem aqui.</p>}
      {/* Do mais novo para o mais antigo, desenhados de baixo para cima: fica sempre preso ao último. */}
      <ul>
        {[...items].reverse().map((item) => (
          <li key={item.id} className={item.kind === 'correct' ? 'feed__correct' : ''}>
            <strong>{item.playerId === playerId ? 'Você' : item.name}</strong>{' '}
            {item.kind === 'correct' ? `acertou! +${item.points}` : item.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
