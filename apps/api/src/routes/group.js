import crypto from "node:crypto";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  cartItems,
  dishes,
  groupCartItems,
  groupCarts,
  restaurants,
} from "../db/schema.js";
import { requireAuth } from "../lib/auth.js";
import { broadcastToGroup, broadcastToUser } from "../ws/hub.js";
import { getCatalog } from "../mcp/tools.js";

const groupRoutes = new Hono();

async function getGroupCartState(code) {
  const [group] = await db
    .select()
    .from(groupCarts)
    .where(eq(groupCarts.code, code))
    .limit(1);

  if (!group) return null;

  const items = await db
    .select({
      id: groupCartItems.id,
      addedByName: groupCartItems.addedByName,
      dishId: groupCartItems.dishId,
      quantity: groupCartItems.quantity,
      dishName: dishes.name,
      price: dishes.price,
      vegType: dishes.vegType,
      restaurantId: dishes.restaurantId,
      restaurantName: restaurants.name,
    })
    .from(groupCartItems)
    .innerJoin(dishes, eq(groupCartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(groupCartItems.groupCode, code));

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return { code: group.code, restaurantId: group.restaurantId, items, total };
}

groupRoutes.post("/api/group", requireAuth, async (c) => {
  const user = c.get("user");
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();

  await db.insert(groupCarts).values({
    code,
    hostUserId: user.id,
  });

  return c.json({ code });
});

groupRoutes.get("/api/group/:code", async (c) => {
  const state = await getGroupCartState(c.req.param("code"));
  if (!state) return c.json({ error: "Group cart not found" }, 404);
  return c.json(state);
});

groupRoutes.get("/api/public/restaurants", async (c) => {
  const { allRestaurants } = await getCatalog();
  return c.json({
    restaurants: allRestaurants
      .filter((r) => r.isOpen)
      .map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        isOpen: r.isOpen,
        rating: r.rating,
      })),
  });
});

groupRoutes.get("/api/public/restaurants/:id/menu", async (c) => {
  const { dishesByRest } = await getCatalog();
  return c.json({ dishes: dishesByRest.get(c.req.param("id")) || [] });
});

groupRoutes.post("/api/group/:code/items", async (c) => {
  const code = c.req.param("code");
  const body = await c.req.json().catch(() => ({}));

  const [group] = await db
    .select()
    .from(groupCarts)
    .where(eq(groupCarts.code, code))
    .limit(1);
  if (!group) return c.json({ error: "Group cart not found" }, 404);

  const [dish] = await db
    .select()
    .from(dishes)
    .where(eq(dishes.id, String(body.dishId || "")))
    .limit(1);
  if (!dish) return c.json({ error: "Dish not found" }, 404);

  if (group.restaurantId && group.restaurantId !== dish.restaurantId) {
    return c.json(
      { error: `Group cart is locked to restaurant ${group.restaurantId}` },
      400
    );
  }

  if (!group.restaurantId) {
    await db
      .update(groupCarts)
      .set({ restaurantId: dish.restaurantId })
      .where(eq(groupCarts.code, code));
  }

  await db.insert(groupCartItems).values({
    groupCode: code,
    addedByName: String(body.addedByName || "Friend"),
    dishId: dish.id,
    quantity: Number(body.quantity || 1),
  });

  const state = await getGroupCartState(code);
  broadcastToGroup(code, { type: "group_cart_updated", group: state });
  return c.json(state);
});

// Merge friend's group items into the host's personal cart
groupRoutes.post("/api/group/:code/sync-to-host", requireAuth, async (c) => {
  const user = c.get("user");
  const code = c.req.param("code");

  const state = await getGroupCartState(code);
  if (!state) return c.json({ error: "Group cart not found" }, 404);

  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  for (const item of state.items) {
    await db.insert(cartItems).values({
      userId: user.id,
      restaurantId: item.restaurantId,
      dishId: item.dishId,
      quantity: item.quantity,
    });
  }

  broadcastToUser(user.id, { type: "group_synced", code });
  return c.json({ status: "synced", count: state.items.length });
});

export default groupRoutes;
