import {
  LETTER_SECONDS,
  REVIEW_SECONDS,
  ROUND_SCORE_SECONDS,
  startsWithLetter,
  STOP_ID,
  STOP_LETTERS,
  STOPPING_SECONDS,
  VOTE_SECONDS,
  type StopAction,
  type StopReviewAnswer,
  type StopSettings,
  type StopView,
} from '@gamefamily/shared';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import { pointsFor, statusOf, tally, type Tally, type Votes } from './judging';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_PLAYERS = 2;

interface StopPlayer extends GamePlayer {
  score: number;
  roundPoints: number;
}

type Phase = StopView['phase'];

interface JudgedAnswer {
  player: StopPlayer;
  text: string;
  status: StopReviewAnswer['status'];
  points: number;
  votes: Votes | undefined;
  tally: Tally | null;
}

export class StopSession implements GameSession<StopAction> {
  private players: StopPlayer[];
  private readonly settings: StopSettings;
  private readonly usedLetters = new Set<string>();
  private phase: Phase = 'letter';
  /** Infinity = conferência pausada. */
  private deadline = 0;
  private stepId = 0;
  private round = 0;
  private letter = '';
  private stoppedBy: { id: string; name: string } | null = null;
  /** Só quem estava na partida enquanto se escrevia. */
  private answers = new Map<string, string[]>();
  private category = 0;
  /** Contestações da categoria em conferência, por autor. */
  private contests = new Map<string, Votes>();

  constructor({ players, settings, ctx }: { players: GamePlayer[]; settings: StopSettings; ctx: GameContext }) {
    this.settings = settings;
    this.players = players.map(newPlayer);
    this.startRound(ctx);
  }

  handle(event: GameEvent<StopAction>, ctx: GameContext): GameEffect[] {
    if (this.phase === 'finished') return NOTHING;
    switch (event.type) {
      case 'join':
        return this.join(event.player);
      case 'leave':
        return this.leave(event.playerId);
      case 'connection':
        return this.setConnected(event.playerId, event.connected);
      case 'timeout':
        if (ctx.now < this.deadline) return NOTHING;
        this.advance(ctx);
        return VIEW;
      case 'action':
        return this.act(event, ctx);
    }
  }

  nextDeadline(): number | null {
    return this.phase === 'finished' || this.isPaused() ? null : this.deadline;
  }

  syncFor(): unknown[] {
    return [];
  }

  result() {
    if (this.phase !== 'finished') return null;
    return {
      ranking: [...this.players].sort((a, b) => b.score - a.score).map(({ id, name, score }) => ({ playerId: id, name, team: null, score })),
      teamScores: null,
    };
  }

  viewFor(playerId: string, now: number): StopView {
    const { phase, settings, round, stepId, letter } = this;
    const finished = phase === 'finished';
    return {
      gameId: STOP_ID,
      phase,
      settings,
      round,
      totalRounds: settings.rounds,
      stepId,
      letter,
      deadline: this.nextDeadline(),
      paused: this.isPaused(),
      serverNow: now,
      stoppedBy: this.stoppedBy,
      answers: this.isWriting() ? (this.answers.get(playerId) ?? null) : null,
      review: phase === 'review' ? this.reviewFor(playerId) : null,
      scores: this.players.map(({ id, name, connected, score, roundPoints }) => ({
        playerId: id,
        name,
        connected,
        score,
        turnPoints: finished ? 0 : roundPoints,
        filled: this.filledBy(id),
      })),
    };
  }

  // ---------- Presença ----------

  private join(player: GamePlayer): GameEffect[] {
    if (this.find(player.id)) return this.setConnected(player.id, player.connected);
    this.players.push(newPlayer(player));
    if (this.phase === 'letter' || this.isWriting()) this.answers.set(player.id, this.blankAnswers());
    return VIEW;
  }

  private leave(playerId: string): GameEffect[] {
    if (!this.find(playerId)) return NOTHING;
    this.players = this.players.filter(({ id }) => id !== playerId);
    this.answers.delete(playerId);
    this.contests.delete(playerId);
    if (this.players.length < MIN_PLAYERS) this.phase = 'finished';
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    return VIEW;
  }

  // ---------- Ações ----------

  private act({ playerId, action, fromHost }: Extract<GameEvent<StopAction>, { type: 'action' }>, ctx: GameContext): GameEffect[] {
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (ctx.now >= this.deadline || !this.find(playerId)) return NOTHING;
    if (action.type === 'pause') return fromHost ? this.pause(action.stepId) : NOTHING;
    if (action.type === 'next') return fromHost ? this.skip(action.stepId, ctx) : NOTHING;
    if (action.round !== this.round) return NOTHING;
    if (action.type === 'fill') return this.fill(playerId, action.category, action.text);
    if (action.type === 'stop') return this.callStop(playerId, ctx);
    return this.vote(playerId, action, ctx);
  }

  private fill(playerId: string, category: number, text: string): GameEffect[] {
    const mine = this.answers.get(playerId);
    if (!this.isWriting() || !mine || category >= mine.length) return NOTHING;
    const before = this.filledBy(playerId);
    mine[category] = text.trim();
    // Reenviar a todos só quando o andamento muda, não a cada tecla.
    return this.filledBy(playerId) === before ? NOTHING : VIEW;
  }

  private callStop(playerId: string, ctx: GameContext): GameEffect[] {
    const mine = this.answers.get(playerId);
    if (this.phase !== 'writing' || !mine?.every((text) => startsWithLetter(text, this.letter))) return NOTHING;
    this.stoppedBy = { id: playerId, name: this.find(playerId)!.name };
    // Um STOP nos últimos segundos não pode dar mais tempo do que havia.
    const remaining = (this.deadline - ctx.now) / 1000;
    this.enter('stopping', Math.min(STOPPING_SECONDS, remaining), ctx);
    return VIEW;
  }

  private vote(
    voterId: string,
    { category, playerId: authorId, accept }: { category: number; playerId: string; accept: boolean },
    ctx: GameContext,
  ): GameEffect[] {
    if (this.phase !== 'review' || category !== this.category || voterId === authorId) return NOTHING;
    const text = this.answers.get(authorId)?.[category];
    if (text === undefined || statusOf(text, this.letter, false) !== 'valid') return NOTHING;
    let votes = this.contests.get(authorId);
    if (!votes) {
      if (accept) return NOTHING;
      votes = new Map();
      this.contests.set(authorId, votes);
      this.deadline = Math.max(this.deadline, ctx.now + VOTE_SECONDS * 1000);
    }
    if (votes.get(voterId) === accept) return NOTHING;
    votes.set(voterId, accept);
    return VIEW;
  }

  private pause(stepId: number): GameEffect[] {
    if (stepId !== this.stepId || this.phase !== 'review' || this.isPaused()) return NOTHING;
    this.deadline = Infinity;
    return VIEW;
  }

  private skip(stepId: number, ctx: GameContext): GameEffect[] {
    if (stepId !== this.stepId || (this.phase !== 'review' && this.phase !== 'score')) return NOTHING;
    // Na pausa não há prazo que encerre a votação: quem decide a hora de seguir é o anfitrião.
    if (this.phase === 'review' && !this.isPaused() && this.isVoting(this.judge())) return NOTHING;
    this.advance(ctx);
    return VIEW;
  }

  // ---------- Andamento ----------

  private advance(ctx: GameContext): void {
    if (this.phase === 'letter') this.enter('writing', this.settings.writeSeconds, ctx);
    else if (this.isWriting()) this.startReview(0, ctx);
    else if (this.phase === 'review') this.closeCategory(ctx);
    else this.startRound(ctx);
  }

  private startRound(ctx: GameContext): void {
    this.round++;
    this.letter = this.drawLetter(ctx.random);
    this.stoppedBy = null;
    this.answers = new Map(this.players.map(({ id }) => [id, this.blankAnswers()]));
    for (const player of this.players) player.roundPoints = 0;
    this.enter('letter', LETTER_SECONDS, ctx);
  }

  private startReview(category: number, ctx: GameContext): void {
    this.category = category;
    this.contests = new Map();
    this.enter('review', REVIEW_SECONDS, ctx);
  }

  private closeCategory(ctx: GameContext): void {
    for (const { player, points } of this.judge()) {
      player.score += points;
      player.roundPoints += points;
    }
    if (this.category + 1 < this.settings.categories.length) this.startReview(this.category + 1, ctx);
    else if (this.round < this.settings.rounds) this.enter('score', ROUND_SCORE_SECONDS, ctx);
    else this.phase = 'finished';
  }

  private enter(phase: Phase, seconds: number, ctx: GameContext): void {
    this.phase = phase;
    this.deadline = ctx.now + seconds * 1000;
    this.stepId++;
  }

  // ---------- Conferência ----------

  private judge(): JudgedAnswer[] {
    const judged = this.players.flatMap((player) => {
      const text = this.answers.get(player.id)?.[this.category];
      if (text === undefined) return [];
      const votes = this.contests.get(player.id);
      const voters = this.players.filter(({ id, connected }) => connected && id !== player.id).map(({ id }) => id);
      const result = votes ? tally(votes, voters) : null;
      return [{ player, text, votes, tally: result, status: statusOf(text, this.letter, result?.annulled ?? false) }];
    });
    const points = pointsFor(judged);
    return judged.map((answer, index) => ({ ...answer, points: points[index]! }));
  }

  private isVoting(judged: JudgedAnswer[]): boolean {
    return judged.some((answer) => answer.tally?.open);
  }

  private reviewFor(viewerId: string): NonNullable<StopView['review']> {
    const judged = this.judge();
    return {
      category: this.category,
      voting: this.isVoting(judged),
      answers: judged.map(({ player, text, status, points, votes, tally: result }) => ({
        playerId: player.id,
        name: player.name,
        text,
        status,
        points,
        contest: result && {
          against: result.against,
          inFavor: result.inFavor,
          needed: result.needed,
          voters: result.voters,
          myVote: votes!.get(viewerId) ?? null,
        },
      })),
    };
  }

  // ---------- Apoio ----------

  private isPaused(): boolean {
    return this.phase === 'review' && this.deadline === Infinity;
  }

  private isWriting(): boolean {
    return this.phase === 'writing' || this.phase === 'stopping';
  }

  private filledBy(playerId: string): number {
    return this.answers.get(playerId)?.filter((text) => startsWithLetter(text, this.letter)).length ?? 0;
  }

  private blankAnswers(): string[] {
    return this.settings.categories.map(() => '');
  }

  private drawLetter(random: () => number): string {
    const fresh = [...STOP_LETTERS].filter((letter) => !this.usedLetters.has(letter));
    const letter = fresh[Math.floor(random() * fresh.length)]!;
    this.usedLetters.add(letter);
    return letter;
  }

  private find(playerId: string): StopPlayer | undefined {
    return this.players.find(({ id }) => id === playerId);
  }
}

const newPlayer = (player: GamePlayer): StopPlayer => ({ ...player, score: 0, roundPoints: 0 });
