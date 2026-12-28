import { TEAMS, type PlayerView, type RoomView, type Team } from '@gamefamily/shared';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { games } from '../games/registry';
import { useClient } from './ClientContext';
import { copyText } from './clipboard';
import { CopyIcon } from './icons';
import { shareUrl } from './roomUrl';
import { ConfirmButton } from './ui';
import { useServerInfo } from './useServerInfo';

export function Lobby({ room, playerId }: { room: RoomView; playerId: string }) {
  const client = useClient();
  const { info } = useServerInfo();
  const me = room.players.find((player) => player.id === playerId);
  const isHost = me?.isHost ?? false;
  const host = room.players.find((player) => player.isHost);
  const gameInfo = info?.games.find((game) => game.id === room.gameId);
  const SettingsForm = games[room.gameId]?.SettingsForm;
  const playable = info?.games.filter((game) => games[game.id]) ?? [];

  return (
    <main className="lobby">
      <Invite code={room.code} lanUrls={info?.lanUrls ?? null} />

      <section className="sheet lobby__players" aria-labelledby="players-title">
        <h2 id="players-title">Quem está na sala ({room.players.length})</h2>
        {room.usesTeams ? (
          <Teams players={room.players} me={me} onChange={(team) => void client.setTeam(team)} />
        ) : (
          <PlayerList players={room.players} all={room.players} playerId={playerId} />
        )}
      </section>

      <section className="sheet lobby__settings" aria-labelledby="settings-title">
        <h2 id="settings-title">{gameInfo?.name ?? 'Jogo'}</h2>
        {isHost && playable.length > 1 && (
          <label className="field">
            <span>Trocar de jogo</span>
            <select value={room.gameId} onChange={(e) => void client.configure({ gameId: e.target.value, settings: {} })}>
              {playable.map((game) => (
                <option key={game.id} value={game.id}>
                  {game.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {SettingsForm && (
          <SettingsForm
            settings={room.settings}
            editable={isHost}
            onChange={(settings) => void client.configure({ gameId: room.gameId, settings })}
          />
        )}
      </section>

      <footer className="lobby__actions">
        <p className="lobby__status" role="status">
          {room.startBlockedReason ?? (isHost ? 'Tudo pronto!' : `Esperando ${host?.name ?? 'o anfitrião'} começar.`)}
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

function Invite({ code, lanUrls }: { code: string; lanUrls: string[] | null }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const url = shareUrl(code, window.location, lanUrls ?? [], import.meta.env.DEV);

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <section className="lobby__invite" aria-label="Convite">
      <div className="lobby__code">
        <h1>
          Sala <strong aria-label={[...code].join(' ')}>{code}</strong>
        </h1>
        {url && (
          <>
            <p className="lobby__url">{url.replace(/^http:\/\//, '')}</p>
            <button className="button button--quiet button--small" onClick={async () => setCopied(await copyText(url))}>
              <CopyIcon />
              <span aria-live="polite">{copied === null ? 'Copiar link' : copied ? 'Copiado!' : 'Copie o texto acima'}</span>
            </button>
          </>
        )}
        {!url && lanUrls && <p>Não encontrei o endereço desta máquina na rede. Confira se ela está no Wi-Fi.</p>}
      </div>
      {url && (
        <figure className="lobby__qr">
          <QRCodeSVG value={url} marginSize={2} title={`QR code para entrar na sala ${code}`} />
          <figcaption>Aponte a câmera, no mesmo Wi-Fi</figcaption>
        </figure>
      )}
    </section>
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
