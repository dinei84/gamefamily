import { useEffect, useState } from 'react';
import { History } from '../../platform/History';
import { InviteButton } from '../../platform/Invite';
import { ConfirmButton } from '../../platform/ui';
import type { GameScreenProps } from '../types';
import { Podium } from './Podium';
import type { Scores } from './scores';

interface FinishedProps extends Pick<GameScreenProps, 'room' | 'playerId' | 'onRestart' | 'onBackToLobby' | 'onLeave'> {
  scores: Scores;
  isHost: boolean;
}

export function Finished({ scores, room, playerId, isHost, onRestart, onBackToLobby, onLeave }: FinishedProps) {
  const history = useHistoryScreen();
  if (history.open) return <History onBack={history.hide} />;
  return (
    <main className="finished">
      <Podium view={scores} playerId={playerId} />
      <div className="finished__actions">
        {isHost ? (
          <>
            <button className="button" onClick={onRestart}>
              Jogar de novo
            </button>
            <button className="button button--quiet" onClick={onBackToLobby}>
              Escolher outro jogo
            </button>
            <InviteButton code={room.code} label="Convidar" />
          </>
        ) : (
          <p role="status">O anfitrião escolhe o próximo jogo.</p>
        )}
        <button type="button" className="button button--quiet" onClick={history.show}>
          Histórico e recordes
        </button>
        <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
          Sair
        </ConfirmButton>
      </div>
    </main>
  );
}

/**
 * O histórico abre por cima do pódio, sem sair da sala: se outra partida começar, esta tela some.
 * A entrada extra na navegação faz o voltar do celular fechar o histórico, e não a sala.
 */
function useHistoryScreen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    window.scrollTo(0, 0);
    const hide = () => setOpen(false);
    window.addEventListener('popstate', hide);
    return () => window.removeEventListener('popstate', hide);
  }, [open]);
  const show = () => {
    window.history.pushState(null, '');
    setOpen(true);
  };
  return { open, show, hide: () => window.history.back() };
}
