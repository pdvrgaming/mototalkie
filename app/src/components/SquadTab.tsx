import React, { useEffect, useRef, useState } from "react";
import type { PeerCardView } from "../types/radio";
import { buildJoinUrl } from "../engine/useMotoTalkieEngine";
import { renderQrInto } from "../engine/qr";
import { QrScannerView } from "./QrScannerView";
import { AlertsIcon, MicLiveIcon } from "./Icons";

interface SquadTabProps {
  visible: boolean;
  isHost: boolean;
  rideCode: string;
  lanIp: string;
  wsPort: number;
  qrOpen: boolean;
  onToggleQr: (open: boolean) => void;
  rosterCards: PeerCardView[];
  voiceTarget: string;
  onSetVoiceTarget: (id: string) => void;
  onOpenDm: (peerId: string) => void;
  onRingPeer: (peerId: string) => void;
  onToggleMutePeer: (peerId: string) => void;
  onWarnPeer: (peerId: string) => void;
  onKickPeer: (peerId: string) => void;
  hostLocalAnswerToken: string;
  onProcessHostOffer: (token: string) => Promise<string>;
  onCopyText: (txt: string, label: string) => void;
  onShowBanner: (msg: string, isErr?: boolean, log?: boolean) => void;
}

export const SquadTab: React.FC<SquadTabProps> = ({
  visible,
  isHost,
  rideCode,
  lanIp,
  wsPort,
  qrOpen,
  onToggleQr,
  rosterCards,
  voiceTarget,
  onSetVoiceTarget,
  onOpenDm,
  onRingPeer,
  onToggleMutePeer,
  onWarnPeer,
  onKickPeer,
  hostLocalAnswerToken,
  onProcessHostOffer,
  onCopyText,
  onShowBanner
}) => {
  const hostQrRef = useRef<HTMLDivElement | null>(null);
  const hostAnswerQrRef = useRef<HTMLDivElement | null>(null);
  const [scanningHost, setScanningHost] = useState(false);
  const [showAnswerQr, setShowAnswerQr] = useState(false);
  const [manualOfferInput, setManualOfferInput] = useState("");

  useEffect(() => {
    if (visible && isHost && rideCode && qrOpen && hostQrRef.current) {
      renderQrInto(hostQrRef.current, buildJoinUrl(rideCode, lanIp, wsPort), 144);
    }
  }, [visible, isHost, rideCode, lanIp, wsPort, qrOpen]);

  useEffect(() => {
    if (showAnswerQr && hostLocalAnswerToken && hostAnswerQrRef.current) {
      const ok = renderQrInto(hostAnswerQrRef.current, hostLocalAnswerToken, 204, true);
      onShowBanner(ok ? "SHOW ANSWER QR TO RIDER" : "QR TOO LARGE — USE MANUAL KEY", !ok);
    }
  }, [showAnswerQr, hostLocalAnswerToken, onShowBanner]);

  if (!visible) return null;

  return (
    <section className="tab-pane" style={{ flex: 1 }}>
      {isHost && (
        <div className="card" style={{ padding: "10px 12px" }}>
          <div className="row-between">
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <span className="mono" style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)" }}>
                CH <strong style={{ color: "var(--accent-text)" }}>{rideCode || "----"}</strong>
              </span>
              {lanIp && (
                <span className="mono" style={{ fontSize: "9px", color: "var(--text-dim)" }}>
                  LAN {lanIp}:{wsPort}
                </span>
              )}
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="mini-btn mono"
                style={{ color: "var(--accent-text)" }}
                onClick={() => {
                  if (rideCode) onCopyText(rideCode, "CH CODE");
                }}
              >
                COPY CODE
              </button>
              <button
                type="button"
                className="mini-btn mono"
                style={{ color: "var(--accent-2-text)" }}
                onClick={() => {
                  if (rideCode) onCopyText(buildJoinUrl(rideCode, lanIp, wsPort), "JOIN LINK");
                }}
              >
                COPY LINK
              </button>
              <button
                type="button"
                aria-expanded={qrOpen}
                className="mini-btn mono"
                style={{ color: "var(--accent-text)" }}
                onClick={() => onToggleQr(!qrOpen)}
              >
                {qrOpen ? "HIDE QR" : "SHOW QR"}
              </button>
            </div>
          </div>

          {qrOpen && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                paddingTop: "8px",
                borderTop: "1px solid var(--border-card)"
              }}
            >
              <div ref={hostQrRef} className="qr-box" />
              <details open={!navigator.onLine} style={{ width: "100%", borderTop: "1px solid var(--border-card)", paddingTop: "8px" }}>
                <summary className="mono" style={{ cursor: "pointer", fontSize: "10px", fontWeight: 800, color: "var(--accent-text)" }}>
                  + OFFLINE QR PAIR (NO INTERNET)
                </summary>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                  <button
                    type="button"
                    className="mini-btn mini-btn-amber mono"
                    style={{ padding: "9px" }}
                    onClick={() => setScanningHost(true)}
                  >
                    1. SCAN RIDER QR
                  </button>

                  <QrScannerView
                    active={scanningHost}
                    promptText="POINT CAMERA AT RIDER QR"
                    onStop={() => setScanningHost(false)}
                    onError={(msg) => onShowBanner(msg, true)}
                    onDecoded={async (decoded) => {
                      setScanningHost(false);
                      try {
                        await onProcessHostOffer(decoded);
                        setShowAnswerQr(true);
                      } catch {
                        onShowBanner("NEED RIDER'S '1. SHOW MY QR' CODE", true);
                      }
                    }}
                  />

                  {showAnswerQr && (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                      <div ref={hostAnswerQrRef} className="qr-box" />
                      <span className="mono" style={{ fontSize: "10px", color: "var(--accent-2-text)" }}>
                        RIDER: SCAN THIS ANSWER QR
                      </span>
                    </div>
                  )}

                  <details>
                    <summary className="mono" style={{ cursor: "pointer", fontSize: "10px", color: "var(--text-dim)" }}>
                      MANUAL KEY FALLBACK
                    </summary>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "6px" }}>
                      <textarea
                        rows={2}
                        value={manualOfferInput}
                        onChange={(e) => setManualOfferInput(e.target.value)}
                        placeholder="PASTE RIDER KEY..."
                        className="mono field-textarea"
                        style={{ fontSize: "10px" }}
                      />
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                        <button
                          type="button"
                          className="mini-btn mini-btn-amber mono"
                          onClick={async () => {
                            if (!manualOfferInput.trim()) return onShowBanner("PASTE RIDER KEY FIRST", true);
                            try {
                              await onProcessHostOffer(manualOfferInput.trim());
                              onShowBanner("HOST KEY READY", false);
                            } catch {
                              onShowBanner("INVALID RIDER KEY", true);
                            }
                          }}
                        >
                          GEN KEY
                        </button>
                        <button
                          type="button"
                          className="mini-btn mono"
                          onClick={() => onCopyText(hostLocalAnswerToken, "HOST KEY")}
                        >
                          COPY KEY
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        readOnly
                        value={hostLocalAnswerToken}
                        placeholder="HOST KEY..."
                        className="mono field-textarea"
                        style={{ fontSize: "10px" }}
                      />
                    </div>
                  </details>
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      <div className="crew-top-actions">
        <button
          type="button"
          className="crew-action-orange"
          onClick={() => onRingPeer("ALL")}
          disabled={rosterCards.length <= 1}
        >
          <AlertsIcon size={15} />
          <span>Ring All</span>
        </button>
        <button
          type="button"
          className={`crew-action-green${voiceTarget === "ALL" ? " active" : ""}`}
          onClick={() => {
            onSetVoiceTarget("ALL");
            onShowBanner("VOICE: GROUP (ALL)", false, false);
          }}
        >
          <MicLiveIcon size={15} />
          <span>Voice: All</span>
        </button>
      </div>

      <div className="card" style={{ flex: 1, minHeight: 0 }}>
        <div className="row-between">
          <span className="mono" style={{ fontSize: "11px", fontWeight: 800, color: "var(--accent-2-text)" }}>
            CREW • {rosterCards.length} ONLINE
          </span>
        </div>

        <div className="scroll-list">
          {rosterCards.map((item, index) => {
            const isMe = index === 0 && !item.canVoiceSelect;
            const isVoiceSelected = !isMe && voiceTarget === item.peerId;
            const mutedFlag = item.mutedByHost || item.selfMuted;
            const ringColor = isMe
              ? "#ff7e1b"
              : mutedFlag
              ? "#ef4444"
              : item.connected
              ? "#22c55e"
              : "#3b82f6";
            return (
              <div key={item.peerId} className="roster-item">
                <div className="row-between">
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                    <img
                      src="./img/helmet-avatar.jpg"
                      alt=""
                      aria-hidden="true"
                      className="crew-helmet-avatar"
                      style={{ borderColor: ringColor }}
                    />
                    <span
                      className="mono"
                      style={{
                        fontSize: "13px",
                        fontWeight: 800,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        color: isMe ? "#fb923c" : "var(--text-main)"
                      }}
                    >
                      {item.callsign}
                      {isMe ? " (YOU)" : ""}
                    </span>
                  </div>
                  <span
                    className="mono"
                    style={{
                      fontSize: "10px",
                      fontWeight: 800,
                      color: mutedFlag ? "#f87171" : "#4ade80",
                      flexShrink: 0
                    }}
                  >
                    {item.role} • {mutedFlag ? "✕ Muted" : "● Live"}
                  </span>
                </div>

                {!isMe && (
                  <div className="row-wrap">
                    {item.canVoiceSelect && (
                      <button
                        type="button"
                        className={isVoiceSelected ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
                        onClick={() => {
                          const next = isVoiceSelected ? "ALL" : item.peerId;
                          onSetVoiceTarget(next);
                          onShowBanner(next === "ALL" ? "VOICE: GROUP (ALL)" : `VOICE → @${item.callsign}`, false, false);
                        }}
                      >
                        {isVoiceSelected ? "VOICE: ON" : "VOICE"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="mini-btn mono"
                      style={{ color: "var(--accent-2-text)" }}
                      onClick={() => onOpenDm(item.peerId)}
                    >
                      TEXT
                    </button>
                    <button
                      type="button"
                      className="mini-btn mono"
                      style={{ color: "var(--accent-text)" }}
                      onClick={() => onRingPeer(item.peerId)}
                    >
                      RING
                    </button>
                    {isHost && item.canVoiceSelect && (
                      <>
                        <button
                          type="button"
                          className={item.mutedByHost ? "mini-btn mini-btn-amber mono" : "mini-btn mono"}
                          onClick={() => onToggleMutePeer(item.peerId)}
                        >
                          {item.mutedByHost ? "UNMUTE" : "MUTE"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn mono"
                          style={{ color: "var(--accent-text)" }}
                          onClick={() => onWarnPeer(item.peerId)}
                        >
                          WARN
                        </button>
                        <button
                          type="button"
                          className="mini-btn mono"
                          style={{ color: "#ef4444" }}
                          onClick={() => onKickPeer(item.peerId)}
                        >
                          KICK
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isHost && rosterCards.length <= 1 && (
            <div
              className="mono"
              style={{
                fontSize: "10px",
                color: "var(--text-dim)",
                textAlign: "center",
                padding: "8px",
                border: "1px dashed var(--border-card)",
                borderRadius: "var(--radius-btn)"
              }}
            >
              WAITING FOR RIDERS — AUTO LAN WIFI OR SHARE QR ABOVE
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
