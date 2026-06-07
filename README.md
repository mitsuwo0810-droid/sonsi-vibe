# SONSI VIBE

SONSI VIBE is a two-player casual game platform built around quick room creation, real-time ready sync, and swappable competitive mini games.

## Stack

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express
- Real-time: Socket.io
- Hosting target: Render
- State target: in-memory for local development, Upstash Redis-ready later

## Local Development

```bash
npm install
npm run dev
```

- Client: `http://localhost:5173`
- Server: `http://localhost:3000`

## Current Prototype

- Create/join room with a six-digit code
- Host-controlled game selection
- Socket.io ready sync
- Playable prototypes for:
  - Predict the Shot
  - ぴったりタイマー
  - 記憶の〇×ゲーム
- Vibe Arena placeholder for the Phase 3 Three.js build

## Render

This repository includes `render.yaml` with separate backend and frontend services.
