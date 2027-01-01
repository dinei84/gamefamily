import {
  MICO_ANIMALS,
  MICO_AWAY_SECONDS,
  MICO_CARD,
  MICO_DEAL_SECONDS,
  MICO_DRAWN_SECONDS,
  MICO_ID,
  MICO_POINTS,
  MICO_TURN_SECONDS,
  micoPairsFor,
  type MicoAction,
  type MicoAnimal,
  type MicoDraw,
  type MicoFigure,
  type MicoPlayerRef,
  type MicoSettings,
  type MicoView,
} from '@gamefamily/shared';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import { shuffle } from '../../core/random';
import { nameKey } from '../../core/text';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_PLAYERS = 2;

const SECONDS = {
  deal: MICO_DEAL_SECONDS,
  turn: MICO_TURN_SECONDS,
  drawn: MICO_DRAWN_SECONDS,
};
type RunningPhase = keyof typeof SECONDS | 'result';

interface MicoPlayer extends GamePlayer {
  score: number;
  roundPoints: number;
  /** Nunca tem duas cartas iguais: par é baixado na hora. Vazia = salvo, ou fora da rodada. */
  hand: MicoFigure[];
  pairs: MicoAnimal[];
  place: number | null;
  /** Recebeu cartas nesta rodada. */
  inRound: boolean;
  /** Saiu da sala. Continua na lista para guardar os pontos e o lugar na ordem. */
  gone: boolean;
}

export class MicoSession implements GameSession<MicoAction> {
  /** Na ordem de jogar. */
  private players: MicoPlayer[];
  private readonly settings: MicoSettings;
  private phase: RunningPhase | 'finished' = 'deal';
  /** Fim da etapa com quem joga conectado. */
  private stepEnd = 0;
  /** Infinity = todos sem conexão: a partida espera alguém voltar. */
  private deadline = 0;
  /** Quando o anfitrião parou o relógio. */
  private pausedAt: number | null = null;
  private stepId = 0;
  private round = 0;
  private current!: MicoPlayer;
  private lastDraw: MicoDraw | null = null;
  private leaver: string | null = null;
  private loser: MicoPlayerRef | null = null;

  constructor({ players, settings, ctx }: { players: GamePlayer[]; settings: MicoSettings; ctx: GameContext }) {
    this.settings = settings;
    this.players = shuffle(players.map(newPlayer), ctx.random);
    this.nextRound(ctx);
  }

  handle(event: GameEvent<MicoAction>, ctx: GameContext): GameEffect[] {
    if (this.phase === 'finished') return NOTHING;
    switch (event.type) {
      case 'join':
        return this.join(event.player, ctx);
      case 'leave':
        return this.leave(event.playerId, ctx);
      case 'connection':
        return this.setConnected(event.playerId, event.connected, ctx);
      case 'timeout':
        if (this.pausedAt !== null || ctx.now < this.deadline) return NOTHING;
        if (this.players.some(({ connected }) => connected)) this.advance(ctx);
        else this.deadline = Infinity;
        return VIEW;
      case 'action':
        return this.act(event, ctx);
    }
  }

  nextDeadline(): number | null {
    return this.phase === 'finished' || this.pausedAt !== null || this.deadline === Infinity ? null : this.deadline;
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

  /** De cada mão alheia só sai a quantidade de cartas. */
  viewFor(playerId: string, now: number): MicoView {
    const { phase, lastDraw } = this;
    const knowsDraw = lastDraw && (lastDraw.paired || playerId === lastDraw.by.id || playerId === lastDraw.from.id);
    return {
      gameId: MICO_ID,
      phase,
      settings: this.settings,
      round: this.round,
      totalRounds: this.settings.rounds,
      stepId: this.stepId,
      deadline: this.nextDeadline(),
      paused: this.pausedAt !== null && phase !== 'finished',
      serverNow: now,
      turn: phase === 'turn' ? { by: this.current.id, from: this.target().id } : null,
      hand: this.find(playerId)?.hand ?? [],
      people: this.players
        .filter(({ gone }) => !gone)
        .map(({ id, name, connected, hand, pairs, place }) => ({ id, name, connected, cards: hand.length, pairs, place })),
      lastDraw: lastDraw && { ...lastDraw, figure: knowsDraw ? lastDraw.figure : null },
      leaver: this.leaver,
      loser: this.loser,
      scores: this.scored().map(({ id, name, connected, score, roundPoints }) => ({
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
    // Quem saiu e voltou com o mesmo nome retoma os pontos e o lugar; as cartas, só na próxima rodada.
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
    leaver.inRound = false;
    const cards = leaver.hand;
    leaver.hand = [];

    const present = this.players.filter(({ gone }) => !gone);
    if (present.length < MIN_PLAYERS && !(this.phase === 'result' && this.isLastRound())) {
      // Sem disputa: o pódio fica só com quem está na sala, e a partida não entra no histórico.
      this.players = present;
      this.phase = 'finished';
      return VIEW;
    }
    if (this.phase === 'result' || cards.length === 0) return VIEW;

    this.lastDraw = null;
    const holders = this.holders();
    if (holders.length <= 1) {
      // Receber as cartas daria o Mico ao último: quem abandona é que paga.
      this.loser = refOf(leaver);
      for (const holder of holders) holder.hand = [];
      this.saveEmptyHanded();
      this.enter('result', ctx);
      return VIEW;
    }
    this.leaver = leaver.name;
    const first = holders.indexOf(this.nextHolder(leaver)!);
    shuffle(cards, ctx.random).forEach((card, index) => this.give(holders[(first + index) % holders.length]!, card, ctx.random));
    this.saveEmptyHanded();
    if (this.phase === 'drawn') return VIEW;
    if (this.isRoundOver()) this.finishRound(ctx);
    else if (this.phase === 'turn') this.startTurn(this.current.hand.length > 0 ? this.current : this.nextHolder(this.current)!, ctx);
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    this.wake(ctx);
    if (player === this.current) this.setDeadline(ctx);
    return VIEW;
  }

  /** A etapa que ficou esperando recomeça com o tempo cheio. */
  private wake(ctx: GameContext): void {
    if (this.deadline === Infinity && this.phase !== 'finished') this.enter(this.phase, ctx);
  }

  // ---------- Ações ----------

  private act({ playerId, action, fromHost }: Extract<GameEvent<MicoAction>, { type: 'action' }>, ctx: GameContext): GameEffect[] {
    if (action.type === 'shuffle') {
      const player = this.find(playerId);
      if (!player || player.hand.length < 2 || this.phase === 'result') return NOTHING;
      player.hand = shuffle(player.hand, ctx.random);
      return VIEW;
    }
    if (action.type === 'pause') return fromHost ? this.pause(action.paused, ctx) : NOTHING;
    if (action.stepId !== this.stepId) return NOTHING;
    if (action.type === 'next') {
      if (!fromHost || this.phase !== 'result') return NOTHING;
      this.pausedAt = null;
      this.advance(ctx);
      return VIEW;
    }
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (this.pausedAt !== null || ctx.now >= this.deadline) return NOTHING;
    if (this.phase !== 'turn' || playerId !== this.current.id || action.card >= this.target().hand.length) return NOTHING;
    this.draw(action.card, false, ctx);
    return VIEW;
  }

  /** Ao retomar, a etapa tem o mesmo tempo que faltava. */
  private pause(paused: boolean, ctx: GameContext): GameEffect[] {
    if (paused === (this.pausedAt !== null)) return NOTHING;
    if (this.pausedAt === null) this.pausedAt = ctx.now;
    else {
      this.stepEnd += ctx.now - this.pausedAt;
      this.pausedAt = null;
      this.setDeadline(ctx);
    }
    return VIEW;
  }

  private draw(position: number, auto: boolean, ctx: GameContext): void {
    const from = this.target();
    const figure = from.hand[position]!;
    from.hand = from.hand.filter((_, index) => index !== position);
    const paired = this.give(this.current, figure, ctx.random);
    this.saveEmptyHanded();
    this.lastDraw = { by: refOf(this.current), from: refOf(from), figure, paired, auto };
    this.leaver = null;
    this.enter('drawn', ctx);
  }

  // ---------- Andamento ----------

  private advance(ctx: GameContext): void {
    switch (this.phase) {
      case 'deal':
        if (this.isRoundOver()) return this.finishRound(ctx);
        return this.startTurn(this.current.hand.length > 0 ? this.current : this.nextHolder(this.current)!, ctx);
      case 'turn':
        return this.draw(Math.floor(ctx.random() * this.target().hand.length), true, ctx);
      case 'drawn':
        if (this.isRoundOver()) return this.finishRound(ctx);
        return this.startTurn(this.nextHolder(this.current)!, ctx);
      case 'result':
        if (this.isLastRound()) this.phase = 'finished';
        else this.nextRound(ctx);
    }
  }

  private nextRound(ctx: GameContext): void {
    this.round++;
    this.lastDraw = this.leaver = this.loser = null;
    for (const player of this.players) Object.assign(player, { hand: [], pairs: [], place: null, roundPoints: 0, inRound: !player.gone });
    const present = this.players.filter(({ gone }) => !gone);
    // Cada rodada começa por uma pessoa; quem começa também recebe a primeira carta.
    const first = (this.round - 1) % present.length;
    this.current = present[first]!;
    const animals = shuffle([...MICO_ANIMALS], ctx.random).slice(0, micoPairsFor(present.length));
    shuffle<MicoFigure>([...animals, ...animals, MICO_CARD], ctx.random).forEach((card, index) =>
      this.give(present[(first + index) % present.length]!, card, ctx.random),
    );
    this.saveEmptyHanded();
    this.enter('deal', ctx);
  }

  private startTurn(player: MicoPlayer, ctx: GameContext): void {
    this.current = player;
    this.enter('turn', ctx);
  }

  private finishRound(ctx: GameContext): void {
    this.loser = refOf(this.holders()[0]!);
    this.enter('result', ctx);
  }

  private enter(phase: RunningPhase, ctx: GameContext): void {
    this.phase = phase;
    this.stepEnd = ctx.now + (phase === 'result' ? this.settings.breakSeconds : SECONDS[phase]) * 1000;
    // Alguém pode sair durante a pausa: a etapa nova espera com o tempo cheio.
    if (this.pausedAt !== null) this.pausedAt = ctx.now;
    this.stepId++;
    this.setDeadline(ctx);
  }

  /** Quem está na vez sem conexão tem só um instante para voltar. */
  private setDeadline(ctx: GameContext): void {
    const away = this.phase === 'turn' && !this.current.connected;
    this.deadline = away ? Math.min(this.stepEnd, ctx.now + MICO_AWAY_SECONDS * 1000) : this.stepEnd;
  }

  // ---------- Cartas ----------

  /** Baixa o par ou põe a carta num lugar qualquer da mão: no fim, todos saberiam qual é a nova. */
  private give(player: MicoPlayer, card: MicoFigure, random: () => number): boolean {
    if (card !== MICO_CARD && player.hand.includes(card)) {
      player.hand = player.hand.filter((other) => other !== card);
      player.pairs = [...player.pairs, card];
      return true;
    }
    const at = Math.floor(random() * (player.hand.length + 1));
    player.hand = [...player.hand.slice(0, at), card, ...player.hand.slice(at)];
    return false;
  }

  /** Quem ficou sem cartas na mesma jogada divide o lugar. */
  private saveEmptyHanded(): void {
    const place = this.players.filter((player) => player.place !== null).length + 1;
    for (const player of this.players) {
      if (!player.inRound || player.place !== null || player.hand.length > 0) continue;
      player.place = place;
      player.roundPoints = MICO_POINTS[Math.min(place, MICO_POINTS.length) - 1]!;
      player.score += player.roundPoints;
    }
  }

  private holders(): MicoPlayer[] {
    return this.players.filter(({ hand }) => hand.length > 0);
  }

  private nextHolder(player: MicoPlayer): MicoPlayer | undefined {
    const at = this.players.indexOf(player) + 1;
    return [...this.players.slice(at), ...this.players.slice(0, at)].find(({ hand }) => hand.length > 0);
  }

  private target(): MicoPlayer {
    return this.nextHolder(this.current)!;
  }

  /** Só um tem cartas: como os pares são baixados na hora, só pode ser o Mico. */
  private isRoundOver(): boolean {
    return this.holders().length <= 1;
  }

  private isLastRound(): boolean {
    return this.round >= this.settings.rounds;
  }

  // ---------- Apoio ----------

  /** Quem saiu só aparece no placar se fez algum ponto. */
  private scored(): MicoPlayer[] {
    return this.players.filter(({ gone, score }) => !gone || score > 0);
  }

  private find(playerId: string): MicoPlayer | undefined {
    return this.players.find(({ id, gone }) => id === playerId && !gone);
  }
}

const refOf = ({ id, name }: MicoPlayer): MicoPlayerRef => ({ id, name });
const newPlayer = (player: GamePlayer): MicoPlayer => ({ ...player, score: 0, roundPoints: 0, hand: [], pairs: [], place: null, inRound: false, gone: false });
