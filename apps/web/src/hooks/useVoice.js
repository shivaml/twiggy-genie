import { useState, useRef } from "react";

export function useVoice({ onTranscript }) {
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef(null);
  const latestTextRef = useRef("");
  const sentRef = useRef(false);

  const SpeechRecognition =
    typeof window !== "undefined" &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  function toggleListening() {
    setVoiceError("");
    setInterimText("");

    if (!SpeechRecognition) {
      const msg = "Voice input needs Chrome, Edge, or Safari on HTTPS/localhost.";
      setVoiceError(msg);
      alert(msg);
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    latestTextRef.current = "";
    sentRef.current = false;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (e) => {
      const fullText = Array.from(e.results || [])
        .map((r) => r[0]?.transcript || "")
        .join(" ")
        .trim();

      latestTextRef.current = fullText;
      setInterimText(fullText);

      const last = e.results?.[e.results.length - 1];
      if (last?.isFinal && fullText && !sentRef.current) {
        sentRef.current = true;
        setInterimText("");
        onTranscript?.(fullText);
      }
    };

    recognition.onerror = (e) => {
      const err = e?.error || "unknown";
      if (err === "not-allowed" || err === "service-not-allowed") {
        setVoiceError("Mic permission denied. Allow Microphone in your browser & macOS settings.");
      } else if (err === "no-speech") {
        setVoiceError("No speech detected. Try speaking again.");
      } else if (err === "network") {
        setVoiceError("Speech service network error (try Chrome/Safari).");
      } else {
        setVoiceError(`Voice error: ${err}`);
      }
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
      if (!sentRef.current && latestTextRef.current) {
        sentRef.current = true;
        onTranscript?.(latestTextRef.current);
      }
      latestTextRef.current = "";
      setInterimText("");
    };

    try {
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch (err) {
      setVoiceError(err.message || "Could not start microphone.");
      setListening(false);
    }
  }

  function speak(text) {
    if (!ttsEnabled || typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-IN";
    window.speechSynthesis.speak(utter);
  }

  return {
    listening,
    interimText,
    voiceError,
    ttsEnabled,
    setTtsEnabled,
    toggleListening,
    speak,
    supported: Boolean(SpeechRecognition),
  };
}
