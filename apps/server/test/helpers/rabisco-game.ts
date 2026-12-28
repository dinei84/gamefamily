import {
  rabiscoSettingsSchema,
  type DrawOp,
  type RabiscoAction,
  type RabiscoSettings,
  type Team,
} from '@gamefamily/shared';
import type { GameEffect, GameEvent, GamePlayer } from '../../src/core/game';
import { RabiscoSession } from '../../src/games/rabisco/session';
import type { Word } from '../../src/persistence/types';
import { WORDS } from './fixtures';

export const player = (id: string, team: Team = 'A', connected = true): GamePlayer => ({ id, name: id.toUpperCase(), team, connected });

interface Options {
  players?: GamePlayer[];
  settings?: Partial<RabiscoSettings>;
  random?: () => number;
  words?: Word[];
}

/** Conduz o motor com relógio próprio, acordando-o nos prazos como a plataforma faria. */
export class RabiscoGame {
  now = 0;
  readonly random: () => number;
  readonly session: RabiscoSession;

  constructor({ players = [player('ana'), player('bia'), player('caio')], settings = {}, random = () => 0, words = WORDS }: Options = {}) {
    this.random = random;
    this.session = new RabiscoSession({
      players,
      settings: rabiscoSettingsSchema.parse({ drawSeconds: 60, ...settings }),
      words,
      ctx: { now: this.now, random },
    });
  }

  send(event: GameEvent<RabiscoAction>): GameEffect[] {
    return this.session.handle(event, { now: this.now, random: this.random });
  }

  wait(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      const deadline = this.session.nextDeadline();
      if (deadline === null || deadline > end) break;
      this.now = deadline;
      this.send({ type: 'timeout' });
    }
    this.now = end;
  }

  view(playerId = 'ana') {
    return this.session.viewFor(playerId, this.now);
  }

  get drawer(): string {
    return this.view().drawer!.id;
  }

  get word(): string {
    return this.view(this.drawer).word!.text;
  }

  act(playerId: string, action: RabiscoAction, latencyMs = 0, fromHost = false) {
    return this.send({ type: 'action', playerId, action, latencyMs, fromHost });
  }

  choose(index = 0) {
    return this.act(this.drawer, { type: 'choose', index });
  }

  draw(ops: DrawOp[], playerId = this.drawer, turnId = this.view().turnId) {
    return this.act(playerId, { type: 'draw', turnId, ops });
  }

  guess(playerId: string, text = this.word, { latencyMs = 0, turnId = this.view().turnId } = {}) {
    return this.act(playerId, { type: 'guess', turnId, text }, latencyMs);
  }

  leave(playerId: string) {
    return this.send({ type: 'leave', playerId });
  }

  setConnected(playerId: string, connected: boolean) {
    return this.send({ type: 'connection', playerId, connected });
  }

  scoreOf(playerId: string): number | undefined {
    return this.view().scores.find((score) => score.playerId === playerId)?.score;
  }

  syncedOps(): DrawOp[] {
    return this.session.syncFor().flatMap((event) => event.ops);
  }
}
