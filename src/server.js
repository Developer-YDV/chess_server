import "dotenv/config";
import express from "express";
import http from "node:http";
import cors from "cors";
import { Server } from "socket.io";
import { registerGameSockets } from "./sockets/gameSocket.js";

const app = express();
const server = http.createServer(app);
const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const port = Number(process.env.PORT || 5000);
const initialTimeMs = Number(process.env.INITIAL_TIME_MS || 300000);

app.use(cors({ origin }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "sujay-chess" }));

const io = new Server(server, {
  cors: { origin, methods: ["GET", "POST"] }
});

registerGameSockets(io, new Map(), initialTimeMs);

server.listen(port, () => {
  console.log(`Chess server running at http://localhost:${port}`);
});
