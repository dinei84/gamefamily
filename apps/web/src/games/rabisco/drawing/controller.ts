import type { DrawOp, RabiscoStream } from '@gamefamily/shared';
import { DrawBatcher } from './batcher';
import { DrawingModel } from './model';
import { PlayoutQueue } from './playout';
import { StrokeRenderer } from './renderer';

/** Movimento menor que isto (unidades lógicas, ~1 px no celular) não muda o traço e não é enviado. */
export const MIN_POINT_DISTANCE = 3;

interface Options {
  /** Agora, no relógio do servidor. */
  now(): number;
  send(turnId: number, ops: DrawOp[]): void;
}

/** Liga desenho, rede e tela. Vive fora do ciclo de render do React. */
export class DrawingController {
  readonly model = new DrawingModel();
  private readonly playout = new PlayoutQueue();
  private readonly batcher: DrawBatcher;
  private renderer: StrokeRenderer | null = null;
  private turnId = -1;
  private lastPoint: { x: number; y: number } | null = null;
  private frame = 0;

  constructor(private readonly options: Options) {
    this.batcher = new DrawBatcher((ops) => options.send(this.turnId, ops));
  }

  /** Conecta as telas e as mantém na resolução física do aparelho. Devolve a função que desconecta. */
  attach(base: HTMLCanvasElement, tip: HTMLCanvasElement): () => void {
    const resize = () => {
      const size = Math.max(1, Math.round(base.clientWidth * (window.devicePixelRatio || 1)));
      if (this.renderer && base.width === size) return;
      base.width = base.height = tip.width = tip.height = size;
      const baseContext = base.getContext('2d');
      const tipContext = tip.getContext('2d');
      this.renderer = baseContext && tipContext && new StrokeRenderer(baseContext, tipContext);
      this.render();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(base);
    return () => {
      observer.disconnect();
      this.renderer = null;
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.interruptStroke();
  }

  /** Turno novo, folha em branco. */
  setTurn(turnId: number): void {
    if (turnId === this.turnId) return;
    this.interruptStroke();
    this.playout.clear();
    this.model.reset();
    this.turnId = turnId;
    this.render();
  }

  // ---------- Quem assiste ----------
  receive(event: RabiscoStream): void {
    // Os traços podem chegar um instante antes de o React mostrar o turno novo.
    this.setTurn(event.turnId);
    if (event.type === 'sync') {
      // Vale também para o desenhista: a versão do servidor é a que todos estão vendo.
      this.interruptStroke();
      this.playout.clear();
      this.model.reset();
      this.model.apply(event.ops);
      this.render();
      return;
    }
    this.playout.enqueue(event.at, event.ops, this.options.now());
    this.frame ||= requestAnimationFrame(this.play);
  }

  private play = (): void => {
    const due = this.playout.takeDue(this.options.now());
    if (due.length > 0) {
      this.model.apply(due);
      this.render();
    }
    this.frame = this.playout.isEmpty ? 0 : requestAnimationFrame(this.play);
  };

  // ---------- Desenhista ----------
  beginStroke(color: number, width: number, x: number, y: number): void {
    this.lastPoint = { x, y };
    this.draw(['b', color, width, x, y]);
  }

  extendStroke(points: { x: number; y: number }[]): void {
    let changed = false;
    for (const { x, y } of points) {
      if (!this.lastPoint) return;
      if (Math.hypot(x - this.lastPoint.x, y - this.lastPoint.y) < MIN_POINT_DISTANCE) continue;
      this.lastPoint = { x, y };
      this.model.apply([['p', [x, y]]]);
      this.batcher.addPoint(x, y);
      changed = true;
    }
    if (changed) this.render();
  }

  endStroke(): void {
    this.lastPoint = null;
    this.batcher.flush();
  }

  undo(): void {
    this.edit(['u']);
  }

  clear(): void {
    this.edit(['c']);
  }

  private edit(op: DrawOp): void {
    this.lastPoint = null;
    if (this.model.strokes.length === 0) return;
    this.draw(op);
    this.batcher.flush();
  }

  /** Abandona o traço em andamento sem enviar o resto (conexão caiu, turno mudou). */
  interruptStroke(): void {
    this.lastPoint = null;
    this.batcher.discard();
  }

  private draw(op: DrawOp): void {
    this.model.apply([op]);
    this.batcher.push(op);
    this.render();
  }

  private render(): void {
    this.renderer?.render(this.model);
  }
}
