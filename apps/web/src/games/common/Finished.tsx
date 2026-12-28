import { ConfirmButton } from '../../platform/ui';
import type { GameScreenProps } from '../types';
import { Podium } from './Podium';
import type { Scores } from './scores';

interface FinishedProps extends Pick<GameScreenProps, 'playerId' | 'onRestart' | 'onBackToLobby' | 'onLeave'> {
  scores: Scores;
  isHost: boolean;
}

export function Finished({ scores, playerId, isHost, onRestart, onBackToLobby, onLeave }: FinishedProps) {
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
              Voltar para a sala
            </button>
          </>
        ) : (
          <p role="status">O anfitrião decide se tem outra partida.</p>
        )}
        <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
          Sair
        </ConfirmButton>
      </div>
    </main>
  );
}
