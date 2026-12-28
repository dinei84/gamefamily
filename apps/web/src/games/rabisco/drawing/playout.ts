import { DRAW_BATCH_MS, PLAYOUT_DELAY_MS, type DrawOp } from '@gamefamily/shared';

interface Batch {
  startAt: number;
  steps: DrawOp[];
  shown: number;
}

/**
 * Fila de exibição de quem assiste. Todos mostram o mesmo lote no mesmo instante do relógio do
 * servidor (`at + PLAYOUT_DELAY_MS`), com os pontos espalhados pelo intervalo em que foram desenhados.
 * O que já passou da hora sai imediatamente, então atraso nunca se acumula.
 */
export class PlayoutQueue {
  private queue: Batch[] = [];

  get isEmpty(): boolean {
    return this.queue.length === 0;
  }

  enqueue(at: number, ops: readonly DrawOp[], now: number): void {
    // Se o relógio ainda não sincronizou, nunca espera mais que a folga combinada.
    const startAt = Math.min(at, now) + PLAYOUT_DELAY_MS;
    const steps = ops.flatMap(splitIntoSteps);
    if (steps.length > 0) this.queue.push({ startAt, steps, shown: 0 });
  }

  /** Retira da fila tudo o que já deve estar na tela em `now`. */
  takeDue(now: number): DrawOp[] {
    const due: DrawOp[] = [];
    while (this.queue[0]) {
      const batch = this.queue[0];
      const next = this.queue[1];
      const target = next && next.startAt <= now ? batch.steps.length : dueSteps(batch, now);
      while (batch.shown < target) append(due, batch.steps[batch.shown++]!);
      if (batch.shown < batch.steps.length) break;
      this.queue.shift();
    }
    return due;
  }

  clear(): void {
    this.queue = [];
  }
}

function dueSteps({ startAt, steps }: Batch, now: number): number {
  if (now < startAt) return 0;
  return Math.min(steps.length, Math.floor(((now - startAt) / DRAW_BATCH_MS) * steps.length) + 1);
}

function splitIntoSteps(op: DrawOp): DrawOp[] {
  if (op[0] !== 'p') return [op];
  const steps: DrawOp[] = [];
  for (let i = 0; i + 1 < op[1].length; i += 2) steps.push(['p', [op[1][i]!, op[1][i + 1]!]]);
  return steps;
}

function append(ops: DrawOp[], step: DrawOp): void {
  const last = ops.at(-1);
  if (step[0] === 'p' && last?.[0] === 'p') last[1].push(...step[1]);
  else ops.push(step);
}
