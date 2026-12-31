import { Suspense, useEffect, useRef, useState } from 'react';
import { games } from './games/registry';
import { useClient, useClientState } from './platform/ClientContext';
import { ErrorBoundary } from './platform/ErrorBoundary';
import { History, HISTORY_PATH } from './platform/History';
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

/** Início ou histórico, conforme o endereço: o botão voltar do celular funciona. */
function Start() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const go = (next: string) => {
    window.history.pushState(null, '', next);
    window.scrollTo(0, 0);
    setPath(next);
  };
  return path === HISTORY_PATH ? <History onBack={() => go('/')} /> : <Home onOpenHistory={() => go(HISTORY_PATH)} />;
}

function Screen() {
  const client = useClient();
  const { session, room, gameView, online, replaced } = useClientState();

  if (!session) return <Start />;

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
