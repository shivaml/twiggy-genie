import React from "react";

const STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export default function OrderTracker({ order }) {
  const currentIdx = Math.max(0, STEPS.indexOf(order.status));
  const progressPct = Math.round((currentIdx / (STEPS.length - 1)) * 100);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
      <div className="flex justify-between text-xs">
        <span className="font-mono text-slate-400">
          #{order.id.slice(0, 8)} · {order.restaurantId}
        </span>
        <span className="font-semibold text-orange-400">₹{order.total}</span>
      </div>

      {order.status === "CANCELLED" ? (
        <div className="text-xs text-red-400 font-medium">CANCELLED</div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-1">
            {STEPS.map((step, i) => (
              <div
                key={step}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= currentIdx ? "bg-emerald-500" : "bg-slate-800"
                }`}
              />
            ))}
          </div>

          <div className="relative h-5 bg-slate-900 rounded-md px-2 flex items-center justify-between text-[10px] text-slate-400 border border-slate-800">
            <span>Kitchen</span>
            <span
              className="text-orange-400 font-semibold transition-all duration-500"
              style={{ marginLeft: `${Math.min(progressPct, 75)}%` }}
            >
              {order.status === "DELIVERED" ? "Delivered" : "Rider"}
            </span>
            <span>You</span>
          </div>

          <div className="flex justify-between items-center text-[11px] text-slate-300">
            <span>{order.status.replaceAll("_", " ")}</span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.restaurantId + " food delivery")}`}
              target="_blank"
              rel="noreferrer"
              className="text-orange-400 hover:underline"
            >
              Open Map · ETA {order.etaMinutes}m
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
