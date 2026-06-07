import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import "./styles.css";

const serverUrl = import.meta.env.VITE_SERVER_URL ?? (import.meta.env.PROD ? window.location.origin : "http://localhost:3000");

const games = [
  { id: "predict-shot", name: "Predict the Shot", description: "Reload / Block / Shoot / Deflect の心理戦。" },
  { id: "perfect-timer", name: "ぴったりタイマー", description: "3秒後に消える時計を、体内時計で止める。" },
  { id: "memory-tic-tac-toe", name: "記憶の〇×ゲーム", description: "駒は3つまで。4手目で一番古い駒が消える。" },
  { id: "vibe-arena", name: "Vibe Arena", description: "Three.js TPS予定地。いまはコンセプト表示。" }
];

function App() {
  const socket = useMemo(() => io(serverUrl, { transports: ["websocket", "polling"] }), []);
  const [playerName, setPlayerName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [room, setRoom] = useState(null);
  const [message, setMessage] = useState("");
  const [gameStartedAt, setGameStartedAt] = useState(null);

  useEffect(() => {
    socket.on("room:update", setRoom);
    socket.on("game:start", ({ startedAt }) => setGameStartedAt(startedAt));
    socket.on("game:finish", ({ summary }) => setMessage(summary ?? "勝負あり。"));
    return () => {
      socket.off("room:update");
      socket.off("game:start");
      socket.off("game:finish");
    };
  }, [socket]);

  const createRoom = () => {
    socket.emit("room:create", { name: playerName }, (response) => {
      if (!response.ok) {
        setMessage(response.error);
        return;
      }
      setPlayerId(response.playerId);
      setRoom(response.room);
      setMessage(`Room ${response.room.code} created.`);
    });
  };

  const joinRoom = () => {
    socket.emit("room:join", { code: joinCode.trim(), name: playerName }, (response) => {
      if (!response.ok) {
        setMessage(response.error);
        return;
      }
      setPlayerId(response.playerId);
      setRoom(response.room);
      setMessage(`Joined room ${response.room.code}.`);
    });
  };

  const isHost = room?.hostId === playerId;
  const me = room?.players.find((player) => player.id === playerId);

  return (
    <main className="min-h-screen overflow-hidden bg-vibe-bg text-white">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,61,189,0.3),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(35,213,255,0.18),transparent_32%)]" />
      <section className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-5 py-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-[0.6em] text-vibe-cyan">two player arena</p>
            <h1 className="text-5xl font-black tracking-tight md:text-7xl">SONSI VIBE</h1>
          </div>
          <div className="rounded-full border border-white/15 bg-white/5 px-5 py-2 text-sm text-white/70">
            勝負の熱気 × チル
          </div>
        </header>

        {!room ? (
          <Landing
            playerName={playerName}
            setPlayerName={setPlayerName}
            joinCode={joinCode}
            setJoinCode={setJoinCode}
            createRoom={createRoom}
            joinRoom={joinRoom}
          />
        ) : (
          <Room
            socket={socket}
            room={room}
            playerId={playerId}
            me={me}
            isHost={isHost}
            gameStartedAt={gameStartedAt}
          />
        )}

        {message && <p className="rounded-2xl border border-vibe-pink/30 bg-vibe-pink/10 p-4 text-sm text-pink-100">{message}</p>}
      </section>
    </main>
  );
}

function Landing({ playerName, setPlayerName, joinCode, setJoinCode, createRoom, joinRoom }) {
  return (
    <div className="grid gap-6 md:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-[2rem] border border-white/10 bg-vibe-panel/80 p-8 shadow-neon backdrop-blur">
        <h2 className="mb-4 text-3xl font-bold">ネオンの部屋を作る</h2>
        <p className="mb-8 max-w-xl text-white/65">
          6桁コードで友達を招待して、心理戦・体内時計・記憶戦をロビーから切り替えます。
        </p>
        <label className="text-sm text-white/60">Player name</label>
        <input className="input mt-2" value={playerName} onChange={(event) => setPlayerName(event.target.value)} placeholder="vibe pilot" />
        <button className="primary-button mt-5" onClick={createRoom}>Create Room</button>
      </div>

      <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 backdrop-blur">
        <h2 className="mb-4 text-3xl font-bold">コードで参加</h2>
        <label className="text-sm text-white/60">Room code</label>
        <input className="input mt-2 tracking-[0.4em]" value={joinCode} onChange={(event) => setJoinCode(event.target.value)} maxLength={6} placeholder="123456" />
        <button className="secondary-button mt-5" onClick={joinRoom}>Join Room</button>
      </div>
    </div>
  );
}

function Room({ socket, room, playerId, me, isHost, gameStartedAt }) {
  const game = games.find((entry) => entry.id === room.selectedGame) ?? games[0];
  const opponent = room.players.find((player) => player.id !== playerId);

  const selectGame = (gameId) => {
    socket.emit("room:select-game", { code: room.code, gameId });
  };

  const setReady = () => {
    socket.emit("room:ready", { code: room.code, ready: !me?.ready });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[330px_1fr]">
      <aside className="space-y-5 rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur">
        <div>
          <p className="text-sm text-white/55">Room Code</p>
          <p className="text-5xl font-black tracking-[0.2em] text-vibe-cyan">{room.code}</p>
        </div>
        <div className="space-y-3">
          {room.players.map((player) => (
            <div key={player.id} className="flex items-center justify-between rounded-2xl bg-black/20 px-4 py-3">
              <div>
                <p className="font-bold">{player.name}</p>
                <p className="text-xs text-white/45">{player.id === room.hostId ? "Host" : "Challenger"} · {player.score} wins</p>
              </div>
              <span className={player.ready ? "pill-on" : "pill-off"}>{player.ready ? "READY" : "WAIT"}</span>
            </div>
          ))}
        </div>
        <button className="primary-button w-full" onClick={setReady}>{me?.ready ? "Cancel Ready" : "Ready"}</button>
        {!opponent && <p className="text-sm text-white/50">相手待ち。コードを送るだけ、宇宙郵便です。</p>}
      </aside>

      <section className="space-y-5">
        <div className="rounded-[2rem] border border-white/10 bg-vibe-panel/80 p-6 backdrop-blur">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.35em] text-vibe-pink">selected game</p>
              <h2 className="text-3xl font-black">{game.name}</h2>
            </div>
            <p className="rounded-full border border-white/10 px-4 py-2 text-sm text-white/60">{room.phase}</p>
          </div>
          <p className="mb-5 text-white/60">{game.description}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {games.map((entry) => (
              <button
                key={entry.id}
                className={`game-card ${room.selectedGame === entry.id ? "game-card-active" : ""}`}
                disabled={!isHost}
                onClick={() => selectGame(entry.id)}
              >
                <span className="font-bold">{entry.name}</span>
                <span className="text-xs text-white/50">{entry.description}</span>
              </button>
            ))}
          </div>
          {!isHost && <p className="mt-3 text-xs text-white/45">ゲーム選択はホストだけが変更できます。</p>}
        </div>

        {room.phase === "playing" ? (
          <GameStage socket={socket} room={room} playerId={playerId} gameStartedAt={gameStartedAt} />
        ) : (
          <div className="rounded-[2rem] border border-dashed border-white/15 bg-black/20 p-10 text-center text-white/55">
            両プレイヤーが Ready になると、選択中のゲームが開始します。
          </div>
        )}
      </section>
    </div>
  );
}

function GameStage({ socket, room, playerId, gameStartedAt }) {
  if (room.selectedGame === "predict-shot") {
    return <PredictShot socket={socket} room={room} playerId={playerId} />;
  }
  if (room.selectedGame === "perfect-timer") {
    return <PerfectTimer socket={socket} room={room} playerId={playerId} gameStartedAt={gameStartedAt} />;
  }
  if (room.selectedGame === "memory-tic-tac-toe") {
    return <MemoryTicTacToe socket={socket} room={room} playerId={playerId} />;
  }
  return <VibeArenaPlaceholder />;
}

function PredictShot({ socket, room, playerId }) {
  const [ammo, setAmmo] = useState(0);
  const [mine, setMine] = useState("");
  const [theirs, setTheirs] = useState("");
  const [result, setResult] = useState("心音を聞け。相手の手を読め。");

  useEffect(() => {
    const handler = (event) => {
      if (event.type === "predict-action") {
        setTheirs(event.action);
      }
    };
    socket.on("game:event", handler);
    return () => socket.off("game:event", handler);
  }, [socket]);

  useEffect(() => {
    if (!mine || !theirs) return;
    if (mine === "reload") setAmmo((value) => value + 1);
    if (mine === "shoot") setAmmo((value) => Math.max(0, value - 1));

    if (mine === "deflect" && theirs === "shoot") {
      finish(playerId, "Deflect成功。弾丸を跳ね返した。");
    } else if (mine === "shoot" && theirs === "deflect") {
      finish(room.players.find((player) => player.id !== playerId)?.id, "相手のDeflectが刺さった。");
    } else if (mine === "shoot" && theirs !== "block" && ammo > 0) {
      finish(playerId, "Shoot命中。読み勝ち。");
    } else if (theirs === "shoot" && mine !== "block") {
      finish(room.players.find((player) => player.id !== playerId)?.id, "Shoot被弾。");
    } else {
      setResult(`You: ${mine} / Rival: ${theirs}`);
      setMine("");
      setTheirs("");
    }
  }, [mine, theirs]);

  const finish = (winnerId, summary) => {
    socket.emit("game:finish", { code: room.code, winnerId, summary });
  };

  const choose = (action) => {
    if (action === "shoot" && ammo <= 0) {
      setResult("弾がない。Reloadが必要。");
      return;
    }
    setMine(action);
    socket.emit("game:event", { code: room.code, event: { type: "predict-action", action } });
  };

  return (
    <div className="stage">
      <h3 className="stage-title">Predict the Shot</h3>
      <p className="text-white/60">Ammo: {ammo} · {result}</p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {["reload", "block", "shoot", "deflect"].map((action) => (
          <button className="secondary-button" key={action} onClick={() => choose(action)}>{action}</button>
        ))}
      </div>
    </div>
  );
}

function PerfectTimer({ socket, room, playerId, gameStartedAt }) {
  const targetMs = 7000;
  const [now, setNow] = useState(Date.now());
  const [myDiff, setMyDiff] = useState(null);
  const [opponentDiff, setOpponentDiff] = useState(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handler = (event) => {
      if (event.type === "timer-stop") {
        setOpponentDiff(event.diff);
      }
    };
    socket.on("game:event", handler);
    return () => socket.off("game:event", handler);
  }, [socket]);

  useEffect(() => {
    if (myDiff === null || opponentDiff === null) return;
    const winnerId = myDiff <= opponentDiff ? playerId : room.players.find((player) => player.id !== playerId)?.id;
    socket.emit("game:finish", {
      code: room.code,
      winnerId,
      summary: `差分 You ${myDiff}ms / Rival ${opponentDiff}ms`
    });
  }, [myDiff, opponentDiff]);

  const elapsed = Math.max(0, now - gameStartedAt);
  const visible = elapsed < 3000;

  const stop = () => {
    const diff = Math.abs(targetMs - elapsed);
    setMyDiff(diff);
    socket.emit("game:event", { code: room.code, event: { type: "timer-stop", diff } });
  };

  return (
    <div className="stage text-center">
      <h3 className="stage-title">ぴったりタイマー</h3>
      <p className="text-white/60">Target: 7.000s / 3秒後にブラインド</p>
      <p className="my-8 text-7xl font-black text-vibe-cyan">{visible ? (elapsed / 1000).toFixed(2) : "?.??"}</p>
      <button className="primary-button" disabled={myDiff !== null} onClick={stop}>STOP</button>
      <p className="mt-4 text-white/60">You: {myDiff ?? "-"}ms / Rival: {opponentDiff ?? "-"}ms</p>
    </div>
  );
}

function MemoryTicTacToe({ socket, room, playerId }) {
  const [marks, setMarks] = useState([]);
  const mySymbol = room.players[0]?.id === playerId ? "○" : "×";
  const rivalSymbol = mySymbol === "○" ? "×" : "○";

  useEffect(() => {
    const handler = (event) => {
      if (event.type === "mark") {
        setMarks((current) => addMark(current, event.index, rivalSymbol));
      }
    };
    socket.on("game:event", handler);
    return () => socket.off("game:event", handler);
  }, [socket, rivalSymbol]);

  useEffect(() => {
    const winner = findWinner(marks);
    if (!winner) return;
    const winnerId = winner === mySymbol ? playerId : room.players.find((player) => player.id !== playerId)?.id;
    socket.emit("game:finish", { code: room.code, winnerId, summary: `${winner} のライン完成。` });
  }, [marks]);

  const place = (index) => {
    if (marks.some((mark) => mark.index === index)) return;
    setMarks((current) => addMark(current, index, mySymbol));
    socket.emit("game:event", { code: room.code, event: { type: "mark", index } });
  };

  return (
    <div className="stage">
      <h3 className="stage-title">記憶の〇×ゲーム</h3>
      <p className="mb-5 text-white/60">あなたは {mySymbol}。4つ目を置くと自分の最古の駒が消えます。</p>
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-3">
        {Array.from({ length: 9 }, (_, index) => (
          <button key={index} className="aspect-square rounded-3xl border border-white/10 bg-white/10 text-5xl font-black" onClick={() => place(index)}>
            {marks.find((mark) => mark.index === index)?.symbol}
          </button>
        ))}
      </div>
    </div>
  );
}

function addMark(current, index, symbol) {
  const next = [...current.filter((mark) => mark.index !== index), { index, symbol, placedAt: Date.now() }];
  const ownMarks = next.filter((mark) => mark.symbol === symbol).sort((a, b) => a.placedAt - b.placedAt);
  if (ownMarks.length <= 3) return next;
  return next.filter((mark) => mark !== ownMarks[0]);
}

function findWinner(marks) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
  for (const symbol of ["○", "×"]) {
    const indexes = new Set(marks.filter((mark) => mark.symbol === symbol).map((mark) => mark.index));
    if (lines.some((line) => line.every((index) => indexes.has(index)))) {
      return symbol;
    }
  }
  return null;
}

function VibeArenaPlaceholder() {
  return (
    <div className="stage">
      <h3 className="stage-title">Vibe Arena</h3>
      <p className="text-white/60">
        Phase 3で Three.js TPS エンジン、WASD移動、マウス射撃、Vibe Mode、クライアントサイド予測を実装するスロットです。
      </p>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
