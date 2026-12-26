import React, { useState } from "react";
import { apiFetch } from "../lib/api.js";
import OrderTracker from "./OrderTracker.jsx";

export default function CartPanel({ cart, orders, token, onRefreshCart }) {
  const [groupLink, setGroupLink] = useState("");
  const [clearing, setClearing] = useState(false);

  async function createGroupLink() {
    const res = await apiFetch("/api/group", { method: "POST" }, token);
    const url = `${window.location.origin}/group/${res.code}`;
    setGroupLink(url);
  }

  async function syncGroup(code) {
    await apiFetch(`/api/group/${code}/sync-to-host`, { method: "POST" }, token);
    onRefreshCart();
  }

  async function clearCart() {
    setClearing(true);
    try {
      await apiFetch("/api/cart", { method: "DELETE" }, token);
      onRefreshCart();
    } finally {
      setClearing(false);
    }
  }

  return (
    <aside className="w-80 bg-[#120804] border-l border-orange-500/15 flex flex-col h-full p-4 space-y-5 overflow-y-auto">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold text-sm text-white">Live Cart</h2>
          <div className="flex items-center gap-2">
            {cart?.eta_minutes > 0 && (
              <span className="text-xs text-emerald-400 font-medium">
                ETA {cart.eta_minutes}m
              </span>
            )}
            {cart?.items?.length > 0 && (
              <button
                onClick={clearCart}
                disabled={clearing}
                className="text-[11px] text-red-400 hover:text-red-300 underline"
              >
                {clearing ? "..." : "Clear"}
              </button>
            )}
          </div>
        </div>

        {!cart?.items || cart.items.length === 0 ? (
          <p className="text-xs text-orange-200/40">Your cart is empty.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-orange-400 font-semibold">
              {cart.restaurantName}
            </p>
            {cart.items.map((item) => (
              <div
                key={item.dish_id}
                className="flex justify-between text-xs bg-[#1c0e08] border border-orange-500/15 rounded-xl px-3 py-2 text-orange-50"
              >
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="font-semibold text-orange-300">
                  ₹{item.subtotal}
                </span>
              </div>
            ))}
            <div className="flex justify-between text-sm font-bold pt-2 border-t border-orange-500/15 text-white">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-orange-500/15 pt-4 space-y-2">
        <h3 className="font-semibold text-[11px] text-orange-200/60 uppercase tracking-wider">
          Group Order
        </h3>
        <button
          onClick={createGroupLink}
          className="w-full py-2 rounded-xl bg-[#1c0e08] hover:bg-[#26130b] border border-orange-500/20 text-xs font-medium text-orange-200"
        >
          Share Group Order Link
        </button>
        {groupLink && (
          <div className="text-[11px] bg-[#0b0503] border border-orange-500/20 rounded-xl p-2.5 space-y-2">
            <a
              href={groupLink}
              target="_blank"
              rel="noreferrer"
              className="text-orange-400 underline break-all block"
            >
              {groupLink}
            </a>
            <button
              onClick={() => syncGroup(groupLink.split("/").pop())}
              className="w-full py-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold"
            >
              Pull Friends' Items Into My Cart
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-orange-500/15 pt-4 space-y-3">
        <h3 className="font-semibold text-[11px] text-orange-200/60 uppercase tracking-wider">
          Live Orders
        </h3>
        {orders.length === 0 ? (
          <p className="text-xs text-orange-200/40">No orders placed yet.</p>
        ) : (
          orders.slice(0, 3).map((order) => (
            <OrderTracker key={order.id} order={order} />
          ))
        )}
      </div>
    </aside>
  );
}
