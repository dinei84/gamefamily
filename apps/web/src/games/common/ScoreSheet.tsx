import { ConfirmButton, Sheet } from '../../platform/ui';
import type { GameScreenProps } from '../types';
import { Scoreboard } from './Scoreboard';
import type { Scores } from './scores';

interface ScoreSheetProps extends Pick<GameScreenProps, 'playerId' | 'onBackToLobby' | 'onLeave'> {
  scores: Scores;
  isHost: boolean;
  open: boolean;
  onClose(): void;
}

/** Placar completo e as saídas da partida, a um toque do troféu. */
export function ScoreSheet({ scores, playerId, isHost, open, onClose, onBackToLobby, onLeave }: ScoreSheetProps) {
  return (
    <Sheet open={open} title="Placar" onClose={onClose}>
      <Scoreboard view={scores} playerId={playerId} />
      <div className="dialog__actions">
        {isHost && (
          <ConfirmButton className="button button--quiet" question="Encerrar para todos?" onConfirm={onBackToLobby}>
            Encerrar partida
          </ConfirmButton>
        )}
        <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
          Sair da sala
        </ConfirmButton>
      </div>
    </Sheet>
  );
}
