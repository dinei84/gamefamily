import { MAX_PLAYERS, MEMORIA_ID, memoriaActionSchema, memoriaSettingsSchema, type MemoriaAction, type MemoriaSettings } from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { MemoriaSession, MIN_PLAYERS } from './session';

export const memoria: GameModule<MemoriaSettings, MemoriaAction> = {
  info: {
    id: MEMORIA_ID,
    name: 'Memória',
    description: 'Vire duas cartas por vez e ache os pares. Todo mundo vê a mesma mesa.',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
  },
  settingsSchema: memoriaSettingsSchema,
  actionSchema: memoriaActionSchema,
  usesTeams: () => false,
  startBlockedReason: (players) =>
    players.filter(({ connected }) => connected).length < MIN_PLAYERS ? `São necessários pelo menos ${MIN_PLAYERS} jogadores.` : null,
  createSession: async ({ players, settings, ctx }) => new MemoriaSession({ players, settings, ctx }),
};
