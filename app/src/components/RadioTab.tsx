import React, { useEffect, useRef, useState } from "react";
import type { DiscoveredRide, DspPreset, ScreenName, TxMode } from "../types/radio";
import { RIDE_VOICE_KEYS, VOICE_PRESETS } from "../engine/dsp";
import { buildJoinUrl } from "../engine/useMotoTalkieEngine";
import { renderQrInto } from "../engine/qr";
import { QrScannerView } from "./QrScannerView";
import {
  CloseIcon,
  CopyIcon,
  JoinMeshIcon,
  MicLiveIcon,
  MicMutedIcon,
  QrGridIcon,
  RecordDotIcon,
  SquadIcon,
  VoiceCharacterIcon
} from "./Icons";

interface RadioTabProps {
  visible: boolean;
  screen: ScreenName;
  hostLobbyOpen: boolean;
  onEnterIntercom: () => void;
  isHost: boolean;
  rideCode: string;
  lanIp: string;
  wsPort: number;
  peerCount: number;
  callsign: string;
  onOpenSettings: () => void;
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
  hostLocalAnswerToken: string;
  onProcessHostOffer: (token: string) => Promise<string>;
  txMode: TxMode;
  onSetTxMode: (m: TxMode) => void;
  transmitting: boolean;
  forceMutedByHost: boolean;
  onToggleContinuousMute: () => void;
  onPressPtt: () => void;
  onReleasePtt: () => void;
  dspPreset: DspPreset;
  onToggleDspPreset: (preset: Exclude<DspPreset, "BYPASS">) => void;
  onResetDspToNormal: () => void;
  onJumpToQr: () => void;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleRecording: () => void;
  onRequestDisconnect: () => void;
  onShowBanner: (msg: string, isErr?: boolean, log?: boolean) => void;
  onCopyText: (txt: string, label: string) => void;
}

export const RadioTab: React.FC<RadioTabProps> = ({
  visible,
  screen,
  hostLobbyOpen,
  onEnterIntercom,
  isHost,
  rideCode,
  lanIp,
  wsPort,
  peerCount,
  callsign,
  onOpenSettings,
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
  hostLocalAnswerToken,
  onProcessHostOffer,
  txMode,
  onSetTxMode,
  transmitting,
  forceMutedByHost,
  onToggleContinuousMute,
  onPressPtt,
  onReleasePtt,
  dspPreset,
  onToggleDspPreset,
  onResetDspToNormal,
  onJumpToQr,
  isRecording,
  recordingSeconds,
  onToggleRecording,
  onRequestDisconnect,
  onShowBanner,
  onCopyText
}) => {
  const [offlineQrModalOpen, setOfflineQrModalOpen] = useState(false);
  const [showClientQr, setShowClientQr] = useState(false);
  const [scanningCamera, setScanningCamera] = useState(false);
  const [manualAnswerInput, setManualAnswerInput] = useState("");
  const [lobbyQrOpen, setLobbyQrOpen] = useState(false);
  const [lobbyScannerOpen, setLobbyScannerOpen] = useState(false);
  const [lobbyAnswerQrOpen, setLobbyAnswerQrOpen] = useState(false);
  const [lobbyManualOffer, setLobbyManualOffer] = useState("");

  const qrBoxRef = useRef<HTMLDivElement | null>(null);
  const lobbyQrRef = useRef<HTMLDivElement | null>(null);
  const lobbyAnswerQrRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (showClientQr && clientLocalOfferToken && qrBoxRef.current) {
      const ok = renderQrInto(qrBoxRef.current, clientLocalOfferToken, 204, true);
      onShowBanner(ok ? "OFFLINE QR READY FOR HOST TO SCAN" : "QR TOO LARGE — USE MANUAL KEY", !ok);
    }
  }, [showClientQr, clientLocalOfferToken, onShowBanner]);

  useEffect(() => {
    if (visible && hostLobbyOpen && lobbyQrOpen && rideCode && lobbyQrRef.current) {
      renderQrInto(lobbyQrRef.current, buildJoinUrl(rideCode, lanIp, wsPort), 156);
    }
  }, [visible, hostLobbyOpen, lobbyQrOpen, rideCode, lanIp, wsPort]);

  useEffect(() => {
    if (lobbyAnswerQrOpen && hostLocalAnswerToken && lobbyAnswerQrRef.current) {
      const ok = renderQrInto(lobbyAnswerQrRef.current, hostLocalAnswerToken, 196, true);
      onShowBanner(ok ? "SHOW ANSWER QR TO RIDER" : "QR TOO LARGE — USE MANUAL KEY", !ok);
    }
  }, [lobbyAnswerQrOpen, hostLocalAnswerToken, onShowBanner]);

  useEffect(() => {
    if (screen !== "JOIN") {
      setScanningCamera(false);
      setOfflineQrModalOpen(false);
    }
    if (!hostLobbyOpen) {
      setLobbyScannerOpen(false);
      setLobbyQrOpen(false);
    }
  }, [screen, hostLobbyOpen]);

  if (!visible) return null;

  let txBtnClass = "v3-ptt-orb ";
  let txMainLabel = "";
  let txSubLabel = "";
  let showLiveIcon = true;

  if (forceMutedByHost) {
    txBtnClass += "muted-host";
    txMainLabel = "HOST MUTED";
    txSubLabel = "LOCKED";
    showLiveIcon = false;
  } else if (txMode === "CONTINUOUS") {
    if (transmitting) {
      txBtnClass += "live";
      txMainLabel = "TX OPEN";
      txSubLabel = "TAP TO MUTE";
      showLiveIcon = true;
    } else {
      txBtnClass += "standby";
      txMainLabel = "TX MUTED";
      txSubLabel = "TAP TO OPEN";
      showLiveIcon = false;
    }
  } else {
    if (transmitting) {
      txBtnClass += "live pressed";
      txMainLabel = "ON AIR";
      txSubLabel = "RELEASE";
      showLiveIcon = true;
    } else {
      txBtnClass += "standby";
      txMainLabel = "HOLD TO TALK";
      txSubLabel = "PTT STANDBY";
      showLiveIcon = false;
    }
  }

  const codeDigits = (rideCode || "----").padEnd(4, "-").slice(0, 4).split("");
  const leftVoices = RIDE_VOICE_KEYS.slice(0, 3);
  const rightVoices = RIDE_VOICE_KEYS.slice(3, 6);
  const activeVoiceLabel = VOICE_PRESETS[dspPreset]?.label || "CLEAN";

  return (
    <section className="tab-pane" style={{ flex: 1 }}>
      {/* SCREEN 3: HOST OR JOIN (STYLE 2 LOWER HUD CARDS + HIGHER OPACITY OVER HIGHWAY CREW) */}
      {screen === "HOME" && (
        <div className="s3-home-wrap">
          <div className="s3-rider-pill-row">
            <button
              type="button"
              className="s3-rider-pill mono"
              onClick={onOpenSettings}
              title="Tap to change Rider Name in Settings"
            >
              <span>{callsign || "RIDER-01"}</span>
            </button>
          </div>

          <div className="s3-cards-stack">
            <button type="button" className="hero-action-card stealth-orange" onClick={onHostTx}>
              <div style={{ flex: 1, textAlign: "left" }}>
                <div className="hero-action-title">HOST RIDE</div>
                <div className="hero-action-sub">Create new intercom channel</div>
              </div>
              <div className="hero-action-icon">
                <SquadIcon size={22} />
              </div>
            </button>

            <button type="button" className="hero-action-card stealth-green" onClick={onScanRx}>
              <div style={{ flex: 1, textAlign: "left" }}>
                <div className="hero-action-title">JOIN RIDE</div>
                <div className="hero-action-sub">Scan QR or enter Ride Code</div>
              </div>
              <div className="scan-qr-hud-box" aria-hidden="true">
                <QrGridIcon size={20} />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 4 (HOST): RIDE CODE LOBBY (STYLE 2 DARK SLATE DIGIT TILES + HIGHWAY CREW) */}
      {screen === "INTERCOM" && hostLobbyOpen && (
        <div className="s4-lobby-wrap">
          <div className="s3-rider-pill-row">
            <span className="s3-rider-pill mono">{callsign || "RIDER-01"}</span>
          </div>

          <div className="s4-bottom-group">
            <div className="frosted-theme-card code-showcase-card">
              <div className="code-digits-grid" aria-label={`Ride code ${rideCode}`}>
                {codeDigits.map((d, idx) => (
                  <div key={idx} className="digit-tile-3d mono">
                    {d}
                  </div>
                ))}
              </div>

              <div className="s4-pair-grid">
                <button
                  type="button"
                  className="pair-action-tile"
                  onClick={() => onCopyText(rideCode, "RIDE CODE")}
                >
                  <CopyIcon size={18} />
                  <span className="pair-title">Copy Code</span>
                </button>

                <button
                  type="button"
                  className={`pair-action-tile${lobbyQrOpen ? " active" : ""}`}
                  aria-expanded={lobbyQrOpen}
                  onClick={() => setLobbyQrOpen((v) => !v)}
                >
                  <QrGridIcon size={18} />
                  <span className="pair-title">{lobbyQrOpen ? "Hide QR" : "QR Code"}</span>
                </button>
              </div>

              <div className="connected-riders-line inside-card">
                Connected Riders: <strong className="connected-counter mono">{peerCount}</strong>
              </div>
            </div>

            {lobbyQrOpen && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Ride QR Code Popup"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setLobbyScannerOpen(false);
                    setLobbyQrOpen(false);
                  }
                }}
              >
                <div className="modal-box qr-popup-box">
                  <div className="row-between" style={{ width: "100%" }}>
                    <span className="mono" style={{ fontSize: "12px", fontWeight: 800, color: "var(--accent-text)" }}>
                      RIDE {rideCode || "----"} QR PAIR
                    </span>
                    <button
                      type="button"
                      className="icon-tool-btn"
                      aria-label="Close QR Popup"
                      onClick={() => {
                        setLobbyScannerOpen(false);
                        setLobbyQrOpen(false);
                      }}
                    >
                      <CloseIcon size={15} />
                    </button>
                  </div>
                  <div ref={lobbyQrRef} className="qr-box" />
                  <div style={{ display: "flex", gap: "6px", width: "100%" }}>
                    <button
                      type="button"
                      className="mini-btn mono"
                      style={{ flex: 1, color: "var(--accent-2-text)" }}
                      onClick={() => onCopyText(buildJoinUrl(rideCode, lanIp, wsPort), "JOIN LINK")}
                    >
                      COPY LINK
                    </button>
                    <button
                      type="button"
                      className="mini-btn mini-btn-amber mono"
                      style={{ flex: 1 }}
                      onClick={() => setLobbyScannerOpen((v) => !v)}
                    >
                      {lobbyScannerOpen ? "CLOSE CAM" : "SCAN RIDER QR"}
                    </button>
                  </div>

                  <QrScannerView
                    active={lobbyScannerOpen}
                    promptText="POINT CAMERA AT RIDER QR"
                    onStop={() => setLobbyScannerOpen(false)}
                    onError={(msg) => onShowBanner(msg, true)}
                    onDecoded={async (decoded) => {
                      setLobbyScannerOpen(false);
                      try {
                        await onProcessHostOffer(decoded);
                        setLobbyAnswerQrOpen(true);
                      } catch {
                        onShowBanner("NEED RIDER'S 'SHOW MY QR' CODE", true);
                      }
                    }}
                  />

                  {lobbyAnswerQrOpen && (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                      <div ref={lobbyAnswerQrRef} className="qr-box" />
                      <span className="mono" style={{ fontSize: "10px", color: "var(--accent-2-text)" }}>
                        RIDER: SCAN THIS ANSWER QR
                      </span>
                    </div>
                  )}

                  <details style={{ width: "100%" }}>
                    <summary className="mono" style={{ cursor: "pointer", fontSize: "10px", color: "var(--text-dim)" }}>
                      MANUAL OFFLINE KEY FALLBACK
                    </summary>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "6px" }}>
                      <textarea
                        rows={2}
                        value={lobbyManualOffer}
                        onChange={(e) => setLobbyManualOffer(e.target.value)}
                        placeholder="PASTE RIDER KEY..."
                        className="mono field-textarea"
                        style={{ fontSize: "10px" }}
                      />
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                        <button
                          type="button"
                          className="mini-btn mini-btn-amber mono"
                          onClick={async () => {
                            if (!lobbyManualOffer.trim()) return onShowBanner("PASTE RIDER KEY FIRST", true);
                            try {
                              await onProcessHostOffer(lobbyManualOffer.trim());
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
                    </div>
                  </details>
                </div>
              </div>
            )}

            <div className="s4-bottom-actions">
              <button
                type="button"
                className="btn-close-lobby mono"
                onClick={onRequestDisconnect}
              >
                Close
              </button>
              <button
                type="button"
                className="cta-orange-pill console-open-btn"
                onClick={onEnterIntercom}
              >
                Open Intercom Console &nbsp;→
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CLIENT JOIN FLOW */}
      {screen === "JOIN" && (
        <div className="tab-pane">
          <div className="frosted-theme-card card">
            <div className="row-between">
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)" }}>
                NEARBY HOSTS
              </span>
              <button type="button" className="mini-btn mono" style={{ color: "var(--accent-2-text)" }} onClick={onSweepHosts}>
                SWEEP
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", minHeight: "40px", justifyContent: "center" }}>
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
                      JOIN
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="frosted-theme-card card" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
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
              className="tactile-btn btn-emerald mono"
              style={{ padding: "10px 18px", fontSize: "12px" }}
              onClick={() => onJoinByCode(joinCodeInput)}
            >
              JOIN
            </button>
            <button
              type="button"
              className="mini-btn mini-btn-amber mono"
              style={{ minHeight: "42px", padding: "0 12px" }}
              onClick={() => {
                setOfflineQrModalOpen(true);
                setScanningCamera(true);
              }}
            >
              SCAN QR
            </button>
          </div>

          <div className="frosted-theme-card card" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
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
              placeholder="HOST IP (E.G. 192.168.43.1)"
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

          <button
            type="button"
            className="frosted-theme-card card offline-qr-trigger mono"
            onClick={() => setOfflineQrModalOpen(true)}
          >
            <QrGridIcon size={16} />
            <span>OFFLINE QR PAIR (NO INTERNET)</span>
          </button>

          {offlineQrModalOpen && (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="Offline QR Pair"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setScanningCamera(false);
                  setOfflineQrModalOpen(false);
                }
              }}
            >
              <div className="modal-box qr-popup-box">
                <div className="row-between" style={{ width: "100%" }}>
                  <span className="mono" style={{ fontSize: "12px", fontWeight: 800, color: "var(--accent-2-text)" }}>
                    OFFLINE QR PAIR (NO INTERNET)
                  </span>
                  <button
                    type="button"
                    className="icon-tool-btn"
                    aria-label="Close Offline QR Popup"
                    onClick={() => {
                      setScanningCamera(false);
                      setOfflineQrModalOpen(false);
                    }}
                  >
                    <CloseIcon size={15} />
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", width: "100%" }}>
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
                      setOfflineQrModalOpen(false);
                      onChangeJoinCode(urlMatch[1]);
                      onJoinByCode(urlMatch[1]);
                    } else if (/^\d{4}$/.test(raw)) {
                      setOfflineQrModalOpen(false);
                      onChangeJoinCode(raw);
                      onJoinByCode(raw);
                    } else if (raw.startsWith("BTZ1:") || raw.startsWith("{")) {
                      try {
                        await onAcceptClientAnswer(raw);
                        setOfflineQrModalOpen(false);
                        onShowBanner("OFFLINE P2P LINKED", false);
                      } catch {
                        onShowBanner("TAP 1. SHOW MY QR FIRST FOR OFFLINE PAIR", true);
                      }
                    } else {
                      onShowBanner("UNRECOGNIZED MOTO-TALKIE QR", true);
                    }
                  }}
                />

                <details style={{ width: "100%" }}>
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
                            setOfflineQrModalOpen(false);
                          } catch {
                            onShowBanner("INVALID HOST KEY", true);
                          }
                        }}
                      >
                        JOIN KEY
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
            </div>
          )}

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

      {/* SCREEN 5: MAIN RIDE RADIO — 6 ROUND VOICE BUTTONS ON BOTH SIDES OF PTT + MEDIUM END RIDE */}
      {screen === "INTERCOM" && !hostLobbyOpen && (
        <div className="s5-radio-wrap">
          <div className="mode-switch pill-switch" role="group" aria-label="Transmit Mode">
            <button
              type="button"
              aria-pressed={txMode === "CONTINUOUS"}
              className={txMode === "CONTINUOUS" ? "mode-tab mode-tab-live" : "mode-tab"}
              onClick={() => onSetTxMode("CONTINUOUS")}
            >
              CONTINUOUS
            </button>
            <button
              type="button"
              aria-pressed={txMode === "PTT"}
              className={txMode === "PTT" ? "mode-tab mode-tab-ptt" : "mode-tab"}
              onClick={() => onSetTxMode("PTT")}
            >
              PTT HOLD
            </button>
          </div>

          <div className="ptt-with-voices-row">
            {/* LEFT 3 ROUND CARTOON VOICE BUTTONS */}
            <div className="side-voice-col" aria-label="Character Voices Left">
              {leftVoices.map((key) => {
                const active = dspPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    title={active ? `Revert ${VOICE_PRESETS[key].label} to Normal` : VOICE_PRESETS[key].label}
                    className={`voice-orb-btn${active ? " active" : ""}`}
                    onClick={() => onToggleDspPreset(key)}
                  >
                    <VoiceCharacterIcon preset={key} size={20} />
                    <span>{VOICE_PRESETS[key].label}</span>
                  </button>
                );
              })}
            </div>

            {/* CENTER CIRCULAR PTT / TX BUTTON */}
            <div className="ptt-center-slot">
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
                {showLiveIcon ? <MicLiveIcon size={34} /> : <MicMutedIcon size={34} />}
                <span className="ptt-orb-main">{txMainLabel}</span>
                <span className="ptt-orb-sub">{txSubLabel}</span>
              </button>

              <button
                type="button"
                className={`voice-status-pill mono${dspPreset === "BYPASS" ? "" : " fx-on"}`}
                onClick={onResetDspToNormal}
                title="Tap to revert to Normal voice"
              >
                VOICE: {activeVoiceLabel}
              </button>
            </div>

            {/* RIGHT 3 ROUND CARTOON VOICE BUTTONS */}
            <div className="side-voice-col" aria-label="Character Voices Right">
              {rightVoices.map((key) => {
                const active = dspPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    title={active ? `Revert ${VOICE_PRESETS[key].label} to Normal` : VOICE_PRESETS[key].label}
                    className={`voice-orb-btn${active ? " active" : ""}`}
                    onClick={() => onToggleDspPreset(key)}
                  >
                    <VoiceCharacterIcon preset={key} size={20} />
                    <span>{VOICE_PRESETS[key].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="intercom-foot-center">
            <button
              type="button"
              className={`btn-quick-rec mono${isRecording ? " recording" : ""}`}
              title={isRecording ? "Stop Audio Recording" : "Start Quick Ride Recording"}
              aria-pressed={isRecording}
              onClick={onToggleRecording}
            >
              <RecordDotIcon size={12} />
              <span>
                {isRecording
                  ? `${String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:${String(
                      recordingSeconds % 60
                    ).padStart(2, "0")}`
                  : "REC"}
              </span>
            </button>
            {isHost && peerCount === 0 && (
              <button
                type="button"
                className="tactile-btn btn-amber mono"
                style={{ padding: "0 14px", fontSize: "11px", height: "38px", minHeight: "38px" }}
                onClick={onJumpToQr}
              >
                PAIR QR
              </button>
            )}
            <button type="button" className="btn-hangup-medium" onClick={onRequestDisconnect}>
              {isHost ? "End Ride" : "Leave Ride"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
