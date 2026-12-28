import { CANVAS_SIZE } from '@gamefamily/shared';
import { useEffect, useRef, type RefObject } from 'react';
import type { DrawingController } from './controller';

export interface Tool {
  color: number;
  width: number;
}

const clamp = (value: number) => Math.min(CANVAS_SIZE, Math.max(0, Math.round(value)));

/** Traduz dedo, caneta ou mouse em traços. Só o primeiro ponteiro desenha; os demais são ignorados. */
export function useDrawInput(target: RefObject<HTMLCanvasElement | null>, controller: DrawingController, enabled: boolean, tool: Tool): void {
  const toolRef = useRef(tool);
  toolRef.current = tool;

  useEffect(() => {
    const canvas = target.current;
    if (!canvas || !enabled) return;
    let pointerId: number | null = null;
    let rect = canvas.getBoundingClientRect();

    const toLogical = (event: PointerEvent) => ({
      x: clamp(((event.clientX - rect.left) / rect.width) * CANVAS_SIZE),
      y: clamp(((event.clientY - rect.top) / rect.height) * CANVAS_SIZE),
    });

    const down = (event: PointerEvent) => {
      if (pointerId !== null || event.button !== 0) return;
      event.preventDefault();
      pointerId = event.pointerId;
      rect = canvas.getBoundingClientRect();
      canvas.setPointerCapture?.(event.pointerId);
      const { x, y } = toLogical(event);
      controller.beginStroke(toolRef.current.color, toolRef.current.width, x, y);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      // Só existe em contexto seguro em vários navegadores; na rede local cai no evento simples.
      const events = event.getCoalescedEvents?.() ?? [];
      controller.extendStroke((events.length > 0 ? events : [event]).map(toLogical));
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      controller.endStroke();
    };
    // iOS antigo rola a página mesmo com touch-action: none.
    const block = (event: Event) => event.preventDefault();

    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
    canvas.addEventListener('touchstart', block, { passive: false });
    canvas.addEventListener('touchmove', block, { passive: false });
    canvas.addEventListener('contextmenu', block);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('lostpointercapture', up);
      canvas.removeEventListener('touchstart', block);
      canvas.removeEventListener('touchmove', block);
      canvas.removeEventListener('contextmenu', block);
      controller.interruptStroke();
    };
  }, [target, controller, enabled]);
}
