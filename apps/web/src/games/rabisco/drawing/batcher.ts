import { DRAW_BATCH_MS, MAX_BATCH_OPS, MAX_POINTS_PER_OP, type DrawOp } from '@gamefamily/shared';

/** Junta as operações do desenhista e as envia em ordem, no máximo uma vez a cada DRAW_BATCH_MS. */
export class DrawBatcher {
  private pending: DrawOp[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly send: (ops: DrawOp[]) => void) {}

  push(op: DrawOp): void {
    this.pending.push(op);
    this.timer ??= setTimeout(() => this.flush(), DRAW_BATCH_MS);
  }

  addPoint(x: number, y: number): void {
    const last = this.pending.at(-1);
    if (last?.[0] === 'p' && last[1].length < MAX_POINTS_PER_OP * 2) last[1].push(x, y);
    else this.push(['p', [x, y]]);
  }

  flush(): void {
    const ops = this.pending;
    this.discard();
    for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) this.send(ops.slice(i, i + MAX_BATCH_OPS));
  }

  discard(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = [];
  }
}
