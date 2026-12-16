import React from "react";
import type { DspPreset, DspScope, DspState, ThemeMode, ThemeName } from "../types/radio";
import { ChevronIcon } from "./Icons";

interface SettingsTabProps {
  visible: boolean;
  audioInputs: Array<{ deviceId: string; label: string }>;
  audioOutputs: Array<{ deviceId: string; label: string }>;
  selectedMicId: string;
  selectedSpeakerId: string;
  supportsSinkId: boolean;
  onChangeMic: (id: string) => void;
  onChangeSpeaker: (id: string) => void;
  onRefreshDevices: () => void;
  dsp: DspState;
  activeDspBadge: string;
  onSelectDspScope: (scope: DspScope) => void;
  onSelectDspPreset: (preset: Exclude<DspPreset, "CUSTOM">) => void;
  onUpdateDsp: (updater: (prev: DspState) => DspState, rebuildTrack?: boolean) => void;
  theme: ThemeName;
  mode: ThemeMode;
  onSelectTheme: (t: ThemeName) => void;
  lanInfo: { active: boolean; lanIp: string; wsPort: number };
  notifStatus: { localGranted: boolean; pushReady: boolean };
  backgroundLanGuard: boolean;
  onToggleBackgroundLan: (next: boolean) => void;
  onTestNotification: () => void;
  onEnablePush: () => void;
}

const PRESET_BUTTONS: Array<{ key: Exclude<DspPreset, "CUSTOM">; label: string }> = [
  { key: "BYPASS", label: "CLEAN" },
  { key: "WALKIE", label: "WALKIE" },
  { key: "TELEPHONY", label: "TELEPHONY" },
  { key: "DEFENCE", label: "DEFENCE" },
  { key: "VOICE_NC", label: "VOICE NC" },
  { key: "WIND", label: "WIND NC" }
];

const SKINS: Array<{ key: ThemeName; title: string; sub: string; fullWidth?: boolean }> = [
  { key: "tactical", title: "TACTICAL", sub: "RUGGED BEZEL" },
  { key: "moto", title: "MOTO GP", sub: "CARBON & GAUGE" },
  { key: "stealth", title: "STEALTH", sub: "GLASS & HALO" },
  { key: "retro", title: "RETRO 80s", sub: "WALKIE BOX" },
  { key: "mil-spec", title: "MIL-SPEC OPS", sub: "NVG PHOSPHOR NIGHT / DESERT COYOTE DAY", fullWidth: true }
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  visible,
  audioInputs,
  audioOutputs,
  selectedMicId,
  selectedSpeakerId,
  supportsSinkId,
  onChangeMic,
  onChangeSpeaker,
  onRefreshDevices,
  dsp,
  activeDspBadge,
  onSelectDspScope,
  onSelectDspPreset,
  onUpdateDsp,
  theme,
  mode,
  onSelectTheme,
  lanInfo,
  notifStatus,
  backgroundLanGuard,
  onToggleBackgroundLan,
  onTestNotification,
  onEnablePush
}) => {
  if (!visible) return null;

  return (
    <section className="tab-pane">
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

      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            RADIO EFFECTS &amp; NOISE CANCEL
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

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
            {PRESET_BUTTONS.map((p) => (
              <button
                key={p.key}
                type="button"
                className={dsp.preset === p.key ? "mini-btn mini-btn-amber mono" : "mini-btn mono"}
                onClick={() => onSelectDspPreset(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="dsp-slider-row">
            <div className="row-between">
              <label htmlFor="dspHpfRange" className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                HIGH-PASS (WIND CUT)
              </label>
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-main)" }}>
                {dsp.hpf} Hz
              </span>
            </div>
            <input
              id="dspHpfRange"
              type="range"
              min={80}
              max={600}
              step={10}
              value={dsp.hpf}
              className="dsp-range"
              onChange={(e) => {
                const val = Number(e.target.value) || 80;
                onUpdateDsp((prev) => ({
                  ...prev,
                  preset: prev.preset === "BYPASS" ? "CUSTOM" : prev.preset,
                  hpf: val
                }));
              }}
            />
          </div>

          <div className="dsp-slider-row">
            <div className="row-between">
              <label htmlFor="dspLpfRange" className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                LOW-PASS (HISS CUT)
              </label>
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-main)" }}>
                {dsp.lpf} Hz
              </span>
            </div>
            <input
              id="dspLpfRange"
              type="range"
              min={1800}
              max={8000}
              step={100}
              value={dsp.lpf}
              className="dsp-range"
              onChange={(e) => {
                const val = Number(e.target.value) || 8000;
                onUpdateDsp((prev) => ({
                  ...prev,
                  preset: prev.preset === "BYPASS" ? "CUSTOM" : prev.preset,
                  lpf: val
                }));
              }}
            />
          </div>

          <div className="dsp-slider-row">
            <div className="row-between">
              <label htmlFor="dspNoiseRange" className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                RADIO STATIC NOISE
              </label>
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-main)" }}>
                {dsp.noise > 0 ? `${dsp.noise}%` : "OFF"}
              </span>
            </div>
            <input
              id="dspNoiseRange"
              type="range"
              min={0}
              max={40}
              step={1}
              value={dsp.noise}
              className="dsp-range"
              onChange={(e) => {
                const val = Number(e.target.value) || 0;
                onUpdateDsp((prev) => ({
                  ...prev,
                  preset: prev.preset === "BYPASS" ? "CUSTOM" : prev.preset,
                  noise: val
                }));
              }}
            />
          </div>

          <div className="dsp-slider-row">
            <div className="row-between">
              <label htmlFor="dspGateRange" className="mono" style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                NOISE GATE (NC FLOOR)
              </label>
              <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-main)" }}>
                {dsp.gate > 0 ? `${dsp.gate}%` : "OFF"}
              </span>
            </div>
            <input
              id="dspGateRange"
              type="range"
              min={0}
              max={35}
              step={1}
              value={dsp.gate}
              className="dsp-range"
              onChange={(e) => {
                const val = Number(e.target.value) || 0;
                onUpdateDsp((prev) => ({
                  ...prev,
                  preset: prev.preset === "BYPASS" ? "CUSTOM" : prev.preset,
                  gate: val
                }));
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", paddingTop: "2px" }}>
            <button
              type="button"
              aria-pressed={dsp.voiceNc}
              className={dsp.voiceNc ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              style={{ padding: "8px 4px", fontSize: "9px" }}
              onClick={() => onUpdateDsp((prev) => ({ ...prev, voiceNc: !prev.voiceNc }))}
            >
              VOICE NC: {dsp.voiceNc ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              aria-pressed={dsp.echoGuard}
              className={dsp.echoGuard ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              style={{ padding: "8px 4px", fontSize: "9px" }}
              onClick={() => onUpdateDsp((prev) => ({ ...prev, echoGuard: !prev.echoGuard }))}
            >
              ECHO GUARD: {dsp.echoGuard ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              aria-pressed={dsp.comp}
              className={dsp.comp ? "mini-btn mini-btn-active mono" : "mini-btn mono"}
              style={{ padding: "8px 4px", fontSize: "9px" }}
              onClick={() =>
                onUpdateDsp((prev) => ({
                  ...prev,
                  preset: prev.preset === "BYPASS" && !prev.comp ? "CUSTOM" : prev.preset,
                  comp: !prev.comp
                }))
              }
            >
              COMP: {dsp.comp ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              aria-pressed={dsp.squelchTail}
              className={dsp.squelchTail ? "mini-btn mini-btn-amber mono" : "mini-btn mono"}
              style={{ padding: "8px 4px", fontSize: "9px" }}
              onClick={() => onUpdateDsp((prev) => ({ ...prev, squelchTail: !prev.squelchTail }))}
            >
              SQUELCH: {dsp.squelchTail ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </details>

      <details className="card setup-card">
        <summary className="setup-summary">
          <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
            THEMES (DAY &amp; NIGHT)
          </span>
          <span className="row-wrap" style={{ gap: "6px" }}>
            <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-text)" }}>
              {theme.toUpperCase()} • {mode === "light" ? "DAY" : "NIGHT"}
            </span>
            <ChevronIcon />
          </span>
        </summary>
        <div className="setup-body">
          <div className="skins-grid">
            {SKINS.map((skin) => (
              <button
                key={skin.key}
                type="button"
                className={`skin-card mono${theme === skin.key ? " active" : ""}`}
                style={skin.fullWidth ? { gridColumn: "1 / -1" } : undefined}
                onClick={() => onSelectTheme(skin.key)}
              >
                <span>{skin.title}</span>
                <span style={{ fontSize: "9px", color: "var(--text-dim)" }}>{skin.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </details>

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
    </section>
  );
};
