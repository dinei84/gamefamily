import type { Connection } from './connection';
import type { GameEffect, GameEvent, GameSession } from './game';
import type { Scheduler, Timers } from './scheduler';

export type MatchOutcome = NonNullable<ReturnType<GameSession['result']>>;

interface MatchDeps {
  session: GameSession;
  scheduler: Scheduler;
  random: () => number;
  timers: Timers;
  recipients: () => { id: string; connection: Connection }[];
  onFinished: (outcome: MatchOutcome) => void;
}

const WAKE_UP = 'match';

/** Conduz uma sessão de jogo: entrega eventos, distribui efeitos e a acorda na hora certa. */
export class Match {
  readonly startedAt: number;
  private finished = false;

  constructor(private readonly deps: MatchDeps) {
    this.startedAt = deps.scheduler.now();
  }

  begin(): void {
    for (const { id, connection } of this.deps.recipients()) this.sendStateTo(id, connection);
    this.settle();
  }

  handle(event: GameEvent<unknown>): void {
    if (this.finished) return;
    const { session, scheduler, random } = this.deps;
    const effects = session.handle(event, { now: scheduler.now(), random });
    this.settle();
    for (const effect of effects) this.deliver(effect);
  }

  sendStateTo(playerId: string, connection: Connection): void {
    const { session, scheduler } = this.deps;
    connection.sendView(session.viewFor(playerId, scheduler.now()));
    for (const event of session.syncFor(playerId)) connection.sendStream(event);
  }

  stop(): void {
    this.finished = true;
    this.deps.timers.clear(WAKE_UP);
  }

  private settle(): void {
    const { session, scheduler, timers, onFinished } = this.deps;
    const outcome = session.result();
    if (outcome) {
      this.stop();
      onFinished(outcome);
      return;
    }
    const deadline = session.nextDeadline();
    if (deadline === null) timers.clear(WAKE_UP);
    else timers.set(WAKE_UP, deadline - scheduler.now(), () => this.handle({ type: 'timeout' }));
  }

  private deliver(effect: GameEffect): void {
    const { session, scheduler, recipients } = this.deps;
    for (const { id, connection } of recipients()) {
      if (effect.type === 'view') connection.sendView(session.viewFor(id, scheduler.now()));
      else if (effect.type === 'stream' && id !== effect.except) connection.sendStream(effect.payload);
      else if (effect.type === 'streamTo' && id === effect.playerId) connection.sendStream(effect.payload);
    }
  }
}
