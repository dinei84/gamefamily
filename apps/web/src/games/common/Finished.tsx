import { ConfirmButton } from '../../platform/ui';
import { InviteButton } from '../../platform/Invite';
import type { GameScreenProps } from '../types';
import { Podium } from './Podium';
import type { Scores } from './scores';

interface FinishedProps extends Pick<GameScreenProps, 'room' | 'playerId' | 'onRestart' | 'onBackToLobby' | 'onLeave'> {
  scores: Scores;
  isHost: boolean;
}

export function Finished({ scores, room, playerId, isHost, onRestart, onBackToLobby, onLeave }: FinishedProps) {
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
        <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
          Sair
        </ConfirmButton>
      </div>
    </main>
  );
}
