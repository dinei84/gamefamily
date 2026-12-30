import { RABISCO_ID, type RabiscoView, type WordOption } from '@gamefamily/shared';
import type { Word } from '../../persistence/types';
import { roleOf, type RabiscoState } from './state';

const FEED_LIMIT = 50;

export function buildView(state: RabiscoState, playerId: string, now: number): RabiscoView {
  const { settings, turn, finished } = state;
  const role = roleOf(state, playerId);
  const word = finished ? null : turn.word;
  const knowsWord = role === 'drawer' || turn.phase === 'reveal';

  return {
    gameId: RABISCO_ID,
    phase: finished ? 'finished' : turn.phase,
    settings,
    turnId: turn.id,
    round: state.round,
    totalRounds: settings.rounds,
    drawer: finished ? null : turn.drawer,
    role,
    deadline: finished ? null : turn.deadline,
    serverNow: now,
    options: role === 'drawer' && turn.phase === 'choosing' ? turn.options.map(toOption) : null,
    word: word && knowsWord ? toOption(word) : null,
    mask: word && !knowsWord ? maskOf(word.text) : null,
    difficulty: word?.difficulty ?? null,
    category: word?.category ?? null,
    startBy: finished ? null : turn.startBy,
    latePenalty: finished ? 0 : turn.latePenalty,
    feed: turn.feed.slice(-FEED_LIMIT),
    lastGuess: turn.lastGuess.get(playerId) ?? null,
    scores: state.players.map((player) => ({
      playerId: player.id,
      name: player.name,
      team: player.team,
      connected: player.connected,
      score: player.score,
      turnPoints: finished ? 0 : (turn.points.get(player.id) ?? 0),
      guessed: !finished && turn.guessed.has(player.id),
    })),
    teamScores: settings.mode === 'teams' ? { ...state.teamScores } : null,
  };
}

const toOption = ({ text, difficulty, category }: Word): WordOption => ({ text, difficulty, category });

const maskOf = (text: string) => text.normalize('NFC').replace(/[\p{L}\p{N}]/gu, '_');
