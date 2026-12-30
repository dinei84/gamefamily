import {
  BASE_POINTS,
  CHOOSE_SECONDS,
  DRAWER_GRACE_SECONDS,
  LATE_START_SECONDS,
  latePenalty,
  MAX_LAG_COMPENSATION_MS,
  REVEAL_SECONDS,
  TEAMS,
  type DrawOp,
  type RabiscoAction,
  type RabiscoSettings,
  type RabiscoStream,
  type RabiscoView,
} from '@gamefamily/shared';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import type { Word } from '../../persistence/types';
import { DrawOrder } from './draw-order';
import { Drawing } from './drawing';
import { compareGuess } from './matching';
import { drawerPoints, guesserPoints } from './scoring';
import { roleOf, type RabiscoPlayer, type RabiscoState, type Turn } from './state';
import { buildView } from './view';
import { pickRandom, WordDeck } from './word-deck';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_SOLO = 2;
export const MIN_PER_TEAM = 2;

export class RabiscoSession implements GameSession<RabiscoAction> {
  private readonly state: RabiscoState;
  private readonly order: DrawOrder;
  private readonly deck: WordDeck;
  private nextGuessId = 1;

  constructor(input: { players: GamePlayer[]; settings: RabiscoSettings; words: Word[]; ctx: GameContext }) {
    const players = input.players.map((player) => ({ ...player, score: 0 }));
    this.order = new DrawOrder(input.settings.mode);
    this.deck = new WordDeck(input.words);
    this.order.startRound(players);
    this.state = {
      settings: input.settings,
      players,
      teamScores: { A: 0, B: 0 },
      round: 1,
      turn: this.createTurn(1, this.order.next(players)!, input.ctx),
      finished: false,
    };
  }

  handle(event: GameEvent<RabiscoAction>, ctx: GameContext): GameEffect[] {
    if (this.state.finished) return NOTHING;
    switch (event.type) {
      case 'join':
        return this.join(event.player, ctx);
      case 'leave':
        return this.leave(event.playerId, ctx);
      case 'connection':
        return this.setConnected(event.playerId, event.connected, ctx);
      case 'timeout':
        return this.timeout(ctx);
      case 'action':
        return this.act(event, ctx);
    }
  }

  nextDeadline(): number | null {
    if (this.state.finished) return null;
    return Math.min(this.state.turn.deadline, this.drawerGraceEnd());
  }

  viewFor(playerId: string, now: number): RabiscoView {
    return buildView(this.state, playerId, now);
  }

  syncFor(): RabiscoStream[] {
    if (this.state.finished) return [];
    const { id, drawing } = this.state.turn;
    return [{ type: 'sync', turnId: id, ops: drawing.toOps() }];
  }

  result() {
    const { finished, players, settings, teamScores } = this.state;
    if (!finished) return null;
    const inTeams = settings.mode === 'teams';
    return {
      ranking: [...players]
        .sort((a, b) => b.score - a.score)
        .map(({ id, name, team, score }) => ({ playerId: id, name, team: inTeams ? team : null, score })),
      teamScores: inTeams ? { ...teamScores } : null,
    };
  }

  // ---------- Presença ----------

  private join(player: GamePlayer, ctx: GameContext): GameEffect[] {
    if (this.findPlayer(player.id)) return this.setConnected(player.id, player.connected, ctx);
    this.state.players.push({ ...player, score: 0 });
    return VIEW;
  }

  private leave(playerId: string, ctx: GameContext): GameEffect[] {
    if (!this.findPlayer(playerId)) return NOTHING;
    const { turn } = this.state;
    this.state.players = this.state.players.filter(({ id }) => id !== playerId);

    if (!this.hasEnoughPlayers()) {
      if (turn.phase === 'drawing') this.settleDrawer(ctx.now);
      this.state.finished = true;
    } else if (playerId === turn.drawer.id) {
      if (turn.phase !== 'reveal') this.endTurn(ctx);
    } else {
      this.endTurnIfAllGuessed(ctx);
    }
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.findPlayer(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    if (playerId === this.state.turn.drawer.id) this.setDrawerConnected(connected, ctx.now);
    else this.endTurnIfAllGuessed(ctx);
    return VIEW;
  }

  private setDrawerConnected(connected: boolean, now: number): void {
    const { turn } = this.state;
    // O tempo sem conexão não conta como demora para começar.
    if (connected && turn.startBy !== null && turn.drawerAbsentSince !== null) {
      turn.startBy += now - Math.max(turn.drawerAbsentSince, turn.phaseStartedAt);
    }
    turn.drawerAbsentSince = connected ? null : now;
  }

  private hasEnoughPlayers(): boolean {
    const { players, settings } = this.state;
    if (settings.mode === 'solo') return players.length >= MIN_SOLO;
    return TEAMS.every((team) => players.filter((player) => player.team === team).length >= MIN_PER_TEAM);
  }

  // ---------- Ações ----------

  private act(
    { playerId, action, latencyMs, fromHost }: Extract<GameEvent<RabiscoAction>, { type: 'action' }>,
    ctx: GameContext,
  ): GameEffect[] {
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (ctx.now >= this.state.turn.deadline) return NOTHING;
    if (action.type === 'next') return fromHost ? this.skipReveal(action.turnId, ctx) : NOTHING;
    const role = roleOf(this.state, playerId);
    if (action.type === 'guess') {
      return role === 'guesser' ? this.guess(this.findPlayer(playerId)!, action, latencyMs, ctx) : NOTHING;
    }
    if (role !== 'drawer') return NOTHING;
    if (action.type === 'pick') return this.pick(action.index);
    return action.type === 'choose' ? this.choose(action.index, ctx) : this.draw(playerId, action, latencyMs, ctx);
  }

  private skipReveal(turnId: number, ctx: GameContext): GameEffect[] {
    const { turn } = this.state;
    if (turn.phase !== 'reveal' || turnId !== turn.id) return NOTHING;
    this.nextTurn(ctx);
    return VIEW;
  }

  private pick(index: number): GameEffect[] {
    const { turn } = this.state;
    if (turn.phase === 'choosing') turn.picked = turn.options[index] ?? turn.picked;
    return NOTHING;
  }

  private choose(index: number, ctx: GameContext): GameEffect[] {
    const word = this.state.turn.options[index];
    if (this.state.turn.phase !== 'choosing' || !word) return NOTHING;
    this.startDrawing(word, ctx);
    return VIEW;
  }

  private draw(playerId: string, action: { turnId: number; ops: DrawOp[] }, latencyMs: number, ctx: GameContext): GameEffect[] {
    const { turn } = this.state;
    if (turn.phase !== 'drawing' || action.turnId !== turn.id) return NOTHING;
    const ops = turn.drawing.apply(action.ops);
    if (ops.length === 0) return NOTHING;
    const payload: RabiscoStream = { type: 'draw', turnId: turn.id, at: ctx.now, ops };
    const stream: GameEffect = { type: 'stream', payload, except: playerId };
    if (turn.startBy === null || !ops.some(([op]) => op === 'b')) return [stream];
    this.chargeLateStart(sentAt(ctx.now, latencyMs));
    return [stream, ...VIEW];
  }

  private guess(
    player: RabiscoPlayer,
    action: { turnId: number; text: string },
    latencyMs: number,
    ctx: GameContext,
  ): GameEffect[] {
    const { turn, settings, teamScores } = this.state;
    if (turn.phase !== 'drawing' || action.turnId !== turn.id || !turn.word || turn.guessed.has(player.id)) return NOTHING;

    const result = compareGuess(action.text, turn.word.text);
    const id = this.nextGuessId++;
    const author = { id, playerId: player.id, name: player.name };
    turn.lastGuess.set(player.id, { id, result });

    if (result === 'wrong') turn.feed.push({ ...author, kind: 'guess', text: action.text });
    if (result === 'correct') {
      const guessedAt = Math.max(turn.phaseStartedAt, sentAt(ctx.now, latencyMs));
      const points = guesserPoints(BASE_POINTS[turn.word.difficulty], turn.deadline - guessedAt, settings.drawSeconds * 1000);
      turn.guessed.add(player.id);
      this.addPoints(player, points);
      turn.feed.push({ ...author, kind: 'correct', points });
      if (settings.mode === 'teams') {
        teamScores[player.team] += points;
        this.endTurn(ctx);
      } else {
        this.endTurnIfAllGuessed(ctx);
      }
    }
    return VIEW;
  }

  // ---------- Andamento ----------

  private timeout(ctx: GameContext): GameEffect[] {
    const { turn } = this.state;
    if (ctx.now >= this.drawerGraceEnd()) this.endTurn(ctx);
    else if (ctx.now < turn.deadline) return NOTHING;
    else if (turn.phase === 'choosing') this.startDrawing(turn.picked ?? pickRandom(turn.options, ctx.random), ctx);
    else if (turn.phase === 'drawing') this.endTurn(ctx);
    else this.nextTurn(ctx);
    return VIEW;
  }

  private drawerGraceEnd(): number {
    const { phase, drawerAbsentSince } = this.state.turn;
    if (phase === 'reveal' || drawerAbsentSince === null) return Infinity;
    return drawerAbsentSince + DRAWER_GRACE_SECONDS * 1000;
  }

  private startDrawing(word: Word, ctx: GameContext): void {
    this.deck.markDrawn(word);
    this.state.turn.word = word;
    this.enterPhase('drawing', this.state.settings.drawSeconds, ctx);
    this.state.turn.startBy = ctx.now + LATE_START_SECONDS * 1000;
  }

  private endTurnIfAllGuessed(ctx: GameContext): void {
    const { turn } = this.state;
    if (turn.phase === 'drawing' && turn.guessed.size > 0 && this.pendingGuessers() === 0) this.endTurn(ctx);
  }

  /** Sem palavra escolhida não há o que revelar: passa direto ao próximo turno. */
  private endTurn(ctx: GameContext): void {
    if (this.state.turn.phase === 'choosing') {
      this.nextTurn(ctx);
      return;
    }
    this.settleDrawer(ctx.now);
    this.enterPhase('reveal', REVEAL_SECONDS, ctx);
  }

  /** Cobra a demora de quem está começando agora, ou nem começou e a vez acabou. */
  private chargeLateStart(at: number): void {
    const { turn, settings, teamScores } = this.state;
    const drawer = this.findPlayer(turn.drawer.id);
    if (turn.startBy === null) return;
    const penalty = latePenalty(at - turn.startBy);
    turn.startBy = null;
    if (!drawer || penalty === 0) return;
    turn.latePenalty = penalty;
    this.addPoints(drawer, -penalty);
    if (settings.mode === 'teams') teamScores[drawer.team] -= penalty;
  }

  private settleDrawer(now: number): void {
    const { turn, settings } = this.state;
    this.chargeLateStart(turn.drawerAbsentSince ?? now);
    const drawer = this.findPlayer(turn.drawer.id);
    if (settings.mode !== 'solo' || !drawer || !turn.word || turn.guessed.size === 0) return;
    const correct = turn.guessed.size;
    this.addPoints(drawer, drawerPoints(BASE_POINTS[turn.word.difficulty], correct, correct + this.pendingGuessers()));
  }

  private nextTurn(ctx: GameContext): void {
    const { state } = this;
    let drawer = this.order.next(state.players);
    if (!drawer && state.round < state.settings.rounds) {
      state.round++;
      this.order.startRound(state.players);
      drawer = this.order.next(state.players);
    }
    if (drawer) state.turn = this.createTurn(state.turn.id + 1, drawer, ctx);
    else state.finished = true;
  }

  private createTurn(id: number, { id: drawerId, name, team, connected }: RabiscoPlayer, ctx: GameContext): Turn {
    return {
      id,
      phase: 'choosing',
      drawer: { id: drawerId, name, team },
      drawerAbsentSince: connected ? null : ctx.now,
      phaseStartedAt: ctx.now,
      deadline: ctx.now + CHOOSE_SECONDS * 1000,
      options: this.deck.offer(ctx.random),
      picked: null,
      word: null,
      drawing: new Drawing(),
      guessed: new Set(),
      points: new Map(),
      startBy: null,
      latePenalty: 0,
      lastGuess: new Map(),
      feed: [],
    };
  }

  private enterPhase(phase: Turn['phase'], seconds: number, ctx: GameContext): void {
    Object.assign(this.state.turn, { phase, phaseStartedAt: ctx.now, deadline: ctx.now + seconds * 1000 });
  }

  private pendingGuessers(): number {
    const { players, turn } = this.state;
    return players.filter(({ id, connected }) => connected && roleOf(this.state, id) === 'guesser' && !turn.guessed.has(id)).length;
  }

  private addPoints(player: RabiscoPlayer, points: number): void {
    player.score += points;
    const { points: gained } = this.state.turn;
    gained.set(player.id, (gained.get(player.id) ?? 0) + points);
  }

  private findPlayer(playerId: string): RabiscoPlayer | undefined {
    return this.state.players.find(({ id }) => id === playerId);
  }
}

/** Desconta a latência medida pelo servidor, até o limite. */
const sentAt = (now: number, latencyMs: number) => now - Math.min(Math.max(latencyMs, 0), MAX_LAG_COMPENSATION_MS);
