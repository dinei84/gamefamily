import { useEffect, useRef } from 'react';
import type { DrawingController } from './controller';
import { useDrawInput, type Tool } from './useDrawInput';
import './drawing.css';

interface Props {
  controller: DrawingController;
  /** Presente só para o desenhista. */
  tool?: Tool;
  /** O desenhista pode riscar agora? (falso sem conexão) */
  enabled?: boolean;
  label: string;
}

const NO_TOOL: Tool = { color: 0, width: 0 };

/** A folha de papel. O React só monta as telas; quem desenha é o controller. */
export function Board({ controller, tool, enabled = false, label }: Props) {
  const base = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLCanvasElement>(null);

  useEffect(() => controller.attach(base.current!, tip.current!), [controller]);
  useDrawInput(tip, controller, enabled && tool !== undefined, tool ?? NO_TOOL);

  return (
    <div className="board-area">
      <div className={`board ${tool ? 'board--drawing' : ''}`}>
        <canvas ref={base} role="img" aria-label={label} />
        <canvas ref={tip} aria-hidden="true" />
      </div>
    </div>
  );
}
