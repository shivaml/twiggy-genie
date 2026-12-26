import { useEffect, useRef } from "react";
import { API_BASE } from "../lib/api.js";

export function useWebSocket({ token, groupCode, onMessage }) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!token && !groupCode) return;

    const wsBase = API_BASE.replace(/^http/, "ws");
    const params = new URLSearchParams();
    if (token) params.set("token", token);
    if (groupCode) params.set("group", groupCode);

    const ws = new WebSocket(`${wsBase}/ws?${params.toString()}`);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handlerRef.current?.(data);
      } catch {
        // ignore malformed frames
      }
    };

    return () => ws.close();
  }, [token, groupCode]);
}
