import {
  ANY_THEME,
  IMPOSTOR_ID,
  impostorActionSchema,
  impostorSettingsSchema,
  MAX_PLAYERS,
  type ImpostorAction,
  type ImpostorSettings,
} from '@gamefamily/shared';
import type { GameModule } from '../../core/game';
import { ImpostorSession, MIN_PLAYERS } from './session';

export const impostor: GameModule<ImpostorSettings, ImpostorAction> = {
  info: {
    id: IMPOSTOR_ID,
    name: 'Impostor',
    description: 'Todos sabem a palavra, menos um. Deem dicas em voz alta e descubram quem está blefando.',
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
  },
  settingsSchema: impostorSettingsSchema,
  actionSchema: impostorActionSchema,
  usesTeams: () => false,
  startBlockedReason: (players) =>
    players.filter(({ connected }) => connected).length < MIN_PLAYERS ? `São necessários pelo menos ${MIN_PLAYERS} jogadores.` : null,
  async createSession({ players, settings, ctx, persistence }) {
    const bank = await persistence.words.listAll();
    // Palavra difícil quase não rende dica.
    const words = bank.filter(({ category, difficulty }) => difficulty !== 'hard' && (settings.theme === ANY_THEME || category === settings.theme));
    return new ImpostorSession({ players, settings, words, bank: bank.map(({ text }) => text), ctx });
  },
};
