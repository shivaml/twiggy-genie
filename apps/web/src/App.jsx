import React, { useState, useEffect } from "react";
import Home from "./pages/Home.jsx";
import GroupCartPage from "./pages/GroupCartPage.jsx";
import { apiFetch } from "./lib/api.js";

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("twiggy_token") || "");
  const [user, setUser] = useState(null);

  const path = window.location.pathname;
  const groupMatch = path.match(/^\/group\/([A-Za-z0-9]+)$/);

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    apiFetch("/api/auth/me", {}, token)
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem("twiggy_token");
        setToken("");
        setUser(null);
      });
  }, [token]);

  function handleAuth(newToken, newUser) {
    localStorage.setItem("twiggy_token", newToken);
    setToken(newToken);
    setUser(newUser);
  }

  function handleLogout() {
    localStorage.removeItem("twiggy_token");
    setToken("");
    setUser(null);
  }

  if (groupMatch) {
    return <GroupCartPage code={groupMatch[1]} token={token} />;
  }

  return (
    <Home
      token={token}
      user={user}
      setUser={setUser}
      onAuth={handleAuth}
      onLogout={handleLogout}
    />
  );
}
