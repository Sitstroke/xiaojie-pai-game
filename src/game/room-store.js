import { Room } from './room.js';

/** 生成 4 位房间码（与原实现相同：1000–9999 的字符串）。 */
export function generateRoomCode() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/** 进程内的房间表。 */
export class RoomStore {
  constructor() {
    /** @type {Map<string, Room>} */
    this.rooms = new Map();
  }

  createRoom(hostId, username) {
    let roomCode = generateRoomCode();
    while (this.rooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }
    const room = new Room(roomCode, hostId, username);
    this.rooms.set(roomCode, room);
    return room;
  }

  get(roomCode) {
    return this.rooms.get(roomCode);
  }

  has(roomCode) {
    return this.rooms.has(roomCode);
  }

  /**
   * 断线处理：只处理第一个包含该 socket 的房间（与旧版一致）。
   * 返回 { room, deleted } 或 null。
   */
  removePlayerFromFirstRoom(playerId) {
    for (const [roomCode, room] of this.rooms.entries()) {
      const result = room.removePlayer(playerId);
      if (!result.ok) continue;
      if (result.empty) {
        this.rooms.delete(roomCode);
        return { roomCode, room, deleted: true };
      }
      return { roomCode, room, deleted: false };
    }
    return null;
  }
}

export function createRoomStore() {
  return new RoomStore();
}
