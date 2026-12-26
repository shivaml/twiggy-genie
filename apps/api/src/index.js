import { Hono } from "hono";
import { cors } from "hono/cors";
import { getRequestListener } from "@hono/node-server";
import http from "node:http";
import authRoutes from "./routes/auth.js";
import commerceRoutes from "./routes/commerce.js";
import chatsRoutes from "./routes/chats.js";
import groupRoutes from "./routes/group.js";
import chatRoutes from "./routes/chat.js";
import { handleMcpHttp } from "./mcp/server.js";
import { attachWebSocketServer } from "./ws/hub.js";

const app = new Hono();

app.use("*", cors());

app.onError((err, c) => {
  console.error("API Error:", err);
  const detail =
    err?.message ||
    (Array.isArray(err?.errors) ? err.errors.map((e) => e.message).join("; ") : "") ||
    String(err);
  return c.json({ error: detail || "Internal Server Error" }, 500);
});

app.get("/health", (c) => c.json({ ok: true, service: "twiggy-api" }));

app.route("/", authRoutes);
app.route("/", commerceRoutes);
app.route("/", chatsRoutes);
app.route("/", groupRoutes);
app.route("/", chatRoutes);

const honoListener = getRequestListener(app.fetch);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/mcp") {
    try {
      await handleMcpHttp(req, res);
    } catch (err) {
      console.error("MCP error:", err);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Internal MCP error" }));
      }
    }
    return;
  }
  return honoListener(req, res);
});

attachWebSocketServer(server);

const PORT = Number(process.env.PORT || 3001);
server.listen(PORT, () => {
  console.log(`Twiggy API + MCP (/mcp) + WebSocket (/ws) running on http://localhost:${PORT}`);
});
