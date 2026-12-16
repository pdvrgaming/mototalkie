import React, { useEffect, useRef, useState } from "react";
import type { DiscoveredRide, ScreenName, TxMode } from "../types/radio";
import { renderQrInto } from "../engine/qr";
import { QrScannerView } from "./QrScannerView";
import { MicLiveIcon, MicMutedIcon, SearchIcon, WifiBroadcastIcon } from "./Icons";

interface RadioTabProps {
  visible: boolean;
  screen: ScreenName;
  isHost: boolean;
  peerCount: number;
  callsign: string;
  onChangeCallsign: (val: string) => void;
  onHostTx: () => void;
  onScanRx: () => void;
  discoveredRides: DiscoveredRide[];
  onSweepHosts: () => void;
  joinCodeInput: string;
  onChangeJoinCode: (val: string) => void;
  onJoinByCode: (code: string, hostId?: string | null) => void;
  manualHostIp: string;
  onChangeManualHostIp: (val: string) => void;
  onConnectHostIp: (ip: string) => void;
  onConnectDirectWs: (ip: string, port?: number) => void;
  onCancelJoin: () => void;
  clientLocalOfferToken: string;
  onPrepareClientOffer: () => Promise<string>;
  onAcceptClientAnswer: (token: string) => Promise<void>;
  txMode: TxMode;
  onSetTxMode: (m: TxMode) => void;
  transmitting: boolean;
  forceMutedByHost: boolean;
  onToggleContinuousMute: () => void;
  onPressPtt: () => void;
  onReleasePtt: () => void;
  voiceTargetLabel: string;
  onJumpToQr: () => void;
  onRequestDisconnect: () => void;
  onShowBanner: (msg: string, isErr?: boolean, log?: boolean) => void;
  onCopyText: (txt: string, label: string) => void;
}

export const RadioTab: React.FC<RadioTabProps> = ({
  visible,
  screen,
  isHost,
  peerCount,
  callsign,
  onChangeCallsign,
  onHostTx,
  onScanRx,
  discoveredRides,
  onSweepHosts,
  joinCodeInput,
  onChangeJoinCode,
  onJoinByCode,
  manualHostIp,
  onChangeManualHostIp,
  onConnectHostIp,
  onConnectDirectWs,
  onCancelJoin,
  clientLocalOfferToken,
  onPrepareClientOffer,
  onAcceptClientAnswer,
  txMode,
  onSetTxMode,
  transmitting,
  forceMutedByHost,
  onToggleContinuousMute,
  onPressPtt,
  onReleasePtt,
  voiceTargetLabel,
  onJumpToQr,
  onRequestDisconnect,
  onShowBanner,
  onCopyText
}) => {
  const [offlineDetailsOpen, setOfflineDetailsOpen] = useState(!navigator.onLine);
  const [showClientQr, setShowClientQr] = useState(false);
  const [scanningCamera, setScanningCamera] = useState(false);
  const [manualAnswerInput, setManualAnswerInput] = useState("");
  const qrBoxRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (showClientQr && clientLocalOfferToken && qrBoxRef.current) {
      const ok = renderQrInto(qrBoxRef.current, clientLocalOfferToken, 204, true);
      onShowBanner(ok ? "OFFLINE QR READY FOR HOST TO SCAN" : "QR TOO LARGE — USE MANUAL KEY", !ok);
    }
  }, [showClientQr, clientLocalOfferToken, onShowBanner]);

  useEffect(() => {
    if (screen !== "JOIN") {
      setScanningCamera(false);
    }
  }, [screen]);

  if (!visible) return null;

  const pttRingClass = `ptt-outer-ring${!forceMutedByHost && transmitting ? " on-air" : ""}`;
  let txBtnClass = "tx-circle ";
  let txMainLabel = "";
  let txSubLabel = "";
  let showLiveIcon = true;

  if (forceMutedByHost) {
    txBtnClass += "tx-muted-host";
    txMainLabel = "HOST MUTED";
    txSubLabel = "LOCKED";
    showLiveIcon = false;
  } else if (txMode === "CONTINUOUS") {
    if (transmitting) {
      txBtnClass += "tx-red-live";
      txMainLabel = "TX OPEN";
      txSubLabel = "TAP TO MUTE";
      showLiveIcon = true;
    } else {
      txBtnClass += "tx-red-standby";
      txMainLabel = "TX MUTED";
      txSubLabel = "TAP TO OPEN";
      showLiveIcon = false;
    }
  } else {
    if (transmitting) {
      txBtnClass += "tx-red-live pressed";
      txMainLabel = "ON AIR";
      txSubLabel = "RELEASE";
      showLiveIcon = true;
    } else {
      txBtnClass += "tx-red-standby";
      txMainLabel = "HOLD TO TALK";
      txSubLabel = "PTT STANDBY";
      showLiveIcon = false;
    }
  }

  return (
    <section className="tab-pane" style={{ flex: screen === "INTERCOM" ? 1 : undefined }}>
      {screen === "HOME" && (
        <div className="tab-pane">
          <div className="card">
            <div className="row-between">
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
                CALLSIGN
              </span>
              <span className="mono" style={{ fontSize: "10px", color: "var(--text-dim)" }}>
                LOCAL P2P
              </span>
            </div>
            <label htmlFor="callsignInput" className="visually-hidden">
              Unit Callsign
            </label>
            <input
              id="callsignInput"
              type="text"
              maxLength={12}
              value={callsign}
              onChange={(e) => onChangeCallsign(e.target.value)}
              placeholder="CALLSIGN (E.G. RIDER-1)"
              className="mono field-input"
              style={{ color: "var(--accent-text)", textTransform: "uppercase" }}
            />
          </div>

          <div className="circle-actions-row">
            <div className="circle-bezel-sm">
              <button type="button" className="circle-btn-sm circle-host" onClick={onHostTx}>
                <WifiBroadcastIcon />
                <span className="mono">HOST TX</span>
              </button>
            </div>
            <div className="circle-bezel-sm">
              <button type="button" className="circle-btn-sm circle-scan" onClick={onScanRx}>
                <SearchIcon />
                <span className="mono">SCAN RX</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {screen === "JOIN" && (
        <div className="tab-pane">
          <div className="card">
            <div className="row-between">
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)" }}>
                NEARBY HOSTS
              </span>
              <button type="button" className="mini-btn mono" style={{ color: "var(--accent-2-text)" }} onClick={onSweepHosts}>
                SWEEP
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", minHeight: "44px", justifyContent: "center" }}>
              {discoveredRides.length === 0 ? (
                <div className="mono" style={{ fontSize: "11px", color: "var(--text-dim)", textAlign: "center" }}>
                  SEARCHING... ENTER CODE OR USE OFFLINE QR
                </div>
              ) : (
                discoveredRides.map((ride) => (
                  <div
                    key={ride.hostId}
                    className="roster-item"
                    style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
                  >
                    <div>
                      <div className="mono" style={{ fontSize: "14px", fontWeight: 800, color: "var(--accent-text)" }}>
                        CH-{ride.rideCode}
                      </div>
                      <div className="mono" style={{ fontSize: "10px", color: "var(--text-dim)" }}>
                        {ride.callsign} {ride.source ? `• ${ride.source}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="tactile-btn btn-emerald mono"
                      style={{ padding: "8px 16px", fontSize: "11px", minHeight: "34px" }}
                      onClick={() => onJoinByCode(ride.rideCode, ride.hostId)}
                    >
                      LOCK
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
            <label htmlFor="joinCodeInput" className="visually-hidden">
              4-Digit Channel Code
            </label>
            <input
              id="joinCodeInput"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={joinCodeInput}
              onChange={(e) => onChangeJoinCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onJoinByCode(joinCodeInput);
              }}
              placeholder="CODE"
              className="mono field-input code-input"
              style={{ flex: 1, minWidth: 0 }}
            />
            <button
              type="button"
              className="mini-btn mini-btn-amber mono"
              style={{ minHeight: "44px", padding: "0 12px" }}
              onClick={() => {
                setOfflineDetailsOpen(true);
                setScanningCamera(true);
              }}
            >
              SCAN QR
            </button>
            <button
              type="button"
              className="tactile-btn btn-emerald mono"
              style={{ padding: "10px 18px", fontSize: "12px" }}
              onClick={() => onJoinByCode(joinCodeInput)}
            >
              LOCK
            </button>
          </div>

          <div className="card" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
            <label htmlFor="manualHostIpInput" className="visually-hidden">
              Host LAN IP
            </label>
            <input
              id="manualHostIpInput"
              type="text"
              value={manualHostIp}
              onChange={(e) => onChangeManualHostIp(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onConnectHostIp(manualHostIp);
              }}
              placeholder="HOST IP (E.G. 192.168.1.10:8080)"
              className="mono field-input"
              style={{ flex: 1, minWidth: 0, fontSize: "11px", padding: "9px 10px" }}
            />
            <button
              type="button"
              className="mini-btn mono"
              style={{ minHeight: "38px", padding: "0 12px", color: "var(--accent-2-text)" }}
              onClick={() => onConnectHostIp(manualHostIp)}
            >
              LINK IP
            </button>
          </div>

          <details
            className="card"
            open={offlineDetailsOpen}
            onToggle={(e) => setOfflineDetailsOpen((e.target as HTMLDetailsElement).open)}
          >
            <summary className="mono" style={{ cursor: "pointer", fontSize: "10px", fontWeight: 800, color: "var(--accent-2-text)" }}>
              + OFFLINE QR PAIR (NO INTERNET)
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <button
                  type="button"
                  className="mini-btn mono"
                  style={{ padding: "9px 6px" }}
                  onClick={async () => {
                    try {
                      await onPrepareClientOffer();
                      setShowClientQr(true);
                    } catch (err) {
                      onShowBanner(err instanceof Error ? err.message : "MIC REQUIRED", true);
                    }
                  }}
                >
                  1. SHOW MY QR
                </button>
                <button
                  type="button"
                  className="mini-btn mini-btn-active mono"
                  style={{ padding: "9px 6px" }}
                  onClick={() => setScanningCamera(true)}
                >
                  2. SCAN HOST QR
                </button>
              </div>

              {showClientQr && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                  <div ref={qrBoxRef} className="qr-box" />
                  <span className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                    HOST SCANS THIS QR, THEN YOU SCAN HOST QR
                  </span>
                </div>
              )}

              <QrScannerView
                active={scanningCamera}
                promptText="POINT CAMERA AT QR"
                onStop={() => setScanningCamera(false)}
                onError={(msg) => onShowBanner(msg, true)}
                onDecoded={async (decoded) => {
                  setScanningCamera(false);
                  const raw = (decoded || "").trim();
                  const urlMatch = raw.match(/[?&](?:join|code)=(\d{4})/);
                  if (urlMatch) {
                    try {
                      const parsed = new URL(raw);
                      const ipParam = parsed.searchParams.get("ip");
                      const wsParam = Number(parsed.searchParams.get("ws") || 8080);
                      if (ipParam) {
                        onChangeManualHostIp(`${ipParam}:${wsParam}`);
                        onConnectDirectWs(ipParam, wsParam);
                      } else if (
                        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
                        parsed.hostname !== "localhost" &&
                        parsed.hostname !== "127.0.0.1"
                      ) {
                        const hp = parsed.port ? `${parsed.hostname}:${parsed.port}` : `${parsed.hostname}:8080`;
                        onChangeManualHostIp(hp);
                        onConnectDirectWs(parsed.hostname, Number(parsed.port || 8080));
                      }
                    } catch {}
                    onChangeJoinCode(urlMatch[1]);
                    onJoinByCode(urlMatch[1]);
                  } else if (/^\d{4}$/.test(raw)) {
                    onChangeJoinCode(raw);
                    onJoinByCode(raw);
                  } else if (raw.startsWith("BTZ1:") || raw.startsWith("{")) {
                    try {
                      await onAcceptClientAnswer(raw);
                      onShowBanner("OFFLINE P2P LINKED", false);
                    } catch {
                      onShowBanner("TAP 1. SHOW MY QR FIRST FOR OFFLINE PAIR", true);
                    }
                  } else {
                    onShowBanner("UNRECOGNIZED MOTO-TALKIE QR", true);
                  }
                }}
              />

              <details>
                <summary className="mono" style={{ cursor: "pointer", fontSize: "10px", color: "var(--text-dim)" }}>
                  MANUAL KEY FALLBACK
                </summary>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "6px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                    <button
                      type="button"
                      className="mini-btn mono"
                      onClick={async () => {
                        let tok = clientLocalOfferToken;
                        if (!tok) {
                          try {
                            tok = await onPrepareClientOffer();
                          } catch {
                            onShowBanner("MIC REQUIRED", true);
                            return;
                          }
                        }
                        onCopyText(tok, "RX KEY");
                      }}
                    >
                      COPY MY KEY
                    </button>
                    <button
                      type="button"
                      className="mini-btn mini-btn-active mono"
                      onClick={async () => {
                        try {
                          await onAcceptClientAnswer(manualAnswerInput.trim());
                        } catch {
                          onShowBanner("INVALID HOST KEY", true);
                        }
                      }}
                    >
                      LOCK KEY
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    readOnly
                    value={clientLocalOfferToken}
                    placeholder="MY KEY..."
                    className="mono field-textarea"
                    style={{ fontSize: "10px" }}
                  />
                  <textarea
                    rows={2}
                    value={manualAnswerInput}
                    onChange={(e) => setManualAnswerInput(e.target.value)}
                    placeholder="PASTE HOST KEY..."
                    className="mono field-textarea"
                    style={{ fontSize: "10px" }}
                  />
                </div>
              </details>
            </div>
          </details>

          <button
            type="button"
            className="tactile-btn btn-sec mono"
            style={{ width: "100%", fontSize: "12px" }}
            onClick={onCancelJoin}
          >
            BACK
          </button>
        </div>
      )}

      {screen === "INTERCOM" && (
        <div className="tab-pane" style={{ flex: 1 }}>
          <div className="mode-switch" role="group" aria-label="Transmit Mode">
            <button
              type="button"
              aria-pressed={txMode === "CONTINUOUS"}
              className={txMode === "CONTINUOUS" ? "mono mode-tab mode-tab-live" : "mono mode-tab"}
              onClick={() => onSetTxMode("CONTINUOUS")}
            >
              CONTINUOUS
            </button>
            <button
              type="button"
              aria-pressed={txMode === "PTT"}
              className={txMode === "PTT" ? "mono mode-tab mode-tab-ptt" : "mono mode-tab"}
              onClick={() => onSetTxMode("PTT")}
            >
              PTT HOLD
            </button>
          </div>

          <div className="ptt-stage">
            <div className={pttRingClass}>
              <button
                type="button"
                className={txBtnClass}
                onClick={() => {
                  if (txMode === "CONTINUOUS") onToggleContinuousMute();
                }}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  if (txMode !== "PTT" || forceMutedByHost) return;
                  e.preventDefault();
                  activePointerIdRef.current = e.pointerId;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  onPressPtt();
                }}
                onPointerUp={(e) => {
                  if (activePointerIdRef.current !== null && e.pointerId === activePointerIdRef.current) {
                    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
                    activePointerIdRef.current = null;
                    onReleasePtt();
                  }
                }}
                onPointerCancel={() => {
                  activePointerIdRef.current = null;
                  onReleasePtt();
                }}
                onLostPointerCapture={() => {
                  activePointerIdRef.current = null;
                  onReleasePtt();
                }}
              >
                <div className="tx-cap-inner">
                  {showLiveIcon ? <MicLiveIcon size={34} /> : <MicMutedIcon />}
                  <span className="mono" style={{ fontSize: "13px", fontWeight: 800, letterSpacing: "0.1em" }}>
                    {txMainLabel}
                  </span>
                  <span className="mono" style={{ fontSize: "9px", fontWeight: 700, opacity: 0.9 }}>
                    {txSubLabel}
                  </span>
                </div>
              </button>
            </div>
            <div className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
              VOICE → {voiceTargetLabel}
            </div>
          </div>

          <div className="intercom-foot">
            {isHost && peerCount === 0 && (
              <button
                type="button"
                className="tactile-btn btn-amber mono"
                style={{ padding: "0 14px", fontSize: "11px", height: "42px", minHeight: "42px" }}
                onClick={onJumpToQr}
              >
                PAIR QR
              </button>
            )}
            <button type="button" className="btn-hangup mono" onClick={onRequestDisconnect}>
              {isHost ? "CLOSE CHANNEL" : "DROP LINK"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
