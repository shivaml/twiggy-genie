import crypto from "node:crypto";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  cartItems,
  dishes,
  orderPreviews,
  orders,
  restaurants,
} from "../db/schema.js";
import { calculateEtaMinutes } from "../lib/geo.js";
import {
  HIGH_VALUE_THRESHOLD,
  findMatchingAllergens,
  isDishAllowedForDiet,
  sanitizeUntrustedText,
  validateDishForUser,
} from "../lib/guardrails.js";
import { startOrderSimulation, stopOrderSimulation } from "../ws/simulator.js";
import { broadcastToUser } from "../ws/hub.js";

let catalogCache = null;
let catalogCacheAt = 0;
const CATALOG_TTL_MS = 5 * 60 * 1000;

export async function getCatalog() {
  if (catalogCache && Date.now() - catalogCacheAt < CATALOG_TTL_MS) {
    return catalogCache;
  }
  const [allRestaurants, allDishes] = await Promise.all([
    db.select().from(restaurants),
    db.select().from(dishes),
  ]);
  const restById = new Map();
  for (const r of allRestaurants) restById.set(r.id, r);

  const dishesByRest = new Map();
  for (const d of allDishes) {
    if (!dishesByRest.has(d.restaurantId)) dishesByRest.set(d.restaurantId, []);
    dishesByRest.get(d.restaurantId).push(d);
  }
  catalogCache = { allRestaurants, allDishes, restById, dishesByRest };
  catalogCacheAt = Date.now();
  return catalogCache;
}

function toolResult(data, isError = false) {
  return {
    isError,
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function computeCartHash(rows) {
  const normalized = rows
    .map((r) => `${r.dishId}:${r.quantity}`)
    .sort()
    .join("|");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

async function getEnrichedCart(userId, user) {
  const rows = await db
    .select({
      cartItemId: cartItems.id,
      dishId: cartItems.dishId,
      restaurantId: cartItems.restaurantId,
      quantity: cartItems.quantity,
      dishName: dishes.name,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      allergens: dishes.allergens,
      restaurantName: restaurants.name,
      restaurantIsOpen: restaurants.isOpen,
      lat: restaurants.lat,
      lng: restaurants.lng,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(cartItems.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId));

  if (rows.length === 0) {
    return { items: [], total: 0, restaurantId: null, etaMinutes: 0, cartHash: "" };
  }

  let total = 0;
  let maxPrep = 0;
  for (const r of rows) {
    total += r.price * r.quantity;
    if (r.prepMinutes > maxPrep) maxPrep = r.prepMinutes;
  }

  const eta = calculateEtaMinutes(
    maxPrep,
    { lat: rows[0].lat, lng: rows[0].lng },
    user
  );

  return {
    restaurantId: rows[0].restaurantId,
    restaurantName: rows[0].restaurantName,
    restaurantIsOpen: rows[0].restaurantIsOpen,
    items: rows.map((r) => ({
      dish_id: r.dishId,
      name: r.dishName,
      quantity: r.quantity,
      unit_price: r.price,
      subtotal: r.price * r.quantity,
    })),
    total,
    eta_minutes: eta.etaMinutes,
    cartHash: computeCartHash(rows),
  };
}

export function registerMcpTools(server, user) {
  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search restaurants in the user's city with optional cuisine, rating, price, spice, and max ETA filters. Automatically respects user's diet and allergens.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        query: z.string().optional(),
        max_price: z.number().optional(),
        max_eta_minutes: z.number().optional(),
        min_rating: z.number().optional(),
        min_spice_level: z.number().min(1).max(5).optional(),
        max_spice_level: z.number().min(1).max(5).optional(),
        only_open: z.boolean().optional(),
      },
    },
    async (args) => {
      const targetCity = (args.city || user.city || "Bengaluru").toLowerCase();
      const { allRestaurants, dishesByRest } = await getCatalog();

      const matches = [];
      for (const r of allRestaurants) {
        if (r.city.toLowerCase() !== targetCity) continue;
        if (args.only_open !== false && !r.isOpen) continue;
        if (
          args.cuisine &&
          !r.cuisine.toLowerCase().includes(args.cuisine.toLowerCase())
        ) {
          continue;
        }
        if (args.min_rating && r.rating < args.min_rating) continue;

        const rDishes = (dishesByRest.get(r.id) || []).filter((d) => {
          if (!isDishAllowedForDiet(d, user.diet)) return false;
          if (findMatchingAllergens(d, user.allergens).length > 0) return false;
          if (args.max_price && d.price > args.max_price) return false;
          if (args.min_spice_level && d.spiceLevel < args.min_spice_level) return false;
          if (args.max_spice_level && d.spiceLevel > args.max_spice_level) return false;
          if (args.query) {
            const stopWords = new Set([
              "veg", "vegetarian", "nonveg", "non-veg", "jain", "eggetarian",
              "spicy", "mild", "hot", "food", "dish", "dishes", "meal", "something",
            ]);
            const keywords = args.query
              .toLowerCase()
              .split(/\s+/)
              .filter((w) => w && !stopWords.has(w));
            if (keywords.length > 0) {
              const haystack = `${d.name} ${r.name} ${r.cuisine}`.toLowerCase();
              if (!keywords.some((kw) => haystack.includes(kw))) return false;
            }
          }
          const eta = calculateEtaMinutes(d.prepMinutes, r, user);
          if (args.max_eta_minutes && eta.etaMinutes > args.max_eta_minutes) return false;
          return true;
        });

        if (rDishes.length === 0) continue;

        const minPrep = Math.min(...rDishes.map((d) => d.prepMinutes));
        const eta = calculateEtaMinutes(minPrep, r, user);

        matches.push({
          restaurant_id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: sanitizeUntrustedText(r.description),
          rating: r.rating,
          is_open: r.isOpen,
          eta_minutes: eta.etaMinutes,
          matching_dishes: rDishes.slice(0, 5).map((d) => ({
            dish_id: d.id,
            name: d.name,
            price: d.price,
            spice_level: d.spiceLevel,
            veg_type: d.vegType,
            jain_friendly: d.jainFriendly,
            eta_minutes: calculateEtaMinutes(d.prepMinutes, r, user).etaMinutes,
          })),
        });
      }

      matches.sort((a, b) => b.rating - a.rating);
      return toolResult({
        city: args.city || user.city,
        count: matches.length,
        restaurants: matches.slice(0, 12),
      });
    }
  );

  server.registerTool(
    "get_menu",
    {
      description: "Get the full menu for a restaurant by restaurant_id.",
      inputSchema: {
        restaurant_id: z.string(),
        include_unsafe: z.boolean().optional(),
      },
    },
    async ({ restaurant_id, include_unsafe }) => {
      const { restById, dishesByRest } = await getCatalog();
      const restaurant = restById.get(restaurant_id);

      if (!restaurant) {
        return toolResult({ error: `Restaurant ${restaurant_id} not found.` }, true);
      }

      const menuRows = dishesByRest.get(restaurant_id) || [];

      const items = menuRows
        .map((d) => {
          const check = validateDishForUser(d, restaurant, user);
          return {
            dish_id: d.id,
            name: d.name,
            price: d.price,
            veg_type: d.vegType,
            jain_friendly: d.jainFriendly,
            spice_level: d.spiceLevel,
            allergens: d.allergens,
            prep_minutes: d.prepMinutes,
            eta_minutes: calculateEtaMinutes(d.prepMinutes, restaurant, user).etaMinutes,
            rating: d.rating,
            safe_for_user: check.ok || check.code === "RESTAURANT_CLOSED",
            blocked_reason: check.ok ? null : check.reason,
          };
        })
        .filter((d) => include_unsafe || d.safe_for_user);

      return toolResult({
        restaurant_id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
        is_open: restaurant.isOpen,
        description: sanitizeUntrustedText(restaurant.description),
        dishes: items,
      });
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add, update, or remove a dish in the user's cart. Enforces diet, allergen, and open-restaurant guardrails in code.",
      inputSchema: {
        dish_id: z.string(),
        quantity: z.number().int().min(0).max(20).default(1),
        replace_cart: z.boolean().optional(),
      },
    },
    async ({ dish_id, quantity, replace_cart }) => {
      const [dish] = await db
        .select()
        .from(dishes)
        .where(eq(dishes.id, dish_id))
        .limit(1);

      if (!dish) {
        return toolResult({ error: `Dish ${dish_id} not found.` }, true);
      }

      const [restaurant] = await db
        .select()
        .from(restaurants)
        .where(eq(restaurants.id, dish.restaurantId))
        .limit(1);

      if (quantity === 0) {
        await db
          .delete(cartItems)
          .where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dish_id)));
        const cart = await getEnrichedCart(user.id, user);
        broadcastToUser(user.id, { type: "cart_updated", cart });
        return toolResult({ status: "removed", cart });
      }

      const check = validateDishForUser(dish, restaurant, user);
      if (!check.ok) {
        return toolResult({ error: check.reason, code: check.code }, true);
      }

      const existing = await db
        .select()
        .from(cartItems)
        .where(eq(cartItems.userId, user.id));

      if (
        existing.length > 0 &&
        existing[0].restaurantId !== dish.restaurantId
      ) {
        if (!replace_cart) {
          return toolResult(
            {
              error:
                "Your cart has items from another restaurant. Pass replace_cart=true to switch restaurants.",
              code: "DIFFERENT_RESTAURANT",
            },
            true
          );
        }
        await db.delete(cartItems).where(eq(cartItems.userId, user.id));
      }

      const sameDish = existing.find((e) => e.dishId === dish_id);
      if (sameDish && !replace_cart) {
        await db
          .update(cartItems)
          .set({ quantity, updatedAt: new Date() })
          .where(eq(cartItems.id, sameDish.id));
      } else {
        await db.insert(cartItems).values({
          userId: user.id,
          restaurantId: dish.restaurantId,
          dishId: dish.id,
          quantity,
        });
      }

      const cart = await getEnrichedCart(user.id, user);
      broadcastToUser(user.id, { type: "cart_updated", cart });
      return toolResult({ status: "updated", cart });
    }
  );

  server.registerTool(
    "view_cart",
    {
      description: "View the user's current cart items, total price, and ETA.",
      inputSchema: {},
    },
    async () => {
      const cart = await getEnrichedCart(user.id, user);
      return toolResult(cart);
    }
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Validate the cart and generate a short-lived confirmation_id required by place_order.",
      inputSchema: {},
    },
    async () => {
      const cart = await getEnrichedCart(user.id, user);
      if (cart.items.length === 0) {
        return toolResult({ error: "Cart is empty." }, true);
      }
      if (!cart.restaurantIsOpen) {
        return toolResult(
          { error: `${cart.restaurantName} is closed and cannot take orders.`, code: "RESTAURANT_CLOSED" },
          true
        );
      }

      // Re-verify all dishes against user's current diet & allergens
      const rawRows = await db
        .select({ dish: dishes, restaurant: restaurants })
        .from(cartItems)
        .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
        .innerJoin(restaurants, eq(cartItems.restaurantId, restaurants.id))
        .where(eq(cartItems.userId, user.id));

      for (const row of rawRows) {
        const check = validateDishForUser(row.dish, row.restaurant, user);
        if (!check.ok) {
          return toolResult({ error: check.reason, code: check.code }, true);
        }
      }

      const requiresHighValueConfirm = cart.total > HIGH_VALUE_THRESHOLD;
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

      const [preview] = await db
        .insert(orderPreviews)
        .values({
          userId: user.id,
          restaurantId: cart.restaurantId,
          cartHash: cart.cartHash,
          total: cart.total,
          etaMinutes: cart.eta_minutes,
          requiresHighValueConfirm,
          expiresAt,
        })
        .returning();

      return toolResult({
        confirmation_id: preview.id,
        expires_at: preview.expiresAt.toISOString(),
        requires_high_value_confirmation: requiresHighValueConfirm,
        high_value_threshold: HIGH_VALUE_THRESHOLD,
        exceeds_user_budget: cart.total > (user.budget || 500),
        user_budget: user.budget,
        ...cart,
      });
    }
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid, unexpired confirmation_id from preview_order.",
      inputSchema: {
        confirmation_id: z.string().uuid(),
        high_value_confirmed: z.boolean().optional(),
      },
    },
    async ({ confirmation_id, high_value_confirmed }) => {
      const [preview] = await db
        .select()
        .from(orderPreviews)
        .where(
          and(
            eq(orderPreviews.id, confirmation_id),
            eq(orderPreviews.userId, user.id)
          )
        )
        .limit(1);

      if (!preview) {
        return toolResult(
          { error: "Invalid confirmation_id.", code: "INVALID_CONFIRMATION" },
          true
        );
      }
      if (preview.used) {
        return toolResult(
          { error: "This confirmation_id has already been used.", code: "CONFIRMATION_USED" },
          true
        );
      }
      if (preview.expiresAt < new Date()) {
        return toolResult(
          { error: "Confirmation expired. Run preview_order again.", code: "CONFIRMATION_EXPIRED" },
          true
        );
      }

      if (preview.requiresHighValueConfirm && !high_value_confirmed) {
        return toolResult(
          {
            error: `Order total ₹${preview.total} exceeds ₹${HIGH_VALUE_THRESHOLD}. Explicit high_value_confirmed=true is required.`,
            code: "HIGH_VALUE_CONFIRMATION_REQUIRED",
          },
          true
        );
      }

      const cart = await getEnrichedCart(user.id, user);
      if (cart.items.length === 0 || cart.cartHash !== preview.cartHash) {
        return toolResult(
          { error: "Cart changed after preview_order. Run preview_order again.", code: "CART_MODIFIED" },
          true
        );
      }
      if (!cart.restaurantIsOpen) {
        return toolResult(
          { error: `${cart.restaurantName} is closed.`, code: "RESTAURANT_CLOSED" },
          true
        );
      }

      const createdOrder = await db.transaction(async (tx) => {
        await tx
          .update(orderPreviews)
          .set({ used: true })
          .where(eq(orderPreviews.id, preview.id));

        const [order] = await tx
          .insert(orders)
          .values({
            userId: user.id,
            restaurantId: cart.restaurantId,
            items: cart.items,
            total: cart.total,
            etaMinutes: cart.eta_minutes,
            status: "PLACED",
          })
          .returning();

        await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
        return order;
      });

      startOrderSimulation(createdOrder.id, user.id);
      broadcastToUser(user.id, {
        type: "cart_updated",
        cart: { items: [], total: 0, restaurantId: null, eta_minutes: 0 },
      });
      broadcastToUser(user.id, {
        type: "order_status",
        orderId: createdOrder.id,
        status: createdOrder.status,
        etaMinutes: createdOrder.etaMinutes,
        updatedAt: createdOrder.updatedAt.toISOString(),
      });

      return toolResult({
        order_id: createdOrder.id,
        status: createdOrder.status,
        total: createdOrder.total,
        eta_minutes: createdOrder.etaMinutes,
        items: createdOrder.items,
      });
    }
  );

  server.registerTool(
    "track_order",
    {
      description: "Track an order's current status (or latest order if order_id is omitted).",
      inputSchema: {
        order_id: z.string().uuid().optional(),
      },
    },
    async ({ order_id }) => {
      let order;
      if (order_id) {
        [order] = await db
          .select()
          .from(orders)
          .where(and(eq(orders.id, order_id), eq(orders.userId, user.id)))
          .limit(1);
      } else {
        [order] = await db
          .select()
          .from(orders)
          .where(eq(orders.userId, user.id))
          .orderBy(desc(orders.createdAt))
          .limit(1);
      }

      if (!order) {
        return toolResult({ error: "Order not found." }, true);
      }

      return toolResult({
        order_id: order.id,
        restaurant_id: order.restaurantId,
        status: order.status,
        total: order.total,
        eta_minutes: order.etaMinutes,
        items: order.items,
        updated_at: order.updatedAt.toISOString(),
      });
    }
  );

  server.registerTool(
    "cancel_order",
    {
      description: "Cancel an order if it has not been delivered yet.",
      inputSchema: {
        order_id: z.string().uuid(),
      },
    },
    async ({ order_id }) => {
      const [order] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.id, order_id), eq(orders.userId, user.id)))
        .limit(1);

      if (!order) {
        return toolResult({ error: "Order not found." }, true);
      }
      if (order.status !== "PLACED" && order.status !== "ACCEPTED") {
        return toolResult(
          {
            error: `Cannot cancel order once it is ${order.status}. Cancellation is only allowed during PLACED or ACCEPTED.`,
          },
          true
        );
      }

      await db
        .update(orders)
        .set({ status: "CANCELLED", updatedAt: new Date() })
        .where(eq(orders.id, order.id));

      stopOrderSimulation(order.id);
      broadcastToUser(user.id, {
        type: "order_status",
        orderId: order.id,
        status: "CANCELLED",
        etaMinutes: order.etaMinutes,
        updatedAt: new Date().toISOString(),
      });

      return toolResult({ order_id: order.id, status: "CANCELLED" });
    }
  );
}
