import {
  MAX_PLAYERS,
  RABISCO_ID,
  rabiscoActionSchema,
  rabiscoSettingsSchema,
  TEAMS,
  type RabiscoAction,
  type RabiscoSettings,
} from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { RabiscoSession } from './session';

const MIN_SOLO = 2;
const MIN_PER_TEAM = 2;

export const rabisco: GameModule<RabiscoSettings, RabiscoAction> = {
  info: {
    id: RABISCO_ID,
    name: 'Rabisco',
    description: 'Um desenha no celular, os outros tentam adivinhar a palavra.',
    minPlayers: MIN_SOLO,
    maxPlayers: MAX_PLAYERS,
  },
  settingsSchema: rabiscoSettingsSchema,
  actionSchema: rabiscoActionSchema,
  usesTeams: (settings) => settings.mode === 'teams',
  startBlockedReason(players, settings) {
    const present = players.filter(({ connected }) => connected);
    if (settings.mode === 'solo') {
      return present.length < MIN_SOLO ? `São necessários pelo menos ${MIN_SOLO} jogadores.` : null;
    }
    const incomplete = TEAMS.some((team) => present.filter((player) => player.team === team).length < MIN_PER_TEAM);
    return incomplete ? `Cada equipe precisa de pelo menos ${MIN_PER_TEAM} jogadores.` : null;
  },
  async createSession({ players, settings, ctx, persistence }) {
    const words = await persistence.words.listAll();
    return new RabiscoSession({ players, settings, words, ctx });
  },
};
