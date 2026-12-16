import React, { useEffect, useRef, useState } from "react";
import type { ChatMessage, PeerCardView } from "../types/radio";

interface ChatTabProps {
  visible: boolean;
  messages: ChatMessage[];
  chatTarget: string;
  onChangeChatTarget: (target: string) => void;
  peers: PeerCardView[];
  onSendChat: (text: string, isCard: boolean) => void;
  onPlayBeep: (freq?: number, dur?: number) => void;
}

const QUICK_CARDS = [
  { label: "PULL OVER", value: "PULL OVER" },
  { label: "FUEL LOW", value: "FUEL LOW" },
  { label: "HAZARD", value: "HAZARD AHEAD" },
  { label: "WAIT UP", value: "WAIT UP" },
  { label: "SLOW DOWN", value: "SLOW DOWN" },
  { label: "ALL GOOD", value: "ALL GOOD" }
];

export const ChatTab: React.FC<ChatTabProps> = ({
  visible,
  messages,
  chatTarget,
  onChangeChatTarget,
  peers,
  onSendChat,
  onPlayBeep
}) => {
  const [draft, setDraft] = useState("");
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages]);

  if (!visible) return null;

  const submit = () => {
    if (!draft.trim()) return;
    onSendChat(draft, false);
    setDraft("");
  };

  return (
    <section className="tab-pane" style={{ flex: 1 }}>
      <div className="card" style={{ flex: 1, minHeight: 0 }}>
        <div className="row-between">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)" }}>
            QUICK CARDS &amp; CHAT
          </span>
          <label htmlFor="chatTargetSelect" className="visually-hidden">
            Chat Recipient
          </label>
          <select
            id="chatTargetSelect"
            className="mono field-select"
            style={{ width: "auto", padding: "5px 10px", fontSize: "10px" }}
            value={chatTarget}
            onChange={(e) => onChangeChatTarget(e.target.value)}
          >
            <option value="ALL">TO: GROUP (ALL)</option>
            {peers
              .filter((p) => p.canVoiceSelect)
              .map((p) => (
                <option key={p.peerId} value={p.peerId}>
                  DM: @{p.callsign}
                </option>
              ))}
          </select>
        </div>

        <div className="quick-cards-grid">
          {QUICK_CARDS.map((card) => (
            <button
              key={card.value}
              type="button"
              className="quick-card-btn mono"
              onClick={() => {
                onPlayBeep(1300, 0.04);
                onSendChat(card.value, true);
              }}
            >
              {card.label}
            </button>
          ))}
        </div>

        <div ref={feedRef} className="chat-feed mono">
          {messages.length === 0 ? (
            <div style={{ fontSize: "10px", color: "var(--text-dim)", textAlign: "center" }}>
              NO MESSAGES YET
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="chat-msg">
                <span
                  style={{
                    fontWeight: 800,
                    color: m.isPrivate ? "var(--accent-text)" : "var(--accent-2-text)"
                  }}
                >
                  {m.isPrivate ? "[DM] " : "[GRP] "}
                </span>
                <span style={{ fontWeight: 800 }}>
                  {m.isMe ? "YOU" : m.senderName}:{" "}
                </span>
                <span>{m.isQuickCard ? `[${m.text}]` : m.text}</span>
              </div>
            ))
          )}
        </div>

        <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
          <label htmlFor="chatInput" className="visually-hidden">
            Type chat message
          </label>
          <input
            id="chatInput"
            type="text"
            maxLength={160}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            placeholder="MESSAGE..."
            className="mono field-input"
            style={{ padding: "9px 10px" }}
          />
          <button
            type="button"
            className="tactile-btn btn-emerald mono"
            style={{ padding: "0 16px", fontSize: "11px", minHeight: "38px" }}
            onClick={submit}
          >
            SEND
          </button>
        </div>
      </div>
    </section>
  );
};
