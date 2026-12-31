import type { HistoryMatch, HistoryView, PlayerStats, Team } from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { joinNames } from '../games/common/scores';
import { useServerInfo } from './useServerInfo';

export const HISTORY_PATH = '/historico';

const TOP = 10;
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function History({ onBack }: { onBack(): void }) {
  const { info } = useServerInfo();
  const [history, setHistory] = useState<HistoryView | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gameId, setGameId] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    fetch('/api/history', { signal: abort.signal })
      .then((response) => (response.ok ? (response.json() as Promise<HistoryView>) : Promise.reject(new Error(String(response.status)))))
      .then(setHistory)
      .catch(() => !abort.signal.aborted && setFailed(true));
    return () => abort.abort();
  }, [attempt]);

  const gameName = (id: string) => info?.games.find((game) => game.id === id)?.name ?? id;
  const chosen = ({ gameId: id }: { gameId: string }) => !gameId || id === gameId;
  const matches = history?.matches.filter(chosen) ?? [];
  const stats = history?.stats.filter(chosen) ?? [];

  return (
    <main className="history">
      <header className="history__header">
        <h1>Histórico e recordes</h1>
        <button type="button" className="button button--quiet button--small" onClick={onBack}>
          Voltar
        </button>
      </header>

      {failed && (
        <section className="sheet" role="alert">
          <p>Não consegui abrir o histórico.</p>
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Tentar de novo
          </button>
        </section>
      )}
      {!history && !failed && <p role="status">Abrindo o histórico…</p>}
      {history && !history.durable && <p className="hint">Este computador guarda o histórico só até o GameFamily ser fechado.</p>}
      {history && history.stats.length === 0 && (
        <section className="sheet">
          <p>Nenhuma partida terminada ainda. Joguem uma até o pódio e ela aparece aqui.</p>
        </section>
      )}

      {history && history.stats.length > 0 && (
        <>
          <label className="field">
            <span>Jogo</span>
            <select value={gameId} onChange={(event) => setGameId(event.target.value)}>
              <option value="">Todos os jogos</option>
              {info?.games.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {stats.length === 0 ? (
            <section className="sheet">
              <p>Nenhuma partida terminada deste jogo.</p>
            </section>
          ) : (
            <>
              <Winners stats={stats} />
              <Records stats={stats} gameName={gameName} />
              {matches.length > 0 && <Matches matches={matches} gameName={gameName} />}
            </>
          )}
        </>
      )}
    </main>
  );
}

function Winners({ stats }: { stats: PlayerStats[] }) {
  const people = new Map<string, { key: string; name: string; wins: number; played: number }>();
  for (const { key, name, wins, played } of stats) {
    const person = people.get(key) ?? { key, name, wins: 0, played: 0 };
    people.set(key, { ...person, wins: person.wins + wins, played: person.played + played });
  }
  const top = [...people.values()].sort((a, b) => b.wins - a.wins || a.played - b.played || a.name.localeCompare(b.name, 'pt-BR')).slice(0, TOP);
  return (
    <section className="sheet" aria-labelledby="winners-title">
      <h2 id="winners-title">Quem mais venceu</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Nome</th>
            <th scope="col">Vitórias</th>
            <th scope="col">Partidas</th>
          </tr>
        </thead>
        <tbody>
          {top.map(({ key, name, wins, played }) => (
            <tr key={key}>
              <th scope="row">{name}</th>
              <td>{wins}</td>
              <td>{played}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Records({ stats, gameName }: { stats: PlayerStats[]; gameName(id: string): string }) {
  const records = [...new Set(stats.map(({ gameId }) => gameId))].flatMap((gameId) => {
    const entries = stats.filter((entry) => entry.gameId === gameId);
    const best = Math.max(0, ...entries.map((entry) => entry.best ?? 0));
    return best > 0 ? [{ gameId, best, names: entries.filter((entry) => entry.best === best).map(({ name }) => name) }] : [];
  });
  if (records.length === 0) return null;
  return (
    <section className="sheet" aria-labelledby="records-title">
      <h2 id="records-title">Maior pontuação em uma partida</h2>
      <dl className="history__records">
        {records.map(({ gameId, best, names }) => (
          <div key={gameId}>
            <dt>{gameName(gameId)}</dt>
            <dd>
              <strong>{best}</strong> · {joinNames(names)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const TEAMS: Team[] = ['A', 'B'];

function Matches({ matches, gameName }: { matches: HistoryMatch[]; gameName(id: string): string }) {
  return (
    <section className="sheet" aria-labelledby="matches-title">
      <h2 id="matches-title">Últimas partidas</h2>
      <ol>
        {matches.map(({ id, gameId, finishedAt, players, teamScores }) => {
          const winners = players.filter(({ won }) => won).map(({ name }) => name);
          return (
            <li key={id} className="history__match">
              <h3>{gameName(gameId)}</h3>
              <time dateTime={new Date(finishedAt).toISOString()}>{dateFormat.format(finishedAt)}</time>
              <p>
                <strong>{winners.length === 0 ? 'Sem vencedor' : `${winners.length === 1 ? 'Venceu' : 'Venceram'}: ${joinNames(winners)}`}</strong>
              </p>
              {teamScores ? (
                TEAMS.map((team) => (
                  <p key={team}>
                    Equipe {team}, {teamScores[team]}: {joinNames(players.filter((player) => player.team === team).map(({ name }) => name))}
                  </p>
                ))
              ) : (
                <p>{players.map(({ name, score }) => `${name} ${score}`).join(', ')}</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
