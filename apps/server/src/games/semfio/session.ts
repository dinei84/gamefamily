import {
  DESCRIBE_SECONDS,
  drawingKey,
  MAX_PAGES,
  PHRASE_SECONDS,
  SEMFIO_ID,
  VOTE_POINTS,
  type DrawOp,
  type SemfioAction,
  type SemfioPage,
  type SemfioSettings,
  type SemfioStream,
  type SemfioView,
} from '@gamefamily/shared';
import { shuffle } from '../../core/random';
import type { GameContext, GameEffect, GameEvent, GamePlayer, GameSession } from '../../core/game';
import { Drawing } from '../rabisco/drawing';

const VIEW: GameEffect[] = [{ type: 'view' }];
const NOTHING: GameEffect[] = [];

export const MIN_PLAYERS = 3;
/** Na apresentação os cadernos já estão prontos: basta alguém para ver com o anfitrião. */
const MIN_VIEWERS = 2;

interface SemfioPlayer extends GamePlayer {
  score: number;
  roundPoints: number;
}

type Phase = SemfioView['phase'];

interface Page {
  author: { id: string; name: string };
  kind: 'text' | 'drawing';
  text: string;
  /** Vazio em texto e em desenho que ninguém fez. */
  ops: DrawOp[];
  fromGame: boolean;
}

/** O que alguém está fazendo na etapa atual. */
interface Draft {
  text: string;
  /** A frase que o jogo sorteou; deixa de contar como sorteada se for alterada. */
  suggestion: string | null;
  drawing: Drawing;
  ready: boolean;
}

export class SemfioSession implements GameSession<SemfioAction> {
  private players: SemfioPlayer[];
  private readonly settings: SemfioSettings;
  private readonly phrases: string[];
  private freshPhrases: string[] = [];
  private phase: Phase = 'phrase';
  /** Infinity = sem relógio, da apresentação em diante. */
  private deadline = 0;
  private stepId = 0;
  private round = 0;
  /** Quem joga a rodada, em roda. Quem sai continua ocupando o lugar, para os cadernos não pularem ninguém. */
  private seats: { id: string; name: string }[] = [];
  /** books[i] foi aberto por seats[i]. */
  private books: Page[][] = [];
  private drafts = new Map<string, Draft>();
  private totalPages = 0;
  /** Página em criação ou a última mostrada. */
  private page = 0;
  /** Caderno em apresentação. */
  private book = 0;
  private votes = new Map<string, number>();

  constructor({ players, settings, phrases, ctx }: { players: GamePlayer[]; settings: SemfioSettings; phrases: string[]; ctx: GameContext }) {
    this.settings = settings;
    this.phrases = phrases;
    this.players = players.map(newPlayer);
    this.startRound(ctx);
  }

  handle(event: GameEvent<SemfioAction>, ctx: GameContext): GameEffect[] {
    if (this.phase === 'finished') return NOTHING;
    const step = this.stepId;
    const effects = this.dispatch(event, ctx);
    // Os desenhos vão antes da visão que os mostra.
    return this.stepId === step ? effects : [...this.newDrawings(), ...effects];
  }

  nextDeadline(): number | null {
    return this.phase === 'finished' || this.deadline === Infinity ? null : this.deadline;
  }

  syncFor(playerId: string): SemfioStream[] {
    const draft = this.drafts.get(playerId);
    const own: SemfioStream[] = this.phase === 'drawing' && draft ? [{ type: 'sync', turnId: this.stepId, ops: draft.drawing.toOps() }] : [];
    const given = this.phase === 'describing' ? this.givenStream(playerId) : null;
    const shown = this.isPresenting() ? this.shownPages().flatMap((_, page) => this.pageStream(this.book, page) ?? []) : [];
    return [...own, ...(given ? [given] : []), ...shown];
  }

  result() {
    if (this.phase !== 'finished') return null;
    return {
      ranking: [...this.players].sort((a, b) => b.score - a.score).map(({ id, name, score }) => ({ playerId: id, name, team: null, score })),
      teamScores: null,
    };
  }

  viewFor(playerId: string, now: number): SemfioView {
    const { phase, settings } = this;
    return {
      gameId: SEMFIO_ID,
      phase,
      settings,
      round: this.round,
      totalRounds: settings.rounds,
      stepId: this.stepId,
      deadline: this.nextDeadline(),
      serverNow: now,
      page: this.page,
      totalPages: this.totalPages,
      task: this.isCreating() ? this.taskFor(playerId) : null,
      waitingFor: this.missing().map(({ name }) => name),
      book: this.isPresenting() ? this.bookFor(playerId) : null,
      scores: this.players.map(({ id, name, connected, score, roundPoints }) => ({
        playerId: id,
        name,
        connected,
        score,
        turnPoints: phase === 'finished' ? 0 : roundPoints,
      })),
    };
  }

  // ---------- Eventos ----------

  private dispatch(event: GameEvent<SemfioAction>, ctx: GameContext): GameEffect[] {
    switch (event.type) {
      case 'join':
        if (this.find(event.player.id)) return this.setConnected(event.player.id, event.player.connected, ctx);
        this.players.push(newPlayer(event.player));
        return VIEW;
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

  private leave(playerId: string, ctx: GameContext): GameEffect[] {
    if (!this.find(playerId)) return NOTHING;
    this.players = this.players.filter(({ id }) => id !== playerId);
    this.votes.delete(playerId);
    if (this.players.length < (this.isCreating() ? MIN_PLAYERS : MIN_VIEWERS)) this.phase = 'finished';
    else this.settle(ctx);
    return VIEW;
  }

  private setConnected(playerId: string, connected: boolean, ctx: GameContext): GameEffect[] {
    const player = this.find(playerId);
    if (!player || player.connected === connected) return NOTHING;
    player.connected = connected;
    this.settle(ctx);
    return VIEW;
  }

  private act({ playerId, action, fromHost }: Extract<GameEvent<SemfioAction>, { type: 'action' }>, ctx: GameContext): GameEffect[] {
    // O prazo pode ter vencido um instante antes de o temporizador disparar.
    if (ctx.now >= this.deadline || action.stepId !== this.stepId || !this.find(playerId)) return NOTHING;
    if (action.type === 'next') {
      if (!fromHost || !this.isPresenting()) return NOTHING;
      this.advance(ctx);
      return VIEW;
    }
    if (action.type === 'vote') return this.vote(playerId, action.page, ctx);
    const draft = this.isCreating() ? this.drafts.get(playerId) : undefined;
    if (!draft) return NOTHING;
    if (action.type === 'ready') return this.setReady(draft, action.ready, ctx);
    if (draft.ready) return NOTHING;
    if (action.type === 'draw') {
      if (this.phase === 'drawing') draft.drawing.apply(action.ops);
      return NOTHING;
    }
    if (this.phase === 'drawing') return NOTHING;
    if (action.type === 'write') {
      draft.text = action.text;
      return NOTHING;
    }
    if (this.phase !== 'phrase') return NOTHING;
    draft.suggestion = draft.text = this.drawPhrase(ctx.random);
    return [this.streamTo(playerId, { type: 'suggestion', stepId: this.stepId, text: draft.text })];
  }

  private setReady(draft: Draft, ready: boolean, ctx: GameContext): GameEffect[] {
    if (draft.ready === ready) return NOTHING;
    if (ready && (this.phase === 'drawing' ? draft.drawing.toOps().length === 0 : draft.text.trim() === '')) return NOTHING;
    draft.ready = ready;
    this.settle(ctx);
    return VIEW;
  }

  private vote(playerId: string, page: number, ctx: GameContext): GameEffect[] {
    if (this.phase !== 'voting' || !this.votablePages(playerId).includes(page) || this.votes.get(playerId) === page) return NOTHING;
    this.votes.set(playerId, page);
    this.settle(ctx);
    return VIEW;
  }

  // ---------- Andamento ----------

  private advance(ctx: GameContext): void {
    switch (this.phase) {
      case 'phrase':
      case 'drawing':
      case 'describing':
        this.collectPages(ctx.random);
        if (this.page + 1 < this.totalPages) this.startPage(this.page + 1, ctx);
        else this.open(0);
        return;
      case 'showing':
        if (this.page + 1 < this.totalPages) this.show('showing', this.page + 1);
        else this.startVoting();
        return;
      case 'voting':
        return this.countVotes();
      case 'tally':
        if (this.book + 1 < this.books.length) this.open(this.book + 1);
        else if (this.round < this.settings.rounds && this.players.length >= MIN_PLAYERS) this.startRound(ctx);
        else this.phase = 'finished';
    }
  }

  private startRound(ctx: GameContext): void {
    this.round++;
    this.seats = shuffle(this.players.map(({ id, name }) => ({ id, name })), ctx.random);
    this.books = this.seats.map(() => []);
    this.totalPages = Math.min(MAX_PAGES, this.seats.length);
    this.book = 0;
    for (const player of this.players) player.roundPoints = 0;
    this.startPage(0, ctx);
  }

  private startPage(page: number, ctx: GameContext): void {
    this.page = page;
    this.drafts = new Map(this.seats.map(({ id }) => [id, { text: '', suggestion: null, drawing: new Drawing(), ready: false }]));
    this.phase = page === 0 ? 'phrase' : page % 2 === 1 ? 'drawing' : 'describing';
    const seconds = { phrase: PHRASE_SECONDS, drawing: this.settings.drawSeconds, describing: DESCRIBE_SECONDS }[this.phase];
    this.deadline = ctx.now + seconds * 1000;
    this.stepId++;
  }

  /** Vale o que estiver feito, pronto ou não. */
  private collectPages(random: () => number): void {
    this.books.forEach((book, index) => {
      const author = this.seats[(index + this.page) % this.seats.length]!;
      const draft = this.drafts.get(author.id)!;
      if (this.phase === 'drawing') {
        book.push({ author, kind: 'drawing', text: '', ops: draft.drawing.toOps(), fromGame: false });
        return;
      }
      const written = draft.text.trim();
      book.push({ author, kind: 'text', text: written || this.drawPhrase(random), ops: [], fromGame: !written || written === draft.suggestion });
    });
  }

  private open(book: number): void {
    this.book = book;
    this.votes = new Map();
    this.show('showing', 0);
  }

  private startVoting(): void {
    this.show('voting', this.page);
    // Caderno em que ninguém pode votar (só frases sorteadas e páginas em branco).
    if (this.voters().length === 0 && this.players.some(({ connected }) => connected)) this.countVotes();
  }

  private countVotes(): void {
    for (const page of this.votes.values()) {
      const author = this.find(this.books[this.book]![page]!.author.id);
      if (!author) continue;
      author.score += VOTE_POINTS;
      author.roundPoints += VOTE_POINTS;
    }
    this.show('tally', this.page);
  }

  private show(phase: Phase, page: number): void {
    this.phase = phase;
    this.page = page;
    this.deadline = Infinity;
    this.stepId++;
  }

  /** Segue quando não falta ninguém conectado. Com todos fora do ar, espera alguém voltar. */
  private settle(ctx: GameContext): void {
    if (!this.isCreating() && this.phase !== 'voting') return;
    if (this.missing().length === 0 && this.players.some(({ connected }) => connected)) this.advance(ctx);
  }

  // ---------- Cadernos ----------

  private taskFor(playerId: string): SemfioView['task'] {
    const draft = this.drafts.get(playerId);
    if (!draft) return null;
    const given = this.givenTo(playerId);
    return {
      given:
        given === null
          ? null
          : given.page.kind === 'text'
            ? { text: given.page.text }
            : { drawing: given.page.ops.length > 0 ? this.keyOf(given.book, this.page - 1) : null, author: given.page.author.name },
      text: draft.text,
      ready: draft.ready,
    };
  }

  /** A página anterior do caderno que está com este jogador: a única que ele pode ver. */
  private givenTo(playerId: string): { book: number; page: Page } | null {
    const seat = this.seats.findIndex(({ id }) => id === playerId);
    if (seat < 0 || this.page === 0) return null;
    const count = this.seats.length;
    const book = (((seat - this.page) % count) + count) % count;
    return { book, page: this.books[book]![this.page - 1]! };
  }

  private bookFor(playerId: string): SemfioView['book'] {
    const counted = [...this.votes.values()];
    return {
      index: this.book,
      count: this.books.length,
      owner: this.seats[this.book]!.name,
      pages: this.shownPages().map(
        ({ author, kind, text, ops, fromGame }, page): SemfioPage => ({
          author,
          kind,
          text: kind === 'text' ? text : null,
          drawing: ops.length > 0 ? this.keyOf(this.book, page) : null,
          fromGame,
          votes: this.phase === 'tally' ? counted.filter((voted) => voted === page).length : null,
        }),
      ),
      myVote: this.votes.get(playerId) ?? null,
      canVote: this.phase === 'voting' && this.votablePages(playerId).length > 0,
    };
  }

  private shownPages(): Page[] {
    return this.books[this.book]!.slice(0, this.page + 1);
  }

  /** Nem as próprias, nem frase sorteada, nem desenho em branco. */
  private votablePages(playerId: string): number[] {
    return this.books[this.book]!.flatMap(({ author, kind, ops, fromGame }, page) =>
      author.id === playerId || fromGame || (kind === 'drawing' && ops.length === 0) ? [] : [page],
    );
  }

  // ---------- Desenhos ----------

  /** O que cada um passa a poder ver na etapa que acaba de começar. */
  private newDrawings(): GameEffect[] {
    if (this.phase === 'describing') {
      return this.seats.flatMap(({ id }) => {
        const given = this.givenStream(id);
        return given ? [this.streamTo(id, given)] : [];
      });
    }
    const shown = this.phase === 'showing' ? this.pageStream(this.book, this.page) : null;
    return shown ? [{ type: 'stream', payload: shown }] : [];
  }

  private givenStream(playerId: string): SemfioStream | null {
    const given = this.givenTo(playerId);
    return given && this.pageStream(given.book, this.page - 1);
  }

  private pageStream(book: number, page: number): SemfioStream | null {
    const { ops } = this.books[book]![page]!;
    return ops.length > 0 ? { type: 'page', key: this.keyOf(book, page), ops } : null;
  }

  private keyOf(book: number, page: number): string {
    return drawingKey(this.round, book, page);
  }

  private streamTo(playerId: string, payload: SemfioStream): GameEffect {
    return { type: 'streamTo', playerId, payload };
  }

  // ---------- Apoio ----------

  private isCreating(): boolean {
    return this.phase === 'phrase' || this.phase === 'drawing' || this.phase === 'describing';
  }

  private isPresenting(): boolean {
    return this.phase === 'showing' || this.phase === 'voting' || this.phase === 'tally';
  }

  private voters(): SemfioPlayer[] {
    return this.players.filter(({ id, connected }) => connected && this.votablePages(id).length > 0);
  }

  /** Conectados que ainda seguram a etapa. */
  private missing(): SemfioPlayer[] {
    if (this.phase === 'voting') return this.voters().filter(({ id }) => !this.votes.has(id));
    if (!this.isCreating()) return [];
    return this.players.filter(({ id, connected }) => connected && this.drafts.get(id)?.ready === false);
  }

  private drawPhrase(random: () => number): string {
    if (this.freshPhrases.length === 0) this.freshPhrases = shuffle(this.phrases, random);
    return this.freshPhrases.pop()!;
  }

  private find(playerId: string): SemfioPlayer | undefined {
    return this.players.find(({ id }) => id === playerId);
  }
}

const newPlayer = (player: GamePlayer): SemfioPlayer => ({ ...player, score: 0, roundPoints: 0 });
