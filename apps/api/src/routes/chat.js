import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { conversations, messages, orders } from "../db/schema.js";
import { requireAuth } from "../lib/auth.js";
import { decompressMessages } from "../lib/gzip.js";
import { runGenieTurn } from "../agent/genie.js";

const chatRoutes = new Hono();

chatRoutes.post("/api/chat", requireAuth, async (c) => {
  const user = c.get("user");
  const token = c.get("token");
  const body = await c.req.json().catch(() => ({}));
  const messageText = String(body.message || "").trim();

  if (!messageText) {
    return c.json({ error: "Message is required" }, 400);
  }
  if (messageText.length > 2000) {
    return c.json({ error: "Message too long (max 2000 chars)" }, 400);
  }

  let conversationId = body.conversationId;
  let history = [];

  if (conversationId) {
    const [chat] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, user.id)))
      .limit(1);

    if (!chat) return c.json({ error: "Conversation not found" }, 404);

    if (chat.isCompressed && chat.compressedBlob) {
      history = decompressMessages(chat.compressedBlob);
      await db.transaction(async (tx) => {
        for (const m of history) {
          await tx.insert(messages).values({
            conversationId: chat.id,
            role: m.role,
            content: m.content,
            toolCalls: m.toolCalls || null,
          });
        }
        await tx
          .update(conversations)
          .set({ isCompressed: false, compressedBlob: null })
          .where(eq(conversations.id, chat.id));
      });
    } else {
      history = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, chat.id))
        .orderBy(asc(messages.createdAt));
    }
  } else {
    const title = messageText.slice(0, 48);
    const [created] = await db
      .insert(conversations)
      .values({ userId: user.id, title })
      .returning();
    conversationId = created.id;
  }

  await db.insert(messages).values({
    conversationId,
    role: "user",
    content: messageText,
  });

  const pastOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.createdAt))
    .limit(3);

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      data: JSON.stringify({ type: "meta", conversationId }),
    });

    try {
      const result = await runGenieTurn({
        token,
        user,
        history,
        userMessage: messageText,
        pastOrders,
        onEvent: (ev) => {
          stream.writeSSE({ data: JSON.stringify(ev) }).catch(() => {});
        },
      });

      await db.insert(messages).values({
        conversationId,
        role: "assistant",
        content: result.text,
        toolCalls: result.toolCalls,
      });

      await db
        .update(conversations)
        .set({ updatedAt: new Date() })
        .where(eq(conversations.id, conversationId));

      await stream.writeSSE({
        data: JSON.stringify({ type: "done", conversationId, metrics: result.metrics }),
      });
    } catch (err) {
      await stream.writeSSE({
        data: JSON.stringify({ type: "error", error: err.message || "Genie error" }),
      });
    }
  });
});

export default chatRoutes;
