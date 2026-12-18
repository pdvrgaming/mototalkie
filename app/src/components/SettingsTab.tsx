import React from "react";
import type { DspPreset, DspScope, DspState, RideSessionLog, SavedRecording } from "../types/radio";
import { ALL_11_VOICE_KEYS, VOICE_PRESETS } from "../engine/dsp";
import { ChevronIcon, DownloadIcon, RecordDotIcon, VoiceCharacterIcon } from "./Icons";

interface SettingsTabProps {
  visible: boolean;
  callsign: string;
  onChangeCallsign: (val: string) => void;
  audioInputs: Array<{ deviceId: string; label: string }>;
  audioOutputs: Array<{ deviceId: string; label: string }>;
  selectedMicId: string;
  selectedSpeakerId: string;
  supportsSinkId: boolean;
  onChangeMic: (id: string) => void;
  onChangeSpeaker: (id: string) => void;
  onRefreshDevices: () => void;
  dsp: DspState;
  selfMonitor: boolean;
  onToggleSelfMonitor: () => void;
  activeDspBadge: string;
  onSelectDspScope: (scope: DspScope) => void;
  onSelectDspPreset: (preset: DspPreset) => void;
  lanInfo: { active: boolean; lanIp: string; wsPort: number };
  notifStatus: { localGranted: boolean; pushReady: boolean };
  backgroundLanGuard: boolean;
  onToggleBackgroundLan: (next: boolean) => void;
  onTestNotification: () => void;
  onEnablePush: () => void;
  inActiveRide: boolean;
  sessionRecordingEnabled: boolean;
  onToggleSessionRecordingPref: (next: boolean) => void;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleRecording: () => void;
  savedRecordings: SavedRecording[];
  onDeleteRecording: (id: string) => void;
  sessionLogs: RideSessionLog[];
  onExportLogsJson: () => void;
  onClearLogs: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  visible,
  callsign,
  onChangeCallsign,
  audioInputs,
  audioOutputs,
  selectedMicId,
  selectedSpeakerId,
  supportsSinkId,
  onChangeMic,
  onChangeSpeaker,
  onRefreshDevices,
  dsp,
  selfMonitor,
  onToggleSelfMonitor,
  activeDspBadge,
  onSelectDspScope,
  onSelectDspPreset,
  lanInfo,
  notifStatus,
  backgroundLanGuard,
  onToggleBackgroundLan,
  onTestNotification,
  onEnablePush,
  inActiveRide,
  sessionRecordingEnabled,
  onToggleSessionRecordingPref,
  isRecording,
  recordingSeconds,
  onToggleRecording,
  savedRecordings,
  onDeleteRecording,
  sessionLogs,
  onExportLogsJson,
  onClearLogs
}) => {
  if (!visible) return null;

  return (
    <section className="tab-pane">
      {/* RIDER NAME PROFILE (Persisted across app restarts) */}
      <div className="card" style={{ padding: "11px 12px", gap: "6px" }}>
        <div className="row-between">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
            RIDER NAME (SAVED)
          </span>
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-2-text)" }}>
            AUTO-SAVED
          </span>
        </div>
        <label htmlFor="settingsCallsignInput" className="visually-hidden">
          Change Saved Rider Name
        </label>
        <input
          id="settingsCallsignInput"
          type="text"
          maxLength={12}
          value={callsign}
          onChange={(e) => onChangeCallsign(e.target.value)}
          placeholder="RIDER-01"
          className="mono field-input"
          style={{ textTransform: "uppercase" }}
        />
      </div>

      {/* AUDIO DEVICES */}
      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            AUDIO DEVICES
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-text)" }}>
              {audioInputs.length || 1} MIC • {audioOutputs.length || 1} OUT
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div className="row-between">
            <span className="mono" style={{ fontSize: "10px", color: "var(--text-dim)" }}>
              SELECT MIC &amp; OUTPUT
            </span>
            <button type="button" className="mini-btn mono" style={{ color: "var(--accent-text)" }} onClick={onRefreshDevices}>
              SCAN HW
            </button>
          </div>
          <label htmlFor="micSelect" className="visually-hidden">
            Microphone Input
          </label>
          <select
            id="micSelect"
            className="mono field-select"
            value={selectedMicId}
            onChange={(e) => onChangeMic(e.target.value)}
          >
            {audioInputs.length === 0 ? (
              <option value="">MIC: DEFAULT</option>
            ) : (
              audioInputs.map((d) => (
                <option key={d.deviceId || d.label} value={d.deviceId}>
                  {d.label}
                </option>
              ))
            )}
          </select>
          {supportsSinkId && (
            <div>
              <label htmlFor="speakerSelect" className="visually-hidden">
                Speaker Output
              </label>
              <select
                id="speakerSelect"
                className="mono field-select"
                value={selectedSpeakerId}
                onChange={(e) => onChangeSpeaker(e.target.value)}
              >
                {audioOutputs.map((d) => (
                  <option key={d.deviceId || d.label} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </details>

      {/* VOICE EFFECTS: COLLAPSED BY DEFAULT SO SETTINGS OPENS CLEAN & OPTIMIZED */}
      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            VOICE EFFECTS (11 VOICES)
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-text)" }}>
              {activeDspBadge}
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
            {(["TX", "RX", "BOTH"] as DspScope[]).map((s) => (
              <button
                key={s}
                type="button"
                className={dsp.scope === s ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
                onClick={() => onSelectDspScope(s)}
              >
                {s === "TX" ? "TX VOICE" : s === "RX" ? "RX VOICE" : "TX + RX"}
              </button>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
            <button
              type="button"
              className={dsp.preset === "BYPASS" ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              style={{ padding: "8px 6px" }}
              onClick={() => onSelectDspPreset("BYPASS")}
            >
              CLEAN (NORMAL)
            </button>
            <button
              type="button"
              className={selfMonitor ? "mini-btn mini-btn-amber mono" : "mini-btn mono"}
              style={{ padding: "8px 6px" }}
              onClick={onToggleSelfMonitor}
            >
              {selfMonitor ? "STOP VOICE TEST" : "HEAR MY VOICE"}
            </button>
          </div>

          <div className="settings-voices-grid">
            {ALL_11_VOICE_KEYS.map((key) => {
              const active = dsp.preset === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  className={`settings-voice-btn${active ? " active" : ""}`}
                  onClick={() => onSelectDspPreset(active ? "BYPASS" : key)}
                >
                  <VoiceCharacterIcon preset={key} size={18} />
                  <span>{VOICE_PRESETS[key].label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </details>

      {/* OFFLINE LAN & BACKGROUND ALERTS */}
      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            OFFLINE LAN &amp; BACKGROUND ALERTS
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-2-text)" }}>
              {lanInfo.active ? "LAN READY" : "STANDBY"}
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div className="mono" style={{ fontSize: "10px", color: "var(--text-muted)", lineHeight: 1.5 }}>
            <div>LAN IP: {lanInfo.lanIp || "LOCAL / HOTSPOT"} • UDP 45821</div>
            <div>
              ALERTS: {notifStatus.localGranted ? "ENABLED" : "TAP TEST"} • PUSH:{" "}
              {notifStatus.pushReady ? "ONLINE READY" : "OFFLINE LOCAL"}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
            <button
              type="button"
              className={backgroundLanGuard ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              onClick={() => onToggleBackgroundLan(!backgroundLanGuard)}
            >
              BG LAN: {backgroundLanGuard ? "ON" : "OFF"}
            </button>
            <button type="button" className="mini-btn mini-btn-amber mono" onClick={onTestNotification}>
              TEST ALERT
            </button>
            <button
              type="button"
              className="mini-btn mono"
              style={{ gridColumn: "1 / -1" }}
              onClick={onEnablePush}
            >
              ENABLE ONLINE PUSH (FCM/APNS)
            </button>
          </div>
        </div>
      </details>

      {/* SESSION AUDIO RECORDING */}
      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            SESSION RECORDING
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: isRecording ? "#f87171" : "var(--accent-text)" }}>
              {isRecording ? `REC ${recordingSeconds}s` : sessionRecordingEnabled ? "AUTO ON" : `${savedRecordings.length} SAVED`}
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div style={{ display: "grid", gridTemplateColumns: inActiveRide ? "1fr 1fr" : "1fr", gap: "6px" }}>
            <button
              type="button"
              className={sessionRecordingEnabled ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              onClick={() => onToggleSessionRecordingPref(!sessionRecordingEnabled)}
            >
              AUTO RECORD SESSION: {sessionRecordingEnabled ? "ON" : "OFF"}
            </button>
            {inActiveRide && (
              <button
                type="button"
                className={isRecording ? "mini-btn mini-btn-amber mono" : "mini-btn mono"}
                onClick={onToggleRecording}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <RecordDotIcon size={10} />
                  {isRecording ? `STOP REC (${recordingSeconds}s)` : "START REC NOW"}
                </span>
              </button>
            )}
          </div>
          {savedRecordings.length === 0 ? (
            <div className="mono" style={{ fontSize: "10px", color: "var(--text-dim)", textAlign: "center", padding: "6px" }}>
              NO RECORDINGS YET — TAP REC ON RIDE MIC OR ENABLE AUTO RECORD
            </div>
          ) : (
            <div className="session-list-box">
              {savedRecordings.map((rec) => (
                <div key={rec.id} className="session-rec-card">
                  <div className="row-between">
                    <span className="mono" style={{ fontSize: "10.5px", fontWeight: 800, color: "var(--accent-text)" }}>
                      CH {rec.rideCode} • {rec.durationSec}s
                    </span>
                    <div className="row-wrap" style={{ gap: "4px" }}>
                      <a
                        href={rec.url}
                        download={`mototalkie-ch${rec.rideCode}-${rec.durationSec}s.webm`}
                        className="mini-btn mono"
                        style={{ display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none", color: "var(--accent-2-text)" }}
                      >
                        <DownloadIcon size={12} /> SAVE
                      </a>
                      <button
                        type="button"
                        className="mini-btn mono"
                        style={{ color: "#f87171" }}
                        onClick={() => onDeleteRecording(rec.id)}
                      >
                        DEL
                      </button>
                    </div>
                  </div>
                  <audio controls src={rec.url} style={{ width: "100%", height: "30px" }} />
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {/* SESSION LOGS & JSON EXPORT */}
      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            SESSION LOGS HISTORY
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-2-text)" }}>
              {sessionLogs.length} LOGS
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "6px" }}>
            <button
              type="button"
              className="mini-btn mini-btn-active mono"
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              onClick={onExportLogsJson}
              disabled={sessionLogs.length === 0}
            >
              <DownloadIcon size={13} /> EXPORT JSON
            </button>
            <button
              type="button"
              className="mini-btn mono"
              style={{ color: "#f87171" }}
              onClick={onClearLogs}
              disabled={sessionLogs.length === 0}
            >
              CLEAR
            </button>
          </div>
          {sessionLogs.length === 0 ? (
            <div className="mono" style={{ fontSize: "10px", color: "var(--text-dim)", textAlign: "center", padding: "6px" }}>
              NO RIDE LOGS SAVED YET
            </div>
          ) : (
            <div className="session-list-box">
              {sessionLogs.slice(0, 8).map((log) => (
                <div key={log.sessionId} className="session-log-item mono">
                  <div className="row-between">
                    <strong style={{ color: "var(--accent-text)", fontSize: "11px" }}>
                      CH {log.rideCode} • {log.role}
                    </strong>
                    <span style={{ fontSize: "9.5px", color: "var(--accent-2-text)" }}>
                      {log.durationSec}s • {log.events.length} ev
                    </span>
                  </div>
                  <div style={{ fontSize: "9.5px", color: "var(--text-muted)" }}>
                    {new Date(log.startedAt).toLocaleString()} • Host: {log.hostCallsign}
                  </div>
                  {log.peersJoined.length > 0 && (
                    <div style={{ fontSize: "9.5px", color: "var(--text-dim)" }}>
                      Riders: {log.peersJoined.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </section>
  );
};
