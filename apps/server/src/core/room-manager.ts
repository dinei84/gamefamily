import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, type PlayerSession } from '@gamefamily/shared';
import type { Connection } from './connection';
import { AppError } from './errors';
import { Room, type RoomDeps } from './room';

export interface RoomEntry {
  room: Room;
  session: PlayerSession;
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly deps: RoomDeps) {}

  create(input: { name: string; gameId: string }, connection: Connection): RoomEntry {
    const code = this.unusedCode();
    const room = new Room(code, input.gameId, this.deps, () => this.rooms.delete(code));
    const session = room.join(input.name, connection);
    this.rooms.set(code, room);
    return { room, session };
  }

  join(input: { code: string; name: string }, connection: Connection): RoomEntry {
    const room = this.find(input.code);
    return { room, session: room.join(input.name, connection) };
  }

  resume(input: { code: string; token: string }, connection: Connection): RoomEntry {
    const room = this.find(input.code);
    return { room, session: room.resume(input.token, connection) };
  }

  close(): void {
    for (const room of this.rooms.values()) room.close();
    this.rooms.clear();
  }

  private find(code: string): Room {
    const room = this.rooms.get(code);
    if (!room) throw new AppError('ROOM_NOT_FOUND', 'Sala não encontrada. Confira o código.');
    return room;
  }

  private unusedCode(): string {
    let code: string;
    do {
      code = Array.from(
        { length: ROOM_CODE_LENGTH },
        () => ROOM_CODE_ALPHABET[Math.floor(this.deps.random() * ROOM_CODE_ALPHABET.length)],
      ).join('');
    } while (this.rooms.has(code));
    return code;
  }
}
