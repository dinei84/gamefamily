const SAMPLES = 5;

/** Estima a latência de ida pelo ping/pong do próprio engine.io; a mediana ignora picos isolados. */
export class LatencyTracker {
  private pingSentAt: number | null = null;
  private roundTrips: number[] = [];

  pingSent(at: number): void {
    this.pingSentAt = at;
  }

  pongReceived(at: number): void {
    if (this.pingSentAt === null) return;
    this.roundTrips = [...this.roundTrips, at - this.pingSentAt].slice(-SAMPLES);
    this.pingSentAt = null;
  }

  oneWayMs(): number {
    if (this.roundTrips.length === 0) return 0;
    const sorted = [...this.roundTrips].sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) / 2)]! / 2;
  }
}
