import { MAX_MICO_PLAYERS, MICO_ID, micoActionSchema, micoSettingsSchema, type MicoAction, type MicoSettings } from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { MicoSession, MIN_PLAYERS } from './session';

export const mico: GameModule<MicoSettings, MicoAction> = {
  info: {
    id: MICO_ID,
    name: 'Mico',
    description: 'Puxe cartas do vizinho, forme pares e não termine com o mico na mão.',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_MICO_PLAYERS,
  },
  settingsSchema: micoSettingsSchema,
  actionSchema: micoActionSchema,
  usesTeams: () => false,
  startBlockedReason: (players) =>
    players.filter(({ connected }) => connected).length < MIN_PLAYERS ? `São necessários pelo menos ${MIN_PLAYERS} jogadores.` : null,
  createSession: async ({ players, settings, ctx }) => new MicoSession({ players, settings, ctx }),
};
