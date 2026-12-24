import { createRoomCode } from "../utils/roomCode.js";
import { createGame, finishIfNeeded, getGameState } from "../services/gameService.js";
import { updateClock } from "../services/clockService.js";

export function registerGameSockets(io, games, initialTimeMs) {
  const broadcast = roomCode => {
    const game = games.get(roomCode);
    if (game) io.to(roomCode).emit("game:state", getGameState(game));
  };

  io.on("connection", socket => {
    socket.on("room:create", callback => {
      const roomCode = createRoomCode(games);
      const game = createGame(initialTimeMs);
      game.players.w = socket.id;
      games.set(roomCode, game);
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.color = "w";
      callback?.({ success: true, roomCode, color: "w" });
      broadcast(roomCode);
    });

    socket.on("room:join", (rawCode, callback) => {
      const roomCode = String(rawCode || "").trim().toUpperCase();
      const game = games.get(roomCode);
      if (!game) return callback?.({ success: false, message: "Room not found." });
      if (game.players.b || game.finished) return callback?.({ success: false, message: "Room is full or game has ended." });

      game.players.b = socket.id;
      game.started = true;
      game.lastTick = Date.now();
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.color = "b";
      callback?.({ success: true, roomCode, color: "b" });
      io.to(roomCode).emit("game:notice", "Both players connected. White moves first.");
      broadcast(roomCode);
    });

    socket.on("game:move", (payload, callback) => {
      const roomCode = socket.data.roomCode;
      const game = games.get(roomCode);
      if (!game || !game.started || game.finished) {
        return callback?.({ success: false, message: "Game is not active." });
      }
      const color = socket.data.color;
      if (!color || game.players[color] !== socket.id) {
        return callback?.({ success: false, message: "You are not a player in this room." });
      }

      updateClock(game);
      if (game.finished) {
        broadcast(roomCode);
        return callback?.({ success: false, message: "Your clock has expired." });
      }
      if (game.chess.turn() !== color) {
        return callback?.({ success: false, message: "It is not your turn." });
      }

      try {
        game.chess.move({
          from: payload?.from,
          to: payload?.to,
          promotion: ["q", "r", "b", "n"].includes(payload?.promotion) ? payload.promotion : "q"
        });
        game.drawOffer = null;
        finishIfNeeded(game);
        game.lastTick = Date.now();
        callback?.({ success: true });
        broadcast(roomCode);
      } catch {
        callback?.({ success: false, message: "Illegal move." });
      }
    });

    socket.on("game:draw-offer", callback => {
      const roomCode = socket.data.roomCode;
      const game = games.get(roomCode);
      if (!game || !game.started || game.finished) return callback?.({ success: false, message: "Game is not active." });
      if (![game.players.w, game.players.b].includes(socket.id)) return callback?.({ success: false, message: "Not a player." });
      game.drawOffer = socket.id;
      broadcast(roomCode);
      callback?.({ success: true });
    });

    socket.on("game:draw-response", (accept, callback) => {
      const roomCode = socket.data.roomCode;
      const game = games.get(roomCode);
      if (!game || game.finished || !game.drawOffer) return callback?.({ success: false, message: "No draw offer is pending." });
      if (![game.players.w, game.players.b].includes(socket.id) || game.drawOffer === socket.id) {
        return callback?.({ success: false, message: "You cannot respond to this offer." });
      }
      if (accept === true) {
        game.finished = true;
        game.result = "Draw agreed by both players!";
      }
      game.drawOffer = null;
      broadcast(roomCode);
      callback?.({ success: true });
    });

    socket.on("game:resign", callback => {
      const roomCode = socket.data.roomCode;
      const game = games.get(roomCode);
      const color = socket.data.color;
      if (!game || game.finished || !color || game.players[color] !== socket.id) {
        return callback?.({ success: false, message: "Cannot resign this game." });
      }
      game.finished = true;
      game.result = color === "w" ? "Black wins by resignation!" : "White wins by resignation!";
      broadcast(roomCode);
      callback?.({ success: true });
    });

    socket.on("disconnect", () => {
      const roomCode = socket.data.roomCode;
      const game = games.get(roomCode);
      const color = socket.data.color;
      if (!game || !color || game.players[color] !== socket.id) return;
      // Preserve the room and mark the game interrupted; reconnect support can be added later.
      game.finished = true;
      game.result = "Game ended: a player disconnected.";
      io.to(roomCode).emit("game:notice", "A player disconnected.");
      broadcast(roomCode);
    });
  });

  setInterval(() => {
    for (const [roomCode, game] of games) {
      if (game.started && !game.finished) broadcast(roomCode);
    }
  }, 1000);
}
