export function updateClock(game, now = Date.now()) {
  if (!game.started || game.finished) return;

  const elapsed = Math.max(0, now - game.lastTick);
  const activeColor = game.chess.turn();
  game.clock[activeColor] = Math.max(0, game.clock[activeColor] - elapsed);
  game.lastTick = now;

  if (game.clock[activeColor] === 0) {
    game.finished = true;
    game.result = activeColor === "w"
      ? "Black wins on time!"
      : "White wins on time!";
  }
}

export function clockSnapshot(game) {
  return { ...game.clock };
}
