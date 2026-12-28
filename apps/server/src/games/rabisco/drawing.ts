import { MAX_POINTS_PER_OP, MAX_POINTS_PER_TURN, type DrawOp } from '@gamefamily/shared';

interface Stroke {
  begin: Extract<DrawOp, ['b', ...unknown[]]>;
  coords: number[];
}

const MAX_COORDS_PER_OP = MAX_POINTS_PER_OP * 2;

/** Histórico do desenho do turno; é a fonte da verdade para quem entra ou reconecta. */
export class Drawing {
  private strokes: Stroke[] = [];
  private open = false;
  private points = 0;

  /** Aplica as operações e devolve só as aceitas, que são as que devem ser retransmitidas. */
  apply(ops: DrawOp[]): DrawOp[] {
    return ops.filter((op) => this.applyOne(op));
  }

  toOps(): DrawOp[] {
    return this.strokes.flatMap(({ begin, coords }) => {
      const ops: DrawOp[] = [begin];
      for (let i = 0; i < coords.length; i += MAX_COORDS_PER_OP) ops.push(['p', coords.slice(i, i + MAX_COORDS_PER_OP)]);
      return ops;
    });
  }

  private applyOne(op: DrawOp): boolean {
    switch (op[0]) {
      case 'b':
        this.open = this.reserve(1);
        if (this.open) this.strokes.push({ begin: op, coords: [] });
        return this.open;
      case 'p': {
        const stroke = this.strokes.at(-1);
        if (!this.open || !stroke) return false;
        this.open = this.reserve(op[1].length / 2);
        if (this.open) stroke.coords.push(...op[1]);
        return this.open;
      }
      case 'u': {
        this.open = false;
        const removed = this.strokes.pop();
        if (removed) this.points -= 1 + removed.coords.length / 2;
        return removed !== undefined;
      }
      case 'c': {
        const hadStrokes = this.strokes.length > 0;
        this.strokes = [];
        this.open = false;
        this.points = 0;
        return hadStrokes;
      }
    }
  }

  private reserve(points: number): boolean {
    if (this.points + points > MAX_POINTS_PER_TURN) return false;
    this.points += points;
    return true;
  }
}
