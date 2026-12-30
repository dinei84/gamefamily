import {
  LETTER_SECONDS,
  REVIEW_SECONDS,
  ROUND_SCORE_SECONDS,
  startsWithLetter,
  STOP_ID,
  STOP_LETTERS,
  STOPPING_SECONDS,
  VOTE_RESULT_SECONDS,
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

interface Contest {
  votes: Votes;
  /** Preenchido quando a votação termina; daí em diante nada muda, nem se alguém cair ou voltar. */
  result: Tally | null;
}

interface JudgedAnswer {
  player: StopPlayer;
  text: string;
  status: StopReviewAnswer['status'];
  points: number;
  contest: Contest | undefined;
  tally: Tally | null;
}

export class StopSession implements GameSession<StopAction> {
  private players: StopPlayer[];
  private readonly settings: StopSettings;
  private readonly usedLetters = new Set<string>();
  private phase: Phase = 'letter';
  /** Infinity = relógio parado: conferência pausada ou votação aberta. */
  private deadline = 0;
  private paused = false;
  /** Quanto faltava da conferência quando a votação parou o relógio. */
  private remainingMs = 0;
  private stepId = 0;
  private round = 0;
  private letter = '';
  private stoppedBy: { id: string; name: string } | null = null;
  /** Só quem estava na partida enquanto se escrevia. */
  private answers = new Map<string, string[]>();
  private category = 0;
  /** Contestações da categoria em conferência, por autor. */
  private contests = new Map<string, Contest>();

  constructor({ players, settings, ctx }: { players: GamePlayer[]; settings: StopSettings; ctx: GameContext }) {
    this.settings = settings;
    this.players = players.map(newPlayer);
    this.startRound(ctx);
  }

  handle(event: GameEvent<StopAction>, ctx: GameContext): GameEffect[] {
    if (this.phase === 'finished') return NOTHING;
    switch (event.type) {
      case 'join':
        return this.join(event.player, ctx);
      case 'leave':
        return this.leave(event.playerId, ctx);
      case 'connection':
        return this.setConnected(event.playerId, event.connected, ctx);
      case 'timeout':
        if (ctx.now < this.deadline) return NOTHING;
        this.advance(ctx);
        return VIEW;
      case 'action':
        return this.act(event, ctx);
    }
  }

  nextDeadline(): number | null {
    return this.phase === 'finished' || this.deadline === Infinity ? null : this.deadline;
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
      paused: this.paused,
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

  private join(player: GamePlayer, ctx: GameContext): GameEffect[] {
    if (this.find(player.id)) return this.setConnected(player.id, player.connected, ctx);
    this.players.push(newPlayer(player));
    if (this.phase === 'letter' || this.isWriting()) this.answers.set(player.id, this.blankAnswers());
    return VIEW;
  }

  private leave(playerId: string, ctx: GameContext): GameEffect[] {
    if (!this.find(playerId)) return NOTHING;
    this.players = this.players.filter(({ id }) => id !== playerId);
    this.answers.delete(playerId);
    this.contests.delete(playerId);
    if (this.players.length < MIN_PLAYERS) this.phase = 'finished';
    this.settleVotes(ctx);
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    this.settleVotes(ctx);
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
    if (action.type === 'closeVote') return fromHost ? this.closeVote(action, ctx) : NOTHING;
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
    let contest = this.contests.get(authorId);
    if (!contest) {
      if (accept) return NOTHING;
      contest = { votes: new Map(), result: null };
      this.contests.set(authorId, contest);
      if (this.deadline !== Infinity) this.stopClock(ctx);
    }
    if (contest.result || contest.votes.get(voterId) === accept) return NOTHING;
    contest.votes.set(voterId, accept);
    this.settleVotes(ctx);
    return VIEW;
  }

  private closeVote({ category, playerId: authorId }: { category: number; playerId: string }, ctx: GameContext): GameEffect[] {
    const contest = this.contests.get(authorId);
    if (this.phase !== 'review' || category !== this.category || !contest || contest.result) return NOTHING;
    contest.result = tally(contest.votes, this.votersOf(authorId));
    this.settleVotes(ctx);
    return VIEW;
  }

  private pause(stepId: number): GameEffect[] {
    if (stepId !== this.stepId || this.phase !== 'review' || this.paused) return NOTHING;
    this.paused = true;
    this.deadline = Infinity;
    return VIEW;
  }

  private skip(stepId: number, ctx: GameContext): GameEffect[] {
    if (stepId !== this.stepId || (this.phase !== 'review' && this.phase !== 'score')) return NOTHING;
    if (this.phase === 'review' && this.isVoting()) return NOTHING;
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
    this.paused = false;
    this.deadline = ctx.now + seconds * 1000;
    this.stepId++;
  }

  // ---------- Conferência ----------

  private judge(): JudgedAnswer[] {
    const judged = this.players.flatMap((player) => {
      const text = this.answers.get(player.id)?.[this.category];
      if (text === undefined) return [];
      const contest = this.contests.get(player.id);
      const result = contest ? (contest.result ?? tally(contest.votes, this.votersOf(player.id))) : null;
      return [{ player, text, contest, tally: result, status: statusOf(text, this.letter, contest?.result?.annulled ?? false) }];
    });
    const points = pointsFor(judged);
    return judged.map((answer, index) => ({ ...answer, points: points[index]! }));
  }

  /** Quem está conectado, menos o autor. */
  private votersOf(authorId: string): string[] {
    return this.players.filter(({ id, connected }) => connected && id !== authorId).map(({ id }) => id);
  }

  private isVoting(): boolean {
    return [...this.contests.values()].some(({ result }) => !result);
  }

  private stopClock(ctx: GameContext): void {
    this.remainingMs = this.deadline - ctx.now;
    this.deadline = Infinity;
  }

  /** Encerra as votações em que todos já votaram e, sem nenhuma aberta, devolve o relógio. */
  private settleVotes(ctx: GameContext): void {
    if (this.phase !== 'review') return;
    for (const [authorId, contest] of this.contests) {
      if (contest.result) continue;
      const result = tally(contest.votes, this.votersOf(authorId));
      if (!result.open) contest.result = result;
    }
    if (this.deadline === Infinity && !this.paused && !this.isVoting()) {
      this.deadline = ctx.now + Math.max(this.remainingMs, VOTE_RESULT_SECONDS * 1000);
    }
  }

  private reviewFor(viewerId: string): NonNullable<StopView['review']> {
    return {
      category: this.category,
      voting: this.isVoting(),
      answers: this.judge().map(({ player, text, status, points, contest, tally: result }) => ({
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
          myVote: contest!.votes.get(viewerId) ?? null,
          closed: contest!.result !== null,
          waitingFor: contest!.result ? [] : this.votersOf(player.id).filter((id) => !contest!.votes.has(id)).map((id) => this.find(id)!.name),
        },
      })),
    };
  }

  // ---------- Apoio ----------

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
