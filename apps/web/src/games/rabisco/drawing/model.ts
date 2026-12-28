import type { DrawOp } from '@gamefamily/shared';

export interface Stroke {
  color: number;
  width: number;
  /** x1, y1, x2, y2… em coordenadas lógicas. */
  points: number[];
}

/** O desenho como dados: a mesma sequência de operações produz o mesmo desenho em qualquer aparelho. */
export class DrawingModel {
  readonly strokes: Stroke[] = [];
  /** Muda quando o que já estava desenhado deixou de valer e é preciso redesenhar tudo. */
  revision = 0;
  /** Pontos avulsos só continuam o traço em andamento, nunca um anterior a um desfazer/limpar. */
  private open: Stroke | null = null;

  apply(ops: readonly DrawOp[]): void {
    for (const op of ops) {
      switch (op[0]) {
        case 'b':
          this.open = { color: op[1], width: op[2], points: [op[3], op[4]] };
          this.strokes.push(this.open);
          break;
        case 'p':
          if (this.open) for (const coord of op[1]) this.open.points.push(coord);
          break;
        case 'u':
          this.open = null;
          if (this.strokes.pop()) this.revision++;
          break;
        case 'c':
          this.reset();
      }
    }
  }

  reset(): void {
    this.open = null;
    if (this.strokes.length === 0) return;
    this.strokes.length = 0;
    this.revision++;
  }
}
