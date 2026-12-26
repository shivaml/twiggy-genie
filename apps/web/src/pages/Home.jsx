import React, { useState, useEffect, useCallback } from "react";
import AuthModal from "../components/AuthModal.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import HistorySidebar from "../components/HistorySidebar.jsx";
import ChatPanel from "../components/ChatPanel.jsx";
import CartPanel from "../components/CartPanel.jsx";
import { apiFetch, streamChat } from "../lib/api.js";
import { useWebSocket } from "../hooks/useWebSocket.js";
import { useVoice } from "../hooks/useVoice.js";

export default function Home({ token, user, setUser, onAuth, onLogout }) {
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [cart, setCart] = useState(null);
  const [orders, setOrders] = useState([]);
  const [weather, setWeather] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveTools, setLiveTools] = useState([]);
  const [showProfile, setShowProfile] = useState(false);

  const refreshData = useCallback(async () => {
    if (!token) return;
    const [chatsRes, cartRes, ordersRes, weatherRes] = await Promise.all([
      apiFetch("/api/chats", {}, token),
      apiFetch("/api/cart", {}, token),
      apiFetch("/api/orders", {}, token),
      apiFetch("/api/weather", {}, token),
    ]);
    setChats(chatsRes.chats || []);
    setCart(cartRes);
    setOrders(ordersRes.orders || []);
    setWeather(weatherRes.weather || "");
  }, [token]);

  useEffect(() => {
    if (token && user) refreshData();
  }, [token, user, refreshData]);

  useWebSocket({
    token,
    onMessage: (msg) => {
      if (msg.type === "cart_updated") {
        setCart(msg.cart);
      } else if (msg.type === "order_status") {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Live Order Update (#${msg.orderId.slice(0, 8)}): ${msg.status.replaceAll("_", " ")} (ETA ${msg.etaMinutes} min)`,
          },
        ]);
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === msg.orderId);
          if (!exists) {
            refreshData();
            return prev;
          }
          return prev.map((o) =>
            o.id === msg.orderId
              ? { ...o, status: msg.status, etaMinutes: msg.etaMinutes }
              : o
          );
        });
      }
    },
  });

  async function handleSelectChat(chatId) {
    setActiveChatId(chatId);
    const res = await apiFetch(`/api/chats/${chatId}`, {}, token);
    setMessages(res.messages || []);
  }

  function handleNewChat() {
    setActiveChatId(null);
    setMessages([]);
  }

  async function handleCompressChat(chatId) {
    await apiFetch(`/api/chats/${chatId}/compress`, { method: "POST" }, token);
    refreshData();
  }

  async function handleSend(text) {
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setStreaming(true);
    setLiveTools([]);

    const collectedTools = [];
    let resolvedChatId = activeChatId;

    try {
      await streamChat({
        message: text,
        conversationId: activeChatId,
        token,
        onEvent: (ev) => {
          if (ev.type === "meta") {
            resolvedChatId = ev.conversationId;
            setActiveChatId(ev.conversationId);
          } else if (ev.type === "tool_call") {
            setLiveTools((prev) => [...prev, { name: ev.name, args: ev.args }]);
          } else if (ev.type === "tool_result") {
            collectedTools.push({
              name: ev.name,
              args: ev.args,
              result: ev.result,
              isError: ev.isError,
            });
          } else if (ev.type === "text") {
            setMessages((prev) => [
              ...prev,
              { role: "assistant", content: ev.text, toolCalls: collectedTools },
            ]);
            voice.speak(ev.text);
          } else if (ev.type === "error") {
            setMessages((prev) => [
              ...prev,
              { role: "assistant", content: `Error: ${ev.error}` },
            ]);
          }
        },
      });
      await refreshData();
      if (resolvedChatId) setActiveChatId(resolvedChatId);
    } finally {
      setStreaming(false);
      setLiveTools([]);
    }
  }

  const voice = useVoice({
    onTranscript: (spokenText) => handleSend(spokenText),
  });

  if (!token || !user) {
    return <AuthModal onAuth={onAuth} />;
  }

  return (
    <main className="h-screen w-screen flex overflow-hidden bg-[#0b0503]">
      <HistorySidebar
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onCompressChat={handleCompressChat}
        onOpenProfile={() => setShowProfile(true)}
        user={user}
        onLogout={onLogout}
      />
      <ChatPanel
        user={user}
        messages={messages}
        streaming={streaming}
        liveTools={liveTools}
        weather={weather}
        onSend={handleSend}
        voice={voice}
      />
      <CartPanel
        cart={cart}
        orders={orders}
        token={token}
        onRefreshCart={refreshData}
      />
      {showProfile && (
        <ProfileModal
          user={user}
          token={token}
          onClose={() => setShowProfile(false)}
          onSaved={(updated) => {
            setUser(updated);
            refreshData();
          }}
        />
      )}
    </main>
  );
}
