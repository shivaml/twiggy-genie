import React, { useState } from "react";
import { apiFetch } from "../lib/api.js";
import { ALLERGENS } from "./AuthModal.jsx";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];

export default function ProfileModal({ user, token, onClose, onSaved }) {
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [address, setAddress] = useState(user.address || "");
  const [diet, setDiet] = useState(user.diet || "veg");
  const [allergens, setAllergens] = useState(user.allergens || []);
  const [budget, setBudget] = useState(user.budget || 500);
  const [saving, setSaving] = useState(false);

  function toggleAllergen(item) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch(
        "/api/auth/me",
        {
          method: "PATCH",
          body: JSON.stringify({
            city,
            address,
            diet,
            allergens,
            budget: Number(budget),
          }),
        },
        token
      );
      onSaved(res.user);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="w-full max-w-md bg-[#160b06] border border-orange-500/25 rounded-3xl p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Edit Profile & Guardrails</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-orange-200/60 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] text-orange-200/60">City</label>
            <select
              className="w-full mt-1 px-3 py-2 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-orange-200/60">Diet</label>
            <select
              className="w-full mt-1 px-3 py-2 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
            >
              {DIETS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="text-[11px] text-orange-200/60">Address</label>
            <input
              className="w-full mt-1 px-3 py-2 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div>
            <label className="text-[11px] text-orange-200/60">Budget (₹)</label>
            <input
              type="number"
              className="w-full mt-1 px-3 py-2 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] text-orange-200/60 block mb-1.5">
            Allergens
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((item) => {
              const active = allergens.includes(item);
              return (
                <label
                  key={item}
                  className={`cursor-pointer px-2.5 py-1 rounded-full text-[11px] border ${
                    active
                      ? "bg-orange-500/25 border-orange-400 text-orange-200"
                      : "bg-[#0e0603] border-orange-500/15 text-orange-200/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={active}
                    onChange={() => toggleAllergen(item)}
                  />
                  {item.replace("_", " ")}
                </label>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 font-semibold text-sm text-white"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
