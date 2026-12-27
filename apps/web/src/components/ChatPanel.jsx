import React, { useState, useRef, useEffect } from "react";
import VoiceControls from "./VoiceControls.jsx";

const POPULAR_PICKS = [
  {
    title: "Veg Bowl",
    subtitle: "Light & fresh",
    img: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&q=80",
    prompt: "Suggest a light, high-rated veg meal under my budget",
  },
  {
    title: "Spicy Paneer",
    subtitle: "Under ₹300 · 30m",
    img: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=200&q=80",
    prompt: "Order something spicy veg under ₹300 arriving in 30 minutes",
  },
  {
    title: "Rice Bowl",
    subtitle: "Hinglish Order",
    img: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&q=80",
    prompt: "300 ke andar kuch spicy aur tasty veg mangwa do",
  },
  {
    title: "Masala Dosa",
    subtitle: "South Indian",
    img: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=200&q=80",
    prompt: "Find a top-rated South Indian dosa near me",
  },
  {
    title: "Weather Special",
    subtitle: "Time & mood",
    img: "https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=200&q=80",
    prompt: "What would you recommend right now based on the weather and time?",
  },
];

export default function ChatPanel({
  user,
  messages,
  streaming,
  liveTools,
  weather,
  onSend,
  voice,
}) {
  const [input, setInput] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveTools, streaming]);

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim() || streaming) return;
    onSend(input.trim());
    setInput("");
  }

  return (
    <section className="relative flex-1 flex flex-col h-full bg-[#0b0503] bg-[radial-gradient(ellipse_at_top,_rgba(234,88,12,0.18),_transparent_55%)] dot-grid">
      <header className="px-5 py-3 border-b border-orange-500/15 bg-[#120804]/80 backdrop-blur flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5">
          <span className="px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/25 text-orange-200 font-medium">
            Welcome, {user?.name?.split(" ")[0] || "Foodie"}
          </span>
          <span className="text-orange-200/50 hidden sm:inline">
            AI Food Assistant · English & Hinglish
          </span>
        </div>
        {weather && (
          <span className="px-3 py-1 rounded-full bg-[#1d0e07] border border-orange-500/20 text-orange-200">
            {user?.city}: {weather}
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-7 py-6">
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                What's on your mind?
                <br />
                <span className="text-orange-300/90">
                  I'll find the perfect meal.
                </span>
              </h2>
            </div>

            <div
              onClick={voice.toggleListening}
              title="Tap to speak to Genie"
              className="cursor-pointer w-28 h-28 rounded-full bg-gradient-to-tr from-orange-700 via-orange-500 to-amber-300 genie-orb flex items-center justify-center"
            >
              <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-300/40 to-orange-900/60 backdrop-blur-sm" />
            </div>

            <div className="w-full space-y-2.5 overflow-hidden">
              <p className="text-[11px] uppercase tracking-wider text-orange-200/50 font-medium">
                Popular Picks · Tap to order
              </p>
              <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
                <div className="popular-marquee gap-3 py-1">
                  {[...POPULAR_PICKS, ...POPULAR_PICKS].map((pick, i) => (
                    <button
                      key={`${pick.title}-${i}`}
                      type="button"
                      onClick={() => onSend(pick.prompt)}
                      className="w-32 shrink-0 text-center p-2.5 rounded-2xl bg-[#180c06]/95 hover:bg-[#271309] border border-orange-500/20 hover:border-orange-400/60 transition shadow-lg group"
                    >
                      <img
                        src={pick.img}
                        alt={pick.title}
                        className="w-16 h-16 mx-auto rounded-full object-cover border-2 border-orange-500/40 group-hover:scale-105 transition"
                      />
                      <div className="text-xs font-semibold text-orange-100 mt-2 truncate">
                        {pick.title}
                      </div>
                      <div className="text-[10px] text-orange-200/55 truncate">
                        {pick.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div
            key={m.id || idx}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div className="flex items-end gap-2 max-w-xl">
              {m.role !== "user" && (
                <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-orange-600 to-amber-300 shrink-0 mb-1 shadow shadow-orange-500/40" />
              )}
              <div
                className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow ${
                  m.role === "user"
                    ? "bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-br-sm"
                    : "bg-[#1a0d07]/95 border border-orange-500/20 text-orange-50 rounded-bl-sm"
                }`}
              >
                {m.content}
              </div>
            </div>

            {Array.isArray(m.toolCalls) && m.toolCalls.length > 0 && (
              <details className="mt-1.5 ml-8 max-w-xl text-xs text-orange-200/70 bg-[#140a05] border border-orange-500/20 rounded-xl px-3 py-1.5">
                <summary className="cursor-pointer font-medium text-orange-300">
                  MCP Tool Trace ({m.toolCalls.length})
                </summary>
                <div className="mt-2 space-y-1.5">
                  {m.toolCalls.map((t, i) => (
                    <div key={i} className="border-t border-orange-500/15 pt-1">
                      <span className="text-orange-400 font-mono">{t.name}</span>{" "}
                      <span className="text-orange-200/50 font-mono">
                        {JSON.stringify(t.args)}
                      </span>
                      {t.isError && (
                        <span className="ml-2 text-red-400">(Blocked/Error)</span>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}

        {streaming && (
          <div className="flex flex-col items-start space-y-1.5 ml-8">
            {liveTools.map((t, i) => (
              <div
                key={i}
                className="text-xs font-mono px-3 py-1 rounded-full bg-[#1a0d07] border border-orange-500/25 text-orange-300"
              >
                Running {t.name}({JSON.stringify(t.args)})...
              </div>
            ))}
            <div className="text-xs text-orange-300/70 animate-pulse">
              Genie is checking menus & guardrails...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {voice.listening && (
        <div className="absolute inset-0 z-30 bg-[#0b0503]/95 backdrop-blur-md flex flex-col items-center justify-center space-y-6">
          <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-orange-600 via-orange-400 to-amber-300 genie-orb flex items-center justify-center">
            <span className="text-white font-semibold text-sm">Listening</span>
          </div>
          <p className="text-sm text-orange-200/80">
            {voice.interimText || "Genie is listening... speak your order"}
          </p>
          <button
            type="button"
            onClick={voice.toggleListening}
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-600 text-white text-xs font-semibold shadow-lg shadow-orange-500/30"
          >
            Stop Listening
          </button>
        </div>
      )}

      {voice.voiceError && (
        <div className="px-4 py-1.5 bg-red-950/70 border-t border-red-500/30 text-xs text-red-300 text-center">
          {voice.voiceError}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-orange-500/15 bg-[#120804]/90 backdrop-blur flex items-center gap-2"
      >
        <VoiceControls voice={voice} />
        <input
          className="flex-1 px-4 py-2.5 rounded-full bg-[#1c0e08] border border-orange-500/25 text-sm text-white placeholder-orange-200/40 focus:outline-none focus:border-orange-400"
          placeholder="Tell me what you're craving..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="px-5 py-2.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white text-sm font-semibold shadow shadow-orange-500/30 disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </section>
  );
}
