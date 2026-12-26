import { Hono } from "hono";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { conversations, messages } from "../db/schema.js";
import { requireAuth } from "../lib/auth.js";
import { compressMessages, decompressMessages } from "../lib/gzip.js";

const chatsRoutes = new Hono();

chatsRoutes.get("/api/chats", requireAuth, async (c) => {
  const user = c.get("user");
  const list = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      isCompressed: conversations.isCompressed,
      createdAt: conversations.createdAt,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(eq(conversations.userId, user.id))
    .orderBy(desc(conversations.updatedAt));

  return c.json({ chats: list });
});

chatsRoutes.post("/api/chats", requireAuth, async (c) => {
  const user = c.get("user");
  const [chat] = await db
    .insert(conversations)
    .values({ userId: user.id, title: "New Chat" })
    .returning();

  return c.json({ chat });
});

chatsRoutes.get("/api/chats/:id", requireAuth, async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const [chat] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
    .limit(1);

  if (!chat) return c.json({ error: "Chat not found" }, 404);

  if (chat.isCompressed && chat.compressedBlob) {
    const decompressed = decompressMessages(chat.compressedBlob);
    return c.json({ chat: { id: chat.id, title: chat.title }, messages: decompressed });
  }

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, chat.id))
    .orderBy(asc(messages.createdAt));

  return c.json({ chat: { id: chat.id, title: chat.title }, messages: rows });
});

// Option B: Compress active messages into a gzipped BYTEA blob when closing/archiving a chat
chatsRoutes.post("/api/chats/:id/compress", requireAuth, async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const [chat] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
    .limit(1);

  if (!chat) return c.json({ error: "Chat not found" }, 404);
  if (chat.isCompressed) return c.json({ status: "already_compressed" });

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, chat.id))
    .orderBy(asc(messages.createdAt));

  if (rows.length === 0) return c.json({ status: "empty" });

  const blob = compressMessages(rows);

  await db.transaction(async (tx) => {
    await tx
      .update(conversations)
      .set({
        isCompressed: true,
        compressedBlob: blob,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, chat.id));

    await tx.delete(messages).where(eq(messages.conversationId, chat.id));
  });

  return c.json({ status: "compressed", bytes: blob.length });
});

export default chatsRoutes;
