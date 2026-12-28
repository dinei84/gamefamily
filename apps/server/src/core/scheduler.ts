export interface Scheduler {
  now(): number;
  /** Devolve a função que cancela o agendamento. */
  schedule(delayMs: number, task: () => void): () => void;
}

export const systemScheduler: Scheduler = {
  now: Date.now,
  schedule(delayMs, task) {
    const handle = setTimeout(task, Math.max(0, delayMs));
    return () => clearTimeout(handle);
  },
};

export type ErrorHandler = (error: unknown) => void;

/** Temporizadores nomeados: reagendar um nome substitui o anterior. */
export class Timers {
  private readonly active = new Map<string, () => void>();

  constructor(
    private readonly scheduler: Scheduler,
    private readonly onError: ErrorHandler,
  ) {}

  has(name: string): boolean {
    return this.active.has(name);
  }

  set(name: string, delayMs: number, task: () => void): void {
    this.clear(name);
    const cancel = this.scheduler.schedule(delayMs, () => {
      this.active.delete(name);
      try {
        task();
      } catch (error) {
        this.onError(error);
      }
    });
    this.active.set(name, cancel);
  }

  clear(name: string): void {
    this.active.get(name)?.();
    this.active.delete(name);
  }

  clearAll(): void {
    for (const name of [...this.active.keys()]) this.clear(name);
  }
}
