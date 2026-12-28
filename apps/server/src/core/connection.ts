import type { RoomView } from '@gamefamily/shared';

/** Canal até o aparelho de um jogador; o transporte implementa. */
export interface Connection {
  /** Latência de ida estimada pelo servidor. */
  latencyMs(): number;
  sendRoom(room: RoomView): void;
  sendView(view: unknown): void;
  sendStream(event: unknown): void;
  /** Outra conexão assumiu a sessão deste jogador. */
  replaced(): void;
}
