import { useEffect, useState } from 'react';
import './common.css';

const TICK_MS = 200;
/** Só o último quarto da fase, e nunca mais que isto, é "correria". */
const HURRY_SECONDS = 10;

/** Milissegundos até `deadline`, no relógio do servidor. */
export function useRemaining(deadline: number | null, now: () => number): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => tick((n) => n + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline === null ? 0 : Math.max(0, deadline - now());
}

/** O giz de cera se gasta conforme o tempo passa. */
export function Timer({ deadline, totalSeconds, now }: { deadline: number; totalSeconds: number; now(): number }) {
  const remaining = useRemaining(deadline, now);
  const seconds = Math.min(totalSeconds, Math.ceil(remaining / 1000));
  const fraction = Math.min(1, remaining / (totalSeconds * 1000));
  const hurry = seconds <= Math.min(HURRY_SECONDS, totalSeconds / 4);

  return (
    <div className={`timer ${hurry ? 'timer--hurry' : ''}`} role="timer" aria-label={`Tempo restante: ${seconds} segundos`}>
      <div className="timer__track">
        <div className="timer__crayon" style={{ width: `${fraction * 100}%` }} />
      </div>
      <span className="timer__seconds">{seconds}</span>
      <span className="sr-only" role="status">
        {hurry && totalSeconds >= HURRY_SECONDS * 4 && seconds > 0 ? `Últimos ${HURRY_SECONDS} segundos` : ''}
      </span>
    </div>
  );
}
