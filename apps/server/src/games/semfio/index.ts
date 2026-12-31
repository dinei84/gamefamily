import { MAX_PLAYERS, SEMFIO_ID, semfioActionSchema, semfioSettingsSchema, type SemfioAction, type SemfioSettings } from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { PHRASES } from './phrases';
import { MIN_PLAYERS, SemfioSession } from './session';

export const semfio: GameModule<SemfioSettings, SemfioAction> = {
  info: {
    id: SEMFIO_ID,
    name: 'Desenho sem fio',
    description: 'Uma frase passa de mão em mão, ora desenhada, ora descrita. No fim, todos veem no que deu.',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
  },
  settingsSchema: semfioSettingsSchema,
  actionSchema: semfioActionSchema,
  usesTeams: () => false,
  startBlockedReason: (players) =>
    players.filter(({ connected }) => connected).length < MIN_PLAYERS ? `São necessários pelo menos ${MIN_PLAYERS} jogadores.` : null,
  async createSession({ players, settings, ctx }) {
    return new SemfioSession({ players, settings, phrases: PHRASES, ctx });
  },
};
