import React, { useState } from "react";
import { apiFetch } from "../lib/api.js";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
export const ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "shellfish",
  "soy",
  "egg",
  "sesame",
];

export default function AuthModal({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("Indiranagar");
  const [diet, setDiet] = useState("veg");
  const [selectedAllergens, setSelectedAllergens] = useState(["peanut"]);
  const [budget, setBudget] = useState(500);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function toggleAllergen(item) {
    setSelectedAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  }

  async function handleSendOtp() {
    setError("");
    if (!email.includes("@")) {
      setError("Enter a valid email first.");
      return;
    }
    const res = await apiFetch("/api/auth/request-otp", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setOtpSent(true);
    setDevOtpHint(res.devOtp || "");
  }

  async function handleVerifyOtp() {
    setError("");
    try {
      await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, code: otpCode }),
      });
      setOtpVerified(true);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        onAuth(res.token, res.user);
      } else {
        if (!otpVerified) {
          setError("Please verify your email OTP first.");
          setLoading(false);
          return;
        }
        const res = await apiFetch("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            name,
            city,
            address,
            diet,
            allergens: selectedAllergens,
            budget: Number(budget),
          }),
        });
        onAuth(res.token, res.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#0b0503] bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.22),_transparent_60%)]">
      <div className="w-full max-w-md bg-[#160b06]/90 backdrop-blur-xl border border-orange-500/20 rounded-3xl p-6 shadow-2xl shadow-orange-950/40">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-orange-600 via-orange-400 to-amber-300 shadow-lg shadow-orange-500/40" />
          <div>
            <h1 className="text-xl font-bold text-white">Twiggy Genie</h1>
            <p className="text-xs text-orange-200/60">
              AI Food Assistant across 6 Indian cities
            </p>
          </div>
        </div>

        <div className="flex gap-2 my-5 bg-[#0e0603] p-1 rounded-xl border border-orange-500/15">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
              mode === "login"
                ? "bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow"
                : "text-orange-200/60 hover:text-white"
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
              mode === "signup"
                ? "bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow"
                : "text-orange-200/60 hover:text-white"
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "signup" && (
            <input
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white placeholder-orange-200/30 focus:outline-none focus:border-orange-500"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}

          <div className="flex gap-2">
            <input
              type="email"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white placeholder-orange-200/30 focus:outline-none focus:border-orange-500"
              placeholder="Email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setOtpVerified(false);
              }}
              required
            />
            {mode === "signup" && !otpVerified && (
              <button
                type="button"
                onClick={handleSendOtp}
                className="px-3 py-2 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-xs font-semibold text-orange-300"
              >
                {otpSent ? "Resend" : "Send OTP"}
              </button>
            )}
          </div>

          {mode === "signup" && otpSent && !otpVerified && (
            <div className="space-y-1.5 bg-[#0e0603] border border-orange-500/20 rounded-xl p-3">
              {devOtpHint && (
                <p className="text-[11px] text-emerald-400">
                  Local Dev OTP: <strong>{devOtpHint}</strong>
                </p>
              )}
              <div className="flex gap-2">
                <input
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#1a0d07] border border-orange-500/20 text-xs text-white"
                  placeholder="Enter 6-digit OTP"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Verify
                </button>
              </div>
            </div>
          )}

          {mode === "signup" && otpVerified && (
            <p className="text-xs text-emerald-400">Email verified via OTP</p>
          )}

          <input
            type="password"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white placeholder-orange-200/30 focus:outline-none focus:border-orange-500"
            placeholder="Password (min 4 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {mode === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <select
                  className="px-3 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  className="px-3 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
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

              <div className="grid grid-cols-3 gap-2">
                <input
                  className="col-span-2 px-3 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
                  placeholder="Delivery address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <input
                  type="number"
                  className="px-3 py-2.5 rounded-xl bg-[#0e0603] border border-orange-500/20 text-sm text-white"
                  placeholder="Budget ₹"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] text-orange-200/70 font-medium">
                  Allergens (select any to block):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((item) => {
                    const active = selectedAllergens.includes(item);
                    return (
                      <label
                        key={item}
                        className={`cursor-pointer px-2.5 py-1 rounded-full text-[11px] border transition ${
                          active
                            ? "bg-orange-500/25 border-orange-400 text-orange-200 font-medium"
                            : "bg-[#0e0603] border-orange-500/15 text-orange-200/50 hover:border-orange-500/40"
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
            </>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 font-semibold text-sm text-white shadow-lg shadow-orange-600/30 disabled:opacity-50"
          >
            {loading ? "Please wait..." : mode === "login" ? "Log In" : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
