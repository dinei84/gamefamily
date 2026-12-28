import type { RabiscoSettings, Team } from '@gamefamily/shared';

interface Member {
  id: string;
  team: Team;
}

/** Decide quem desenha. Sempre escolhe, entre os aptos, quem está há mais tempo sem desenhar. */
export class DrawOrder {
  private slots: (Team | 'any')[] = [];
  private roundMembers = new Set<string>();
  private readonly lastDraw = new Map<string, number>();
  private draws = 0;

  constructor(private readonly mode: RabiscoSettings['mode']) {}

  startRound(players: Member[]): void {
    this.roundMembers = new Set(players.map(({ id }) => id));
    if (this.mode === 'solo') {
      this.slots = players.map(() => 'any');
    } else {
      const inA = players.filter(({ team }) => team === 'A').length;
      const largest = Math.max(inA, players.length - inA);
      this.slots = Array.from({ length: largest }, () => ['A', 'B'] as const).flat();
    }
  }

  /** Próximo desenhista, ou null se a rodada acabou. */
  next<P extends Member>(players: P[]): P | null {
    const slot = this.slots.shift();
    if (!slot) return null;
    const chosen = slot === 'any' ? this.nextSolo(players) : this.nextOfTeam(players, slot);
    if (chosen) this.lastDraw.set(chosen.id, ++this.draws);
    return chosen;
  }

  private nextSolo<P extends Member>(players: P[]): P | null {
    const chosen = this.leastRecent(players.filter(({ id }) => this.roundMembers.has(id)));
    if (chosen) this.roundMembers.delete(chosen.id);
    return chosen;
  }

  private nextOfTeam<P extends Member>(players: P[], team: Team): P | null {
    const members = players.filter((player) => player.team === team);
    const presentSinceStart = members.filter(({ id }) => this.roundMembers.has(id));
    return this.leastRecent(presentSinceStart.length > 0 ? presentSinceStart : members);
  }

  private leastRecent<P extends Member>(players: P[]): P | null {
    const lastDrawOf = (player: P) => this.lastDraw.get(player.id) ?? 0;
    return players.reduce<P | null>((best, player) => (best && lastDrawOf(best) <= lastDrawOf(player) ? best : player), null);
  }
}
