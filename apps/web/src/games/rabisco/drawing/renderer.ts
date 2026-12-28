import { CANVAS_SIZE, COLORS, WIDTHS } from '@gamefamily/shared';
import type { DrawingModel, Stroke } from './model';

type Context = CanvasRenderingContext2D;

/**
 * Desenha só o que é novo. O traço é uma curva que passa pelos pontos médios, então o último
 * pedaço muda quando chega o próximo ponto: ele fica numa segunda tela (`tip`), refeita a cada quadro,
 * enquanto o que é definitivo se acumula na tela principal (`base`).
 */
export class StrokeRenderer {
  private revision = -1;
  private strokeIndex = 0;
  /** Pontos do traço atual já definitivos na tela principal. */
  private settled = 0;

  constructor(
    private readonly base: Context,
    private readonly tip: Context,
  ) {
    for (const context of [base, tip]) {
      const scale = context.canvas.width / CANVAS_SIZE;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.lineCap = 'round';
      context.lineJoin = 'round';
    }
  }

  render(model: DrawingModel): void {
    if (model.revision !== this.revision) {
      this.revision = model.revision;
      this.strokeIndex = 0;
      this.settled = 0;
      this.base.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
    this.tip.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    for (let stroke = model.strokes[this.strokeIndex]; stroke; stroke = model.strokes[this.strokeIndex]) {
      this.settle(stroke);
      if (this.strokeIndex === model.strokes.length - 1) {
        drawTip(this.tip, stroke);
        return;
      }
      drawTip(this.base, stroke);
      this.strokeIndex++;
      this.settled = 0;
    }
  }

  private settle({ color, width, points }: Stroke): void {
    const last = points.length / 2 - 1;
    const first = Math.max(1, this.settled);
    if (first >= last) return;
    const context = this.base;
    const at = (i: number) => points[i]!;
    context.strokeStyle = COLORS[color]!;
    context.lineWidth = WIDTHS[width]!;
    context.beginPath();
    if (first === 1) context.moveTo(at(0), at(1));
    else context.moveTo(...middle(points, first - 1));
    for (let i = first; i < last; i++) context.quadraticCurveTo(at(i * 2), at(i * 2 + 1), ...middle(points, i));
    context.stroke();
    this.settled = last;
  }
}

/** Ponto médio entre os pontos i e i+1. */
function middle(points: number[], i: number): [number, number] {
  return [(points[i * 2]! + points[i * 2 + 2]!) / 2, (points[i * 2 + 1]! + points[i * 2 + 3]!) / 2];
}

/** O pedaço final do traço ou, se houve só um toque, um pingo. */
function drawTip(context: Context, { color, width, points }: Stroke): void {
  const count = points.length / 2;
  const x = points[points.length - 2]!;
  const y = points[points.length - 1]!;
  context.beginPath();
  if (count === 1) {
    context.fillStyle = COLORS[color]!;
    context.arc(x, y, WIDTHS[width]! / 2, 0, Math.PI * 2);
    context.fill();
    return;
  }
  context.strokeStyle = COLORS[color]!;
  context.lineWidth = WIDTHS[width]!;
  if (count === 2) context.moveTo(points[0]!, points[1]!);
  else context.moveTo(...middle(points, count - 2));
  context.lineTo(x, y);
  context.stroke();
}
