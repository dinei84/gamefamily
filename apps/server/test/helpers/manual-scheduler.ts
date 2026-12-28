import type { Scheduler } from '../../src/core/scheduler';

/** Relógio que só anda quando o teste manda; dispara os agendamentos na ordem certa. */
export class ManualScheduler implements Scheduler {
  private tasks: { at: number; run: () => void }[] = [];

  constructor(private current = 1_000_000) {}

  now = () => this.current;

  schedule(delayMs: number, run: () => void): () => void {
    const task = { at: this.current + Math.max(0, delayMs), run };
    this.tasks.push(task);
    return () => {
      this.tasks = this.tasks.filter((other) => other !== task);
    };
  }

  advance(ms: number): void {
    const end = this.current + ms;
    for (;;) {
      const next = this.tasks.filter(({ at }) => at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.tasks = this.tasks.filter((task) => task !== next);
      this.current = next.at;
      next.run();
    }
    this.current = end;
  }

  get pending(): number {
    return this.tasks.length;
  }
}
