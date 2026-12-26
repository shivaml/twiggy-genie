import React from "react";

export default function VoiceControls({ voice }) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={voice.toggleListening}
        title="Voice input"
        className={`px-3 py-2 rounded-full text-xs font-medium border transition ${
          voice.listening
            ? "bg-orange-500/25 border-orange-400 text-orange-200 animate-pulse"
            : "bg-[#1c0e08] border-orange-500/20 text-orange-200/80 hover:border-orange-400/50"
        }`}
      >
        {voice.listening ? "Listening" : "Mic"}
      </button>
      <button
        type="button"
        onClick={() => voice.setTtsEnabled(!voice.ttsEnabled)}
        title="Read Genie replies aloud"
        className={`px-3 py-2 rounded-full text-xs font-medium border transition ${
          voice.ttsEnabled
            ? "bg-orange-500/20 border-orange-400 text-orange-300"
            : "bg-[#1c0e08] border-orange-500/20 text-orange-200/50 hover:border-orange-400/50"
        }`}
      >
        {voice.ttsEnabled ? "Voice On" : "Voice Off"}
      </button>
    </div>
  );
}
