import { MAX_PLAYERS, STOP_ID, stopActionSchema, stopSettingsSchema, type StopAction, type StopSettings } from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { MIN_PLAYERS, StopSession } from './session';

export const stop: GameModule<StopSettings, StopAction> = {
  info: {
    id: STOP_ID,
    name: 'Stop',
    description: 'Uma letra, várias categorias. Preencha tudo, grite STOP e conteste as respostas dos outros.',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
  },
  settingsSchema: stopSettingsSchema,
  actionSchema: stopActionSchema,
  usesTeams: () => false,
  startBlockedReason: (players) =>
    players.filter(({ connected }) => connected).length < MIN_PLAYERS ? `São necessários pelo menos ${MIN_PLAYERS} jogadores.` : null,
  async createSession({ players, settings, ctx }) {
    return new StopSession({ players, settings, ctx });
  },
};
