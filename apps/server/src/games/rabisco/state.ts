import type { RabiscoFeedItem, RabiscoSettings, Team } from '@gamefamily/shared';
import type { GamePlayer } from '../../core/game';
import type { Word } from '../../persistence/types';
import type { Drawing } from './drawing';
import type { GuessResult } from './matching';

export interface RabiscoPlayer extends GamePlayer {
  score: number;
}

export interface Turn {
  id: number;
  phase: 'choosing' | 'drawing' | 'reveal';
  /** Cópia: continua legível se o desenhista sair da sala. */
  drawer: { id: string; name: string; team: Team };
  drawerAbsentSince: number | null;
  phaseStartedAt: number;
  deadline: number;
  options: Word[];
  /** Marcada pelo desenhista, ainda sem confirmar. */
  picked: Word | null;
  word: Word | null;
  drawing: Drawing;
  guessed: Set<string>;
  points: Map<string, number>;
  /** Primeiro traço ainda não feito: quando a demora passa a custar pontos. */
  startBy: number | null;
  latePenalty: number;
  lastGuess: Map<string, { id: number; result: GuessResult }>;
  feed: RabiscoFeedItem[];
}

export interface RabiscoState {
  settings: RabiscoSettings;
  players: RabiscoPlayer[];
  teamScores: Record<Team, number>;
  round: number;
  turn: Turn;
  finished: boolean;
}

export function roleOf(state: RabiscoState, playerId: string): 'drawer' | 'guesser' | 'watcher' {
  const player = state.players.find(({ id }) => id === playerId);
  const { drawer } = state.turn;
  if (state.finished || !player) return 'watcher';
  if (player.id === drawer.id) return 'drawer';
  return state.settings.mode === 'solo' || player.team === drawer.team ? 'guesser' : 'watcher';
}
