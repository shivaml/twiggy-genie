import React, { useState, useEffect } from "react";
import { apiFetch } from "../lib/api.js";
import { useWebSocket } from "../hooks/useWebSocket.js";

export default function GroupCartPage({ code }) {
  const [group, setGroup] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestId, setSelectedRestId] = useState("");
  const [menu, setMenu] = useState([]);
  const [friendName, setFriendName] = useState("");
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch(`/api/group/${code}`),
      apiFetch("/api/public/restaurants"),
    ])
      .then(([g, r]) => {
        setGroup(g);
        const list = r.restaurants || [];
        setRestaurants(list);
        const initialRest = g.restaurantId || list[0]?.id || "";
        setSelectedRestId(initialRest);
      })
      .catch((err) => setError(err.message));
  }, [code]);

  useEffect(() => {
    if (!selectedRestId) return;
    apiFetch(`/api/public/restaurants/${selectedRestId}/menu`)
      .then((res) => setMenu(res.dishes || []))
      .catch((err) => setError(err.message));
  }, [selectedRestId]);

  useWebSocket({
    groupCode: code,
    onMessage: (msg) => {
      if (msg.type === "group_cart_updated") {
        setGroup(msg.group);
        if (msg.group?.restaurantId) {
          setSelectedRestId(msg.group.restaurantId);
        }
      }
    },
  });

  async function handleAddDish(dishId) {
    setError("");
    if (!friendName.trim()) {
      setError("Please enter your name first.");
      return;
    }
    try {
      const updated = await apiFetch(`/api/group/${code}/items`, {
        method: "POST",
        body: JSON.stringify({
          addedByName: friendName.trim(),
          dishId,
          quantity: 1,
        }),
      });
      setGroup(updated);
    } catch (err) {
      setError(err.message);
    }
  }

  const visibleDishes = menu.filter((d) => {
    if (vegOnly && d.vegType !== "veg") return false;
    if (search && !d.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 flex justify-center">
      <div className="w-full max-w-3xl grid md:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h1 className="text-xl font-bold text-orange-400">
              Group Order · {code}
            </h1>
            <p className="text-xs text-slate-400">
              Pick a restaurant and tap Add — updates sync live via WebSockets.
            </p>
          </div>

          <input
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
            placeholder="Your name (e.g. Rahul)"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
          />

          <select
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
            value={selectedRestId}
            disabled={Boolean(group?.restaurantId)}
            onChange={(e) => setSelectedRestId(e.target.value)}
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.city} · {r.cuisine})
              </option>
            ))}
          </select>

          <div className="flex gap-2 items-center">
            <input
              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs"
              placeholder="Search dishes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label className="text-xs flex items-center gap-1.5 text-slate-300">
              <input
                type="checkbox"
                checked={vegOnly}
                onChange={(e) => setVegOnly(e.target.checked)}
              />
              Veg only
            </label>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {visibleDishes.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium text-slate-200">{d.name}</div>
                  <div className="text-slate-400">
                    {d.vegType} · Spice {d.spiceLevel}/5 · ₹{d.price}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddDish(d.id)}
                  className="px-2.5 py-1 rounded bg-orange-500 hover:bg-orange-600 text-white font-medium"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 h-fit">
          <h2 className="text-sm font-semibold text-slate-200">
            Shared Cart ({group?.items?.length || 0} items)
          </h2>
          {group?.items?.map((item) => (
            <div
              key={item.id}
              className="flex justify-between text-xs bg-slate-800 rounded-lg px-3 py-2"
            >
              <span>
                <strong className="text-orange-300">{item.addedByName}:</strong>{" "}
                {item.dishName} × {item.quantity}
              </span>
              <span>₹{item.price * item.quantity}</span>
            </div>
          ))}
          <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-800">
            <span>Total</span>
            <span>₹{group?.total || 0}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
