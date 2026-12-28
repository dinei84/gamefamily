import { TEAMS, type GameInfo, type PlayerView, type RoomView, type Team } from '@gamefamily/shared';
import { games } from '../games/registry';
import { useClient } from './ClientContext';
import { Invite } from './Invite';
import { ConfirmButton } from './ui';
import { useServerInfo } from './useServerInfo';

export function Lobby({ room, playerId }: { room: RoomView; playerId: string }) {
  const client = useClient();
  const { info } = useServerInfo();
  const me = room.players.find((player) => player.id === playerId);
  const isHost = me?.isHost ?? false;
  const host = room.players.find((player) => player.isHost);
  const { gameId } = room;
  const gameInfo = info?.games.find((game) => game.id === gameId);
  const SettingsForm = gameId ? games[gameId]?.SettingsForm : undefined;
  const playable = info?.games.filter((game) => games[game.id]) ?? [];

  return (
    <main className="lobby">
      <Invite code={room.code} />

      <section className="sheet lobby__players" aria-labelledby="players-title">
        <h2 id="players-title">Quem está na sala ({room.players.length})</h2>
        {room.usesTeams ? (
          <Teams players={room.players} me={me} onChange={(team) => void client.setTeam(team)} />
        ) : (
          <PlayerList players={room.players} all={room.players} playerId={playerId} />
        )}
      </section>

      <section className="sheet lobby__settings" aria-labelledby="settings-title">
        <h2 id="settings-title">{isHost ? 'Escolha o jogo' : (gameInfo?.name ?? 'Próximo jogo')}</h2>
        {isHost && <GamePicker games={playable} selected={gameId} onPick={(id) => void client.configure({ gameId: id })} />}
        {!isHost && !gameId && <p>{host?.name ?? 'O anfitrião'} está escolhendo o jogo.</p>}
        {gameId && SettingsForm && (
          <SettingsForm
            settings={room.settings}
            editable={isHost}
            onChange={(settings) => void client.configure({ gameId, settings })}
          />
        )}
      </section>

      <footer className="lobby__actions">
        <p className="lobby__status" role="status">
          {!isHost && !gameId ? 'Aguarde a escolha do jogo.' : (room.startBlockedReason ?? (isHost ? 'Tudo pronto!' : `Esperando ${host?.name ?? 'o anfitrião'} começar.`))}
        </p>
        <div className="lobby__buttons">
          <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={() => void client.leave()}>
            Sair
          </ConfirmButton>
          {isHost && (
            <button className="button lobby__start" disabled={room.startBlockedReason !== null} onClick={() => void client.startGame()}>
              Começar partida
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}

function GamePicker({ games: options, selected, onPick }: { games: GameInfo[]; selected: string | null; onPick(gameId: string): void }) {
  return (
    <div className="game-picker" role="radiogroup" aria-label="Jogo">
      {options.map((game) => (
        <label key={game.id} className="game-option">
          <input type="radio" name="game" checked={game.id === selected} onChange={() => onPick(game.id)} aria-label={game.name} />
          <span>
            <strong>{game.name}</strong>
            {game.description}
          </span>
        </label>
      ))}
    </div>
  );
}

const AVATAR_COLORS = 6;

function PlayerList({ players, all, playerId }: { players: PlayerView[]; all: PlayerView[]; playerId: string | undefined }) {
  return (
    <ul className="players">
      {players.map((player) => (
        <li key={player.id} className={`player ${player.connected ? '' : 'player--away'}`}>
          <span className="player__mark" data-color={all.indexOf(player) % AVATAR_COLORS} aria-hidden="true">
            {[...player.name][0]?.toUpperCase()}
          </span>
          <span className="player__name">{player.name}</span>
          <span className="player__notes">
            {[player.id === playerId && 'você', player.isHost && 'anfitrião', !player.connected && 'sem conexão'].filter(Boolean).join(', ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Teams({ players, me, onChange }: { players: PlayerView[]; me: PlayerView | undefined; onChange(team: Team): void }) {
  return (
    <div className="teams">
      {TEAMS.map((team) => (
        <div key={team} className={`team team--${team}`}>
          <h3>Equipe {team}</h3>
          <PlayerList players={players.filter((player) => player.team === team)} all={players} playerId={me?.id} />
          {me && me.team !== team && (
            <button className="button button--quiet button--small" onClick={() => onChange(team)}>
              Ir para a equipe {team}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
