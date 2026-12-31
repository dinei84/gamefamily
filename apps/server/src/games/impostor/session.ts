import {
  CLUE_SECONDS,
  DISCUSSION_SECONDS,
  IMPOSTOR_ID,
  LAST_CHANCE_SECONDS,
  RESULT_SECONDS,
  SECRET_SECONDS,
  type ImpostorAction,
  type ImpostorOutcome,
  type ImpostorPerson,
  type ImpostorSettings,
  type ImpostorView,
} from '@gamefamily/shared';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import { shuffle } from '../../core/random';
import type { Word } from '../../persistence/types';
import { pickRandom } from '../rabisco/word-deck';
import { isRightGuess, mostVoted, pointsFor, type Ballot } from './rules';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_PLAYERS = 3;

interface ImpostorPlayer extends GamePlayer {
  score: number;
  roundPoints: number;
}

type Phase = ImpostorView['phase'];

export class ImpostorSession implements GameSession<ImpostorAction> {
  private players: ImpostorPlayer[];
  private readonly settings: ImpostorSettings;
  private readonly words: Word[];
  private readonly bank: string[];
  private readonly usedWords = new Set<string>();
  private phase: Phase = 'secret';
  /** Infinity = sem relógio: votação ou discussão pausada. */
  private deadline = 0;
  private stepId = 0;
  private round = 0;
  private word!: Word;
  private impostorId = '';
  /** Quem joga esta rodada, na ordem de falar. */
  private order: string[] = [];
  private seen = new Set<string>();
  /** Vezes de falar que faltam; a primeira é a atual. */
  private turns: { id: string; lap: number }[] = [];
  private ballot: Ballot = new Map();
  /** Congelado quando a votação termina, para sobreviver a quem sai. */
  private outcome: ImpostorOutcome | null = null;
  private restarted: ImpostorView['restarted'] = null;

  constructor({ players, settings, words, bank, ctx }: { players: GamePlayer[]; settings: ImpostorSettings; words: Word[]; bank: string[]; ctx: GameContext }) {
    if (words.length === 0) throw new Error('Nenhuma palavra cadastrada para o Impostor.');
    this.settings = settings;
    this.words = words;
    this.bank = bank;
    this.players = players.map(newPlayer);
    this.nextRound(ctx);
  }

  handle(event: GameEvent<ImpostorAction>, ctx: GameContext): GameEffect[] {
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

  viewFor(playerId: string, now: number): ImpostorView {
    const { phase, settings } = this;
    const role = !this.order.includes(playerId) ? 'watcher' : playerId === this.impostorId ? 'impostor' : 'innocent';
    const turn = phase === 'clues' ? this.turns[0] : undefined;
    return {
      gameId: IMPOSTOR_ID,
      phase,
      settings,
      round: this.round,
      totalRounds: settings.rounds,
      stepId: this.stepId,
      deadline: this.nextDeadline(),
      paused: phase === 'discussion' && this.deadline === Infinity,
      serverNow: now,
      theme: this.word.category,
      role,
      word: role === 'innocent' || phase === 'result' ? this.word.text : null,
      restarted: phase === 'secret' ? this.restarted : null,
      people: this.participants().map(({ id, name, connected }) => ({ id, name, connected })),
      speaker: turn ? this.personOf(turn.id) : null,
      lap: turn?.lap ?? 1,
      waitingFor: this.missing(),
      myVote: this.ballot.get(playerId) ?? null,
      outcome: phase === 'lastChance' || phase === 'result' ? this.outcome : null,
      scores: this.players.map(({ id, name, connected, score, roundPoints }) => ({
        playerId: id,
        name,
        connected,
        score,
        turnPoints: phase === 'finished' ? 0 : roundPoints,
      })),
    };
  }

  // ---------- Presença ----------

  private join(player: GamePlayer, ctx: GameContext): GameEffect[] {
    if (this.find(player.id)) return this.setConnected(player.id, player.connected, ctx);
    this.players.push(newPlayer(player));
    return VIEW;
  }

  private leave(playerId: string, ctx: GameContext): GameEffect[] {
    const leaver = this.find(playerId);
    if (!leaver) return NOTHING;
    const wasSpeaking = this.phase === 'clues' && this.turns[0]?.id === playerId;
    const played = this.order.includes(playerId);
    this.players = this.players.filter(({ id }) => id !== playerId);
    this.order = this.order.filter((id) => id !== playerId);
    this.turns = this.turns.filter(({ id }) => id !== playerId);
    if (this.players.length < MIN_PLAYERS) {
      this.phase = 'finished';
      return VIEW;
    }
    // Depois da votação a rodada já está decidida: sair não a anula.
    if (this.phase === 'result' || !played) return VIEW;
    const wasImpostor = playerId === this.impostorId;
    if (this.phase === 'lastChance') {
      if (wasImpostor) this.finishRound(ctx);
      return VIEW;
    }
    if (wasImpostor || this.order.length < MIN_PLAYERS) {
      this.deal(ctx);
      this.restarted = { name: leaver.name, wasImpostor };
      return VIEW;
    }
    this.ballot.delete(playerId);
    // Quem tinha votado nele escolhe de novo.
    for (const [voter, target] of this.ballot) if (target === playerId) this.ballot.delete(voter);
    if (wasSpeaking) this.startTurn(ctx);
    this.settle(ctx);
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    this.settle(ctx);
    return VIEW;
  }

  // ---------- Ações ----------

  private act({ playerId, action, fromHost }: Extract<GameEvent<ImpostorAction>, { type: 'action' }>, ctx: GameContext): GameEffect[] {
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (ctx.now >= this.deadline || action.stepId !== this.stepId || !this.find(playerId)) return NOTHING;
    if (action.type === 'pause') return fromHost ? this.pause() : NOTHING;
    if (action.type === 'next') return fromHost ? this.skip(ctx) : NOTHING;
    if (!this.order.includes(playerId)) return NOTHING;
    switch (action.type) {
      case 'seen':
        if (this.phase !== 'secret' || this.seen.has(playerId)) return NOTHING;
        this.seen.add(playerId);
        this.settle(ctx);
        return VIEW;
      case 'spoke':
        if (this.phase !== 'clues' || this.turns[0]?.id !== playerId) return NOTHING;
        this.advance(ctx);
        return VIEW;
      case 'vote':
        return this.vote(playerId, action.playerId, ctx);
      case 'guess':
        if (this.phase !== 'lastChance' || playerId !== this.impostorId) return NOTHING;
        this.outcome = { ...this.outcome!, guess: { text: action.text, correct: isRightGuess(action.text, this.word.text, this.bank) } };
        this.finishRound(ctx);
        return VIEW;
    }
  }

  private vote(voterId: string, targetId: string, ctx: GameContext): GameEffect[] {
    if (this.phase !== 'voting' || voterId === targetId || !this.order.includes(targetId) || this.ballot.get(voterId) === targetId) return NOTHING;
    this.ballot.set(voterId, targetId);
    this.settle(ctx);
    return VIEW;
  }

  private pause(): GameEffect[] {
    if (this.phase !== 'discussion' || this.deadline === Infinity) return NOTHING;
    this.deadline = Infinity;
    return VIEW;
  }

  private skip(ctx: GameContext): GameEffect[] {
    // A carta e a última chance são de quem joga: o anfitrião não as encurta.
    if (this.phase === 'secret' || this.phase === 'lastChance') return NOTHING;
    this.advance(ctx);
    return VIEW;
  }

  // ---------- Andamento ----------

  private advance(ctx: GameContext): void {
    switch (this.phase) {
      case 'secret':
        this.turns = Array.from({ length: this.settings.laps }, (_, lap) => this.order.map((id) => ({ id, lap: lap + 1 }))).flat();
        return this.startTurn(ctx);
      case 'clues':
        this.turns.shift();
        return this.startTurn(ctx);
      case 'discussion':
        return this.enter('voting', Infinity, ctx);
      case 'voting':
        return this.closeVoting(ctx);
      case 'lastChance':
        return this.finishRound(ctx);
      case 'result':
        if (this.round < this.settings.rounds) this.nextRound(ctx);
        else this.phase = 'finished';
    }
  }

  private nextRound(ctx: GameContext): void {
    this.round++;
    this.deal(ctx);
  }

  /** Palavra, impostor e ordem novos. */
  private deal(ctx: GameContext): void {
    this.word = this.drawWord(ctx.random);
    const present = this.players.filter(({ connected }) => connected);
    // Sorteio puro: com rodízio daria para deduzir quem é.
    this.impostorId = pickRandom(present.length > 0 ? present : this.players, ctx.random).id;
    this.order = shuffle(this.players.map(({ id }) => id), ctx.random);
    this.seen = new Set();
    this.turns = [];
    this.ballot = new Map();
    this.outcome = null;
    this.restarted = null;
    for (const player of this.players) player.roundPoints = 0;
    this.enter('secret', SECRET_SECONDS, ctx);
  }

  /** Começa a vez do primeiro da fila que esteja conectado; sem ninguém, vai à discussão. */
  private startTurn(ctx: GameContext): void {
    while (this.turns[0] && !this.find(this.turns[0].id)?.connected) this.turns.shift();
    if (this.turns.length > 0) this.enter('clues', CLUE_SECONDS, ctx);
    else this.enter('discussion', DISCUSSION_SECONDS, ctx);
  }

  /** Segue quando não falta ninguém conectado. Com todos fora do ar, espera alguém voltar. */
  private settle(ctx: GameContext): void {
    if (this.phase !== 'secret' && this.phase !== 'voting') return;
    if (this.missing().length === 0 && this.participants().some(({ connected }) => connected)) this.advance(ctx);
  }

  private closeVoting(ctx: GameContext): void {
    const caught = mostVoted(this.ballot) === this.impostorId;
    this.outcome = {
      impostor: this.personOf(this.impostorId),
      caught,
      votes: [...this.ballot].map(([voter, target]) => ({ voter: this.personOf(voter), target: this.personOf(target) })),
      guess: null,
    };
    if (caught) this.enter('lastChance', LAST_CHANCE_SECONDS, ctx);
    else this.finishRound(ctx);
  }

  private finishRound(ctx: GameContext): void {
    const { caught, guess } = this.outcome!;
    for (const player of this.participants()) {
      player.roundPoints = pointsFor(player.id, { impostorId: this.impostorId, ballot: this.ballot, caught, guessed: guess?.correct ?? false });
      player.score += player.roundPoints;
    }
    this.enter('result', RESULT_SECONDS, ctx);
  }

  private enter(phase: Phase, seconds: number, ctx: GameContext): void {
    this.phase = phase;
    this.deadline = ctx.now + seconds * 1000;
    this.stepId++;
  }

  // ---------- Apoio ----------

  /** Primeiro o tema, depois a palavra: tema com mais palavras não sai mais. Repete só quando não há inéditas. */
  private drawWord(random: () => number): Word {
    const fresh = this.words.filter(({ id }) => !this.usedWords.has(id));
    const pool = fresh.length > 0 ? fresh : this.words;
    const theme = pickRandom([...new Set(pool.map(({ category }) => category))], random);
    const word = pickRandom(pool.filter(({ category }) => category === theme), random);
    this.usedWords.add(word.id);
    return word;
  }

  private missing(): string[] {
    const done = this.phase === 'secret' ? this.seen : this.phase === 'voting' ? this.ballot : null;
    return done ? this.participants().filter(({ id, connected }) => connected && !done.has(id)).map(({ id }) => id) : [];
  }

  private participants(): ImpostorPlayer[] {
    return this.order.map((id) => this.find(id)!);
  }

  private personOf(playerId: string): ImpostorPerson {
    return { id: playerId, name: this.find(playerId)!.name };
  }

  private find(playerId: string): ImpostorPlayer | undefined {
    return this.players.find(({ id }) => id === playerId);
  }
}

const newPlayer = (player: GamePlayer): ImpostorPlayer => ({ ...player, score: 0, roundPoints: 0 });
