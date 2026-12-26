import { WebSocketServer } from "ws";
import { getUserByToken } from "../lib/auth.js";

const userSockets = new Map(); // userId -> Set<WebSocket>
const groupSockets = new Map(); // groupCode -> Set<WebSocket>

function addSocket(map, key, ws) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(ws);
}

function removeSocket(map, key, ws) {
  const set = map.get(key);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) map.delete(key);
}

export function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", async (ws, req) => {
    const url = new URL(req.url || "/ws", "http://localhost");
    const token = url.searchParams.get("token");
    const groupCode = url.searchParams.get("group");

    let user = null;
    if (token) {
      user = await getUserByToken(token);
      if (user) {
        addSocket(userSockets, user.id, ws);
      }
    }

    if (groupCode) {
      addSocket(groupSockets, groupCode, ws);
    }

    ws.send(JSON.stringify({ type: "connected", userId: user?.id ?? null, groupCode }));

    ws.on("close", () => {
      if (user) removeSocket(userSockets, user.id, ws);
      if (groupCode) removeSocket(groupSockets, groupCode, ws);
    });
  });

  return wss;
}

export function broadcastToUser(userId, payload) {
  const set = userSockets.get(userId);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(data);
  }
}

export function broadcastToGroup(groupCode, payload) {
  const set = groupSockets.get(groupCode);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(data);
  }
}
