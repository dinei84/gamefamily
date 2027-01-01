import { ConfirmButton, Sheet } from '../../platform/ui';
import type { GameScreenProps } from '../types';
import { Scoreboard } from './Scoreboard';
import type { Scores } from './scores';

interface ScoreSheetProps extends Pick<GameScreenProps, 'playerId' | 'onLeave'> {
  scores: Scores;
  open: boolean;
  onClose(): void;
}

/** Placar completo e a saída da sala, a um toque do troféu. */
export function ScoreSheet({ scores, playerId, open, onClose, onLeave }: ScoreSheetProps) {
  return (
    <Sheet open={open} title="Placar" onClose={onClose}>
      <Scoreboard view={scores} playerId={playerId} />
      <div className="dialog__actions">
        <ConfirmButton className="button button--quiet" question="Sair mesmo?" onConfirm={onLeave}>
          Sair da sala
        </ConfirmButton>
      </div>
    </Sheet>
  );
}
