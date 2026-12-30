import {
  ANY_THEME,
  MAX_PLAYERS,
  RABISCO_ID,
  rabiscoActionSchema,
  rabiscoSettingsSchema,
  TEAMS,
  type RabiscoAction,
  type RabiscoSettings,
} from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { MIN_PER_TEAM, MIN_SOLO, RabiscoSession } from './session';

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
    const all = await persistence.words.listAll();
    const words = settings.theme === ANY_THEME ? all : all.filter(({ category }) => category === settings.theme);
    return new RabiscoSession({ players, settings, words, ctx });
  },
};
