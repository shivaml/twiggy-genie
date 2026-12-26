import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { orders } from "../db/schema.js";
import { broadcastToUser } from "./hub.js";

const LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STEP_DELAY_MS = 10_000;

const activeTimers = new Map();

export function startOrderSimulation(orderId, userId) {
  if (activeTimers.has(orderId)) return;

  let stepIndex = 0;

  const timer = setInterval(async () => {
    try {
      stepIndex += 1;
      if (stepIndex >= LIFECYCLE.length) {
        stopOrderSimulation(orderId);
        return;
      }

      const [current] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, orderId))
        .limit(1);

      if (!current || current.status === "CANCELLED" || current.status === "DELIVERED") {
        stopOrderSimulation(orderId);
        return;
      }

      const nextStatus = LIFECYCLE[stepIndex];
      await db
        .update(orders)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(orders.id, orderId));

      broadcastToUser(userId, {
        type: "order_status",
        orderId,
        status: nextStatus,
        etaMinutes: current.etaMinutes,
        updatedAt: new Date().toISOString(),
      });

      if (nextStatus === "DELIVERED") {
        stopOrderSimulation(orderId);
      }
    } catch (err) {
      console.error("Order simulator error:", err);
      stopOrderSimulation(orderId);
    }
  }, STEP_DELAY_MS);

  activeTimers.set(orderId, timer);
}

export function stopOrderSimulation(orderId) {
  const timer = activeTimers.get(orderId);
  if (timer) {
    clearInterval(timer);
    activeTimers.delete(orderId);
  }
}
