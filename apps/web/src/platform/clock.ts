interface Sample {
  rtt: number;
  offset: number;
  takenAt: number;
}

const SAMPLES_PER_SYNC = 5;
const SAMPLE_GAP_MS = 60;
const SAMPLE_TTL_MS = 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Relógio do servidor visto daqui. Cada amostra estima a diferença entre os relógios;
 * vale a de menor ida e volta, que é a que menos sofreu com fila no Wi-Fi.
 */
export class ServerClock {
  private samples: Sample[] = [];
  private offset = 0;
  private generation = 0;

  constructor(
    private readonly ping: () => Promise<number>,
    private readonly localNow: () => number = Date.now,
  ) {}

  now = (): number => this.localNow() + this.offset;

  /** Descarta as amostras (conexão nova ou aparelho que dormiu), mas mantém a última estimativa. */
  reset(): void {
    this.generation++;
    this.samples = [];
  }

  async sync(): Promise<void> {
    const generation = this.generation;
    for (let i = 0; i < SAMPLES_PER_SYNC; i++) {
      if (i > 0) await sleep(SAMPLE_GAP_MS);
      const sentAt = this.localNow();
      let serverNow: number;
      try {
        serverNow = await this.ping();
      } catch {
        return;
      }
      if (generation !== this.generation) return;
      const receivedAt = this.localNow();
      const rtt = receivedAt - sentAt;
      this.add({ rtt, offset: serverNow - (sentAt + rtt / 2), takenAt: receivedAt });
    }
  }

  private add(sample: Sample): void {
    this.samples = this.samples.filter((s) => sample.takenAt - s.takenAt < SAMPLE_TTL_MS);
    this.samples.push(sample);
    this.offset = this.samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
  }
}
