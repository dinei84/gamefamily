import { joinRoomSchema, ROOM_CODE_LENGTH, type PlayerSession, type Result } from '@gamefamily/shared';
import { useRef, useState, type FormEvent } from 'react';
import { games } from '../games/registry';
import { useClient, useClientState } from './ClientContext';
import { cleanCode, codeFromLocation } from './roomUrl';
import { loadDeviceSession, loadName } from './session';
import { Wordmark } from './ui';
import { useServerInfo } from './useServerInfo';

const NAME_MAX = joinRoomSchema.shape.name.maxLength ?? 16;

export function Home({ onOpenHistory }: { onOpenHistory(): void }) {
  const client = useClient();
  const { online } = useClientState();
  const { info, failed } = useServerInfo();
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState(() => codeFromLocation(window.location));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previous] = useState(loadDeviceSession);
  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  const enter = async (action: (name: string) => Promise<Result<PlayerSession>>) => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escreva seu nome para continuar.');
      nameField.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const result = await action(trimmed);
    setBusy(false);
    if (!result.ok) setError(result.error.message);
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    if (code.length !== ROOM_CODE_LENGTH) {
      setError(`O código da sala tem ${ROOM_CODE_LENGTH} letras ou números.`);
      codeField.current?.focus();
      return;
    }
    void enter((validName) => client.join(validName, code));
  };

  const available = info?.games.filter((game) => games[game.id]) ?? [];

  return (
    <main className="home">
      <header className="home__header">
        <h1>
          <Wordmark />
        </h1>
        <p>Cada um no seu celular, todo mundo no mesmo jogo.</p>
      </header>

      {previous && (
        <button className="home__return" onClick={() => void client.resume(previous)}>
          Voltar para a sala <strong>{previous.code}</strong> como <strong>{previous.name}</strong>
        </button>
      )}

      <form className="sheet home__join" onSubmit={join} noValidate>
        <label className="field">
          <span>Seu nome</span>
          <input
            ref={nameField}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="next"
          />
        </label>
        <div className="home__code">
          <label className="field">
            <span>Código da sala</span>
            <input
              ref={codeField}
              className="code-input"
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
            />
          </label>
          <button className="button" disabled={busy || !online}>
            Entrar
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {(failed || !online) && (
          <p className="hint" role="status">
            {failed ? 'Não consegui falar com o servidor. Tentando de novo…' : 'Conectando…'}
          </p>
        )}
      </form>

      <section className="home__games" aria-labelledby="games-title">
        <h2 id="games-title">Ou abra uma sala</h2>
        <button type="button" className="button button--blue" disabled={busy || !online} onClick={() => void enter((validName) => client.create(validName))}>
          Abrir sala
        </button>
        <p>Chame a família e escolham os jogos lá dentro, um depois do outro:</p>
        <ul>
          {available.map((game) => (
            <li key={game.id} className="game-card">
              <h3>{game.name}</h3>
              <p>{game.description}</p>
            </li>
          ))}
        </ul>
        <button type="button" className="button button--quiet" onClick={onOpenHistory}>
          Histórico e recordes
        </button>
      </section>
    </main>
  );
}
