import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";

const port = Number(process.env.PORT ?? 3000);
const clientOrigins = (process.env.CLIENT_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.resolve(__dirname, "../../client/dist");

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }
  if (clientOrigins.includes("*") || clientOrigins.includes(origin)) {
    return true;
  }
  return /^https:\/\/[\w-]+\.onrender\.com$/.test(origin);
}

const app = express();
app.use(cors({
  origin(origin, callback) {
    callback(null, isAllowedOrigin(origin));
  }
}));
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin(origin, callback) {
      callback(null, isAllowedOrigin(origin));
    }
  },
  transports: process.env.NODE_ENV === "production" ? ["websocket"] : ["websocket", "polling"]
});

const games = [
  { id: "predict-shot", name: "Predict the Shot", genre: "心理戦" },
  { id: "perfect-timer", name: "ぴったりタイマー", genre: "体内時計" },
  { id: "memory-tic-tac-toe", name: "記憶の〇×ゲーム", genre: "戦略" },
  { id: "vibe-arena", name: "Vibe Arena", genre: "対人TPS" }
];

const rooms = new Map();

function createRoomCode() {
  let code;
  do {
    code = crypto.randomInt(100000, 1000000).toString();
  } while (rooms.has(code));
  return code;
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    selectedGame: room.selectedGame,
    phase: room.phase,
    players: room.players.map(({ id, name, ready, score }) => ({ id, name, ready, score }))
  };
}

function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}

function getRoomOrThrow(code) {
  const room = rooms.get(String(code));
  if (!room) {
    throw new Error("Room not found");
  }
  return room;
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "sonsi-vibe-server" });
});

app.get("/api/games", (_req, res) => {
  res.json(games);
});

app.get("/api/rooms/:code", (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) {
    res.status(404).json({ error: "Room not found" });
    return;
  }
  res.json(publicRoom(room));
});

if (process.env.NODE_ENV === "production") {
  app.use(express.static(clientDistPath));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

io.on("connection", (socket) => {
  socket.on("room:create", ({ name }, callback) => {
    const code = createRoomCode();
    const player = { id: socket.id, name: name || "Host", ready: false, score: 0 };
    const room = {
      code,
      hostId: socket.id,
      selectedGame: games[0].id,
      phase: "lobby",
      players: [player],
      createdAt: Date.now()
    };

    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    callback?.({ ok: true, room: publicRoom(room), playerId: socket.id });
    emitRoom(room);
  });

  socket.on("room:join", ({ code, name }, callback) => {
    try {
      const room = getRoomOrThrow(code);
      if (room.players.length >= 2 && !room.players.some((player) => player.id === socket.id)) {
        callback?.({ ok: false, error: "Room is full" });
        return;
      }

      if (!room.players.some((player) => player.id === socket.id)) {
        room.players.push({ id: socket.id, name: name || `Player ${room.players.length + 1}`, ready: false, score: 0 });
      }

      socket.join(room.code);
      socket.data.roomCode = room.code;
      callback?.({ ok: true, room: publicRoom(room), playerId: socket.id });
      emitRoom(room);
    } catch (error) {
      callback?.({ ok: false, error: error.message });
    }
  });

  socket.on("room:select-game", ({ code, gameId }) => {
    const room = rooms.get(code);
    if (!room || room.hostId !== socket.id || !games.some((game) => game.id === gameId)) {
      return;
    }
    room.selectedGame = gameId;
    room.phase = "lobby";
    room.players.forEach((player) => {
      player.ready = false;
    });
    emitRoom(room);
  });

  socket.on("room:ready", ({ code, ready }) => {
    const room = rooms.get(code);
    const player = room?.players.find((entry) => entry.id === socket.id);
    if (!room || !player) {
      return;
    }
    player.ready = Boolean(ready);
    if (room.players.length === 2 && room.players.every((entry) => entry.ready)) {
      room.phase = "playing";
      io.to(room.code).emit("game:start", { gameId: room.selectedGame, startedAt: Date.now() });
    }
    emitRoom(room);
  });

  socket.on("game:event", ({ code, event }) => {
    const room = rooms.get(code);
    if (!room || !room.players.some((player) => player.id === socket.id)) {
      return;
    }
    socket.to(room.code).emit("game:event", { ...event, playerId: socket.id, sentAt: Date.now() });
  });

  socket.on("game:finish", ({ code, winnerId, summary }) => {
    const room = rooms.get(code);
    if (!room || !room.players.some((player) => player.id === socket.id)) {
      return;
    }
    const winner = room.players.find((player) => player.id === winnerId);
    if (winner) {
      winner.score += 1;
    }
    room.phase = "results";
    room.players.forEach((player) => {
      player.ready = false;
    });
    io.to(room.code).emit("game:finish", { winnerId, summary });
    emitRoom(room);
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room) {
      return;
    }

    room.players = room.players.filter((player) => player.id !== socket.id);
    if (room.players.length === 0) {
      rooms.delete(code);
      return;
    }

    if (room.hostId === socket.id) {
      room.hostId = room.players[0].id;
    }
    room.phase = "lobby";
    room.players.forEach((player) => {
      player.ready = false;
    });
    emitRoom(room);
  });
});

httpServer.listen(port, () => {
  console.log(`SONSI VIBE server listening on ${port}`);
});
