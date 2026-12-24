import { randomBytes } from "node:crypto";

export function createRoomCode(existingRooms) {
  let code;
  do {
    code = randomBytes(3).toString("hex").toUpperCase();
  } while (existingRooms.has(code));
  return code;
}
