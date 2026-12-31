import type { DrawOp } from '@gamefamily/shared';
import { useEffect, useState } from 'react';
import { Board } from '../rabisco/drawing/Board';
import { DrawingController } from '../rabisco/drawing/controller';

/** Um desenho pronto, só para ver. */
export function Sketch({ ops, label }: { ops: DrawOp[] | undefined; label: string }) {
  const [controller] = useState(() => new DrawingController({ now: Date.now, send: () => {} }));
  useEffect(() => {
    controller.receive({ type: 'sync', turnId: 0, ops: ops ?? [] });
    return () => controller.dispose();
  }, [controller, ops]);
  return <Board controller={controller} label={label} />;
}
