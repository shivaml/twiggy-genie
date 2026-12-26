import React from "react";

export default function HistorySidebar({
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onCompressChat,
  onOpenProfile,
  user,
  onLogout,
}) {
  return (
    <aside className="w-64 bg-[#120804] border-r border-orange-500/15 flex flex-col h-full">
      <div className="p-4 border-b border-orange-500/15 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-orange-600 to-amber-300 shadow shadow-orange-500/40" />
          <span className="font-bold text-white text-base tracking-tight">
            Twiggy Genie
          </span>
        </div>
        <button
          onClick={onNewChat}
          className="px-2.5 py-1 text-xs rounded-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white font-semibold shadow"
        >
          + New
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-orange-200/40 px-2 pb-1">
          Past Conversations
        </div>
        {chats.length === 0 && (
          <p className="text-xs text-orange-200/40 px-2 py-4">No past chats yet.</p>
        )}
        {chats.map((chat) => (
          <div
            key={chat.id}
            className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs cursor-pointer transition ${
              activeChatId === chat.id
                ? "bg-orange-500/20 border border-orange-500/30 text-white"
                : "text-orange-100/70 hover:bg-orange-500/10"
            }`}
            onClick={() => onSelectChat(chat.id)}
          >
            <span className="truncate flex-1 pr-2">
              {chat.isCompressed ? "📦 " : ""}
              {chat.title}
            </span>
            {!chat.isCompressed && (
              <button
                title="Archive & gzip compress chat"
                onClick={(e) => {
                  e.stopPropagation();
                  onCompressChat(chat.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-[10px] px-1.5 py-0.5 rounded bg-orange-500/20 hover:bg-orange-500/40 text-orange-200"
              >
                gz
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="p-3.5 border-t border-orange-500/15 bg-[#0e0603]/80 text-xs space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white truncate">{user?.name}</span>
          <button
            onClick={onOpenProfile}
            className="text-[11px] text-orange-400 hover:text-orange-300 font-medium"
          >
            Edit Profile
          </button>
        </div>
        <div className="text-orange-200/60">
          {user?.city} · {user?.diet} · ₹{user?.budget}
        </div>
        {user?.allergens?.length > 0 && (
          <div className="text-amber-400 text-[11px] truncate">
            Avoid: {user.allergens.join(", ")}
          </div>
        )}
        <button
          onClick={onLogout}
          className="pt-1 text-red-400/80 hover:text-red-300 text-[11px] underline"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}
