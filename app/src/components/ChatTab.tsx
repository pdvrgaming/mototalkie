import React, { useEffect, useRef, useState } from "react";
import type { ChatMessage, PeerCardView } from "../types/radio";
import {
  AllGoodCardIcon,
  FuelLowCardIcon,
  PullOverCardIcon,
  SlowDownCardIcon,
  WaitUpCardIcon,
  WarnTriangleIcon
} from "./Icons";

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
  { label: "PULL OVER", value: "PULL OVER", tone: "qc-red", icon: <PullOverCardIcon /> },
  { label: "FUEL LOW", value: "FUEL LOW", tone: "qc-amber", icon: <FuelLowCardIcon /> },
  { label: "HAZARD", value: "HAZARD AHEAD", tone: "qc-yellow", icon: <WarnTriangleIcon size={20} color="#111827" /> },
  { label: "WAIT UP", value: "WAIT UP", tone: "qc-blue", icon: <WaitUpCardIcon /> },
  { label: "SLOW DOWN", value: "SLOW DOWN", tone: "qc-green", icon: <SlowDownCardIcon /> },
  { label: "ALL GOOD", value: "ALL GOOD", tone: "qc-purple", icon: <AllGoodCardIcon /> }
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
      <div className="row-between" style={{ flexShrink: 0 }}>
        <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)" }}>
          TAP CARD OR MESSAGE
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
          <option value="ALL">To: Group (All)</option>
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
            className={`quick-card-btn ${card.tone}`}
            onClick={() => {
              onPlayBeep(1300, 0.04);
              onSendChat(card.value, true);
            }}
          >
            {card.icon}
            <span>{card.label}</span>
          </button>
        ))}
      </div>

      <div className="card" style={{ flex: 1, minHeight: 0, padding: "10px" }}>
        <div ref={feedRef} className="chat-feed">
          {messages.length === 0 ? (
            <div className="mono" style={{ fontSize: "10px", color: "var(--text-dim)", textAlign: "center", margin: "auto 0" }}>
              NO MESSAGES YET
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.isMe ? "me" : "them"}`}>
                <div className="chat-bubble-meta">
                  {m.isPrivate ? "[DM] " : ""}
                  {m.isMe ? "YOU" : m.senderName}
                </div>
                <div>{m.isQuickCard ? `[${m.text}]` : m.text}</div>
              </div>
            ))
          )}
        </div>

        <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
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
            placeholder="Type a message..."
            className="field-input"
            style={{ padding: "10px 12px" }}
          />
          <button
            type="button"
            className="btn-send-orange"
            onClick={submit}
          >
            Send
          </button>
        </div>
      </div>
    </section>
  );
};
