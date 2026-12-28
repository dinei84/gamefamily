import { Suspense, useEffect, useRef } from 'react';
import { games } from './games/registry';
import { useClient, useClientState } from './platform/ClientContext';
import { ErrorBoundary } from './platform/ErrorBoundary';
import { Home } from './platform/Home';
import { InviteCorner } from './platform/Invite';
import { Lobby } from './platform/Lobby';
import { Notices } from './platform/Notices';
import { Message } from './platform/ui';

export function App() {
  const { session } = useClientState();
  const code = session?.code;
  const previous = useRef(code);

  // O endereço acompanha a sala: dá para recarregar ou copiar da barra do navegador.
  useEffect(() => {
    if (code) window.history.replaceState(null, '', `/sala/${code}`);
    else if (previous.current) window.history.replaceState(null, '', '/');
    previous.current = code;
  }, [code]);

  return (
    <>
      <Notices />
      <Screen />
    </>
  );
}

function Screen() {
  const client = useClient();
  const { session, room, gameView, online, replaced } = useClientState();

  if (!session) return <Home />;

  if (replaced) {
    return (
      <Message title="Você continuou em outro lugar">
        <p>Esta sala está aberta em outra aba ou aparelho como {session.name}.</p>
        <button className="button" onClick={() => void client.resume(session)}>
          Jogar aqui
        </button>
        <button className="button button--quiet" onClick={() => client.abandon()}>
          Ir para o início
        </button>
      </Message>
    );
  }

  if (!room || room.code !== session.code) {
    return (
      <Message title={`Voltando para a sala ${session.code}…`}>
        <button className="button button--quiet" onClick={() => void client.leave()}>
          Desistir e ir para o início
        </button>
      </Message>
    );
  }

  if (room.status === 'lobby') return <Lobby room={room} playerId={session.playerId} />;

  const game = games[room.gameId ?? ''];
  if (!game) {
    return (
      <Message title="Jogo desconhecido">
        <p>Esta página está desatualizada. Recarregue para continuar.</p>
        <button className="button" onClick={() => window.location.reload()}>
          Recarregar
        </button>
      </Message>
    );
  }
  if (!gameView) return <Message title="Abrindo o jogo…" />;

  const { GameScreen } = game;
  const isHost = room.players.some((player) => player.id === session.playerId && player.isHost);
  return (
    <ErrorBoundary>
      <Suspense fallback={<Message title="Abrindo o jogo…" />}>
        <GameScreen
          view={gameView}
          room={room}
          playerId={session.playerId}
          online={online}
          now={client.clock.now}
          send={client.sendAction}
          onStream={client.onStream}
          onRestart={() => void client.startGame()}
          onBackToLobby={() => void client.stopGame()}
          onLeave={() => void client.leave()}
        />
      </Suspense>
      {isHost && <InviteCorner code={room.code} />}
    </ErrorBoundary>
  );
}
