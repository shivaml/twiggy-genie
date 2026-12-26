import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { cartItems, dishes, orders, restaurants } from "../db/schema.js";
import { requireAuth } from "../lib/auth.js";
import { calculateEtaMinutes } from "../lib/geo.js";
import { sanitizeUntrustedText } from "../lib/guardrails.js";
import { getCityWeather } from "../agent/genie.js";
import { getCatalog } from "../mcp/tools.js";
import { broadcastToUser } from "../ws/hub.js";

const commerceRoutes = new Hono();

commerceRoutes.get("/api/restaurants", requireAuth, async (c) => {
  const user = c.get("user");
  const city = (c.req.query("city") || user.city || "Bengaluru").toLowerCase();

  const { allRestaurants } = await getCatalog();
  const filtered = allRestaurants
    .filter((r) => r.city.toLowerCase() === city)
    .map((r) => ({
      ...r,
      description: sanitizeUntrustedText(r.description),
      etaMinutes: calculateEtaMinutes(15, r, user).etaMinutes,
    }));

  return c.json({ restaurants: filtered });
});

commerceRoutes.get("/api/cart", requireAuth, async (c) => {
  const user = c.get("user");
  const rows = await db
    .select({
      dishId: cartItems.dishId,
      restaurantId: cartItems.restaurantId,
      quantity: cartItems.quantity,
      name: dishes.name,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      restaurantName: restaurants.name,
      lat: restaurants.lat,
      lng: restaurants.lng,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(cartItems.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, user.id));

  if (rows.length === 0) {
    return c.json({ items: [], total: 0, restaurantId: null, eta_minutes: 0 });
  }

  let total = 0;
  let maxPrep = 0;
  for (const r of rows) {
    total += r.price * r.quantity;
    if (r.prepMinutes > maxPrep) maxPrep = r.prepMinutes;
  }

  const eta = calculateEtaMinutes(maxPrep, { lat: rows[0].lat, lng: rows[0].lng }, user);
  return c.json({
    restaurantId: rows[0].restaurantId,
    restaurantName: rows[0].restaurantName,
    items: rows.map((r) => ({
      dish_id: r.dishId,
      name: r.name,
      quantity: r.quantity,
      unit_price: r.price,
      subtotal: r.price * r.quantity,
    })),
    total,
    eta_minutes: eta.etaMinutes,
  });
});

commerceRoutes.delete("/api/cart", requireAuth, async (c) => {
  const user = c.get("user");
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  const emptyCart = { items: [], total: 0, restaurantId: null, eta_minutes: 0 };
  broadcastToUser(user.id, { type: "cart_updated", cart: emptyCart });
  return c.json(emptyCart);
});

commerceRoutes.get("/api/orders", requireAuth, async (c) => {
  const user = c.get("user");
  const list = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.createdAt))
    .limit(10);

  return c.json({ orders: list });
});

commerceRoutes.get("/api/weather", requireAuth, async (c) => {
  const user = c.get("user");
  const weather = await getCityWeather(user.city);
  return c.json({ city: user.city, weather });
});

export default commerceRoutes;
