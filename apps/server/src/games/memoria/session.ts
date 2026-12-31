import { MEMORIA_ID, memoriaFiguresOf, PEEK_SECONDS, type MemoriaAction, type MemoriaFigure, type MemoriaSettings, type MemoriaView } from '@gamefamily/shared';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import { shuffle } from '../../core/random';
import { nameKey } from '../../core/text';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_PLAYERS = 2;

interface MemoriaPlayer extends GamePlayer {
  score: number;
  /** Saiu da sala. Continua na lista para guardar os pontos e a posição na ordem. */
  gone: boolean;
}

interface Card {
  figure: MemoriaFigure;
  owner: MemoriaPlayer | null;
}

export class MemoriaSession implements GameSession<MemoriaAction> {
  /** Na ordem de jogar. */
  private players: MemoriaPlayer[];
  private readonly settings: MemoriaSettings;
  private readonly cards: Card[];
  private phase: MemoriaView['phase'] = 'turn';
  /** Infinity = todos sem conexão: a mesa espera alguém voltar. */
  private deadline = 0;
  private stepId = 0;
  private current: MemoriaPlayer;
  private flipped: number[] = [];
  private found: MemoriaFigure | null = null;

  constructor({ players, settings, ctx }: { players: GamePlayer[]; settings: MemoriaSettings; ctx: GameContext }) {
    this.settings = settings;
    this.players = shuffle(players.map(newPlayer), ctx.random);
    const figures = shuffle([...memoriaFiguresOf(settings.theme)], ctx.random).slice(0, settings.pairs);
    this.cards = shuffle([...figures, ...figures], ctx.random).map((figure) => ({ figure, owner: null }));
    // A vez começa por quem vem depois do último: o primeiro.
    this.current = this.players.at(-1)!;
    this.passTurn(ctx);
  }

  handle(event: GameEvent<MemoriaAction>, ctx: GameContext): GameEffect[] {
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
        if (this.isOver()) this.phase = 'finished';
        else this.passTurn(ctx);
        return VIEW;
      case 'action':
        return this.flip(event.playerId, event.action, ctx);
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
      ranking: this.scored()
        .sort((a, b) => b.score - a.score)
        .map(({ id, name, score }) => ({ playerId: id, name, team: null, score })),
      teamScores: null,
    };
  }

  /** Igual para todos: carta fechada não revela a figura a ninguém. */
  viewFor(_playerId: string, now: number): MemoriaView {
    const { id, name, connected } = this.current;
    return {
      gameId: MEMORIA_ID,
      phase: this.phase,
      settings: this.settings,
      stepId: this.stepId,
      deadline: this.nextDeadline(),
      serverNow: now,
      turn: { id, name, connected },
      cards: this.cards.map(({ figure, owner }, index) => ({
        figure: owner || this.flipped.includes(index) ? figure : null,
        owner: owner && { id: owner.id, name: owner.name },
      })),
      flipped: this.flipped,
      found: this.found,
      scores: this.scored().map((player) => ({
        playerId: player.id,
        name: player.name,
        connected: player.connected,
        score: player.score,
        turnPoints: 0,
      })),
    };
  }

  // ---------- Presença ----------

  private join(player: GamePlayer, ctx: GameContext): GameEffect[] {
    if (this.find(player.id)) return this.setConnected(player.id, player.connected, ctx);
    // Quem saiu e voltou com o mesmo nome retoma os pares e a posição.
    const before = this.players.find(({ gone, name }) => gone && nameKey(name) === nameKey(player.name));
    if (before) Object.assign(before, player, { gone: false });
    else this.players.push(newPlayer(player));
    this.wake(ctx);
    return VIEW;
  }

  private leave(playerId: string, ctx: GameContext): GameEffect[] {
    const leaver = this.find(playerId);
    if (!leaver) return NOTHING;
    leaver.gone = true;
    leaver.connected = false;
    const present = this.players.filter(({ gone }) => !gone);
    if (present.length < MIN_PLAYERS && !this.isOver()) {
      // Sem disputa: o pódio fica só com quem está na sala, e a partida não entra no histórico.
      this.players = present;
      this.flipped = [];
      this.phase = 'finished';
    } else if (leaver === this.current && this.phase === 'turn') this.passTurn(ctx);
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    this.wake(ctx);
    return VIEW;
  }

  private wake(ctx: GameContext): void {
    if (this.deadline === Infinity) this.passTurn(ctx);
  }

  // ---------- Andamento ----------

  private flip(playerId: string, { stepId, card: index }: MemoriaAction, ctx: GameContext): GameEffect[] {
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (this.phase !== 'turn' || ctx.now >= this.deadline || stepId !== this.stepId || playerId !== this.current.id) return NOTHING;
    const card = this.cards[index];
    if (!card || card.owner || this.flipped.includes(index)) return NOTHING;
    this.flipped = [...this.flipped, index];
    if (this.flipped.length === 1) return VIEW;

    const pair = this.flipped.map((position) => this.cards[position]!);
    if (pair[0]!.figure !== pair[1]!.figure) {
      this.found = null;
      this.enter('reveal', PEEK_SECONDS, ctx);
      return VIEW;
    }
    for (const matched of pair) matched.owner = this.current;
    this.current.score++;
    this.found = card.figure;
    if (this.isOver()) this.enter('reveal', PEEK_SECONDS, ctx);
    else this.startAttempt(ctx);
    return VIEW;
  }

  /** Vez do próximo que esteja conectado; se for só um, ele continua. */
  private passTurn(ctx: GameContext): void {
    const at = this.players.indexOf(this.current) + 1;
    const next = [...this.players.slice(at), ...this.players.slice(0, at)].find(({ connected, gone }) => connected && !gone);
    this.found = null;
    if (next) this.current = next;
    this.startAttempt(ctx);
    if (!next) this.deadline = Infinity;
  }

  private startAttempt(ctx: GameContext): void {
    this.flipped = [];
    this.enter('turn', this.settings.turnSeconds, ctx);
  }

  private enter(phase: MemoriaView['phase'], seconds: number, ctx: GameContext): void {
    this.phase = phase;
    this.deadline = ctx.now + seconds * 1000;
    this.stepId++;
  }

  // ---------- Apoio ----------

  private isOver(): boolean {
    return this.cards.every(({ owner }) => owner);
  }

  /** Quem saiu só aparece no placar se achou algum par. */
  private scored(): MemoriaPlayer[] {
    return this.players.filter(({ gone, score }) => !gone || score > 0);
  }

  private find(playerId: string): MemoriaPlayer | undefined {
    return this.players.find(({ id, gone }) => id === playerId && !gone);
  }
}

const newPlayer = (player: GamePlayer): MemoriaPlayer => ({ ...player, score: 0, gone: false });
