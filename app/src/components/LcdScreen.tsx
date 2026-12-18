import React from "react";
import type { DspPreset, RoleName } from "../types/radio";
import { SquadIcon } from "./Icons";

interface LcdScreenProps {
  role: RoleName;
  screen: "HOME" | "JOIN" | "INTERCOM";
  hostCallsign: string;
  rideCode: string;
  statNodes: number;
  txLevel: number;
  rxLevel: number;
  activeMicLabel: string;
  activeSpeakerLabel: string;
  voicePreset?: DspPreset;
  compact?: boolean;
}

function buildHeartbeatPath(levelPct: number, seedOffset: number): string {
  const amp = Math.max(1.8, (levelPct / 100) * 11.2);
  const w = 180;
  const mid = 14;
  const pts = [
    [0, mid],
    [16, mid],
    [22, mid - amp * 0.25],
    [27, mid + amp * 0.22],
    [33, mid - amp * 0.95],
    [39, mid + amp * 0.85],
    [45, mid - amp * 0.36],
    [52, mid],
    [76, mid],
    [82, mid - amp * (0.3 + seedOffset * 0.08)],
    [87, mid + amp * 0.28],
    [93, mid - amp * 1.0],
    [99, mid + amp * 0.82],
    [106, mid - amp * 0.3],
    [114, mid],
    [136, mid],
    [142, mid - amp * 0.22],
    [148, mid - amp * 0.82],
    [154, mid + amp * 0.72],
    [160, mid - amp * 0.24],
    [167, mid],
    [w, mid]
  ];
  return pts.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(" ");
}

export const LcdScreen: React.FC<LcdScreenProps> = ({
  role,
  hostCallsign,
  rideCode,
  statNodes,
  txLevel,
  rxLevel,
  compact = false
}) => {
  const roleBadge = role === "HOST" ? "HOST" : "RIDER";
  const txPath = buildHeartbeatPath(txLevel, 0);
  const rxPath = buildHeartbeatPath(rxLevel, 1);

  return (
    <div className="lcd-outer-group">
      {/* Device count badge sits cleanly above LCD */}
      <div className="lcd-device-count-row">
        <div className="lcd-count-pill mono" aria-label={`Connected devices: ${statNodes}`}>
          <SquadIcon size={13} />
          <span>{statNodes}</span>
        </div>
      </div>

      {/* Style 2: Dark Carbon OLED Telemetry LCD (switches crisp white-silver in Day mode) */}
      <section
        aria-label="Radio LCD"
        className={`radio-lcd style2-oled${compact ? " compact" : " enlarged"}`}
      >
        <div className="lcd-top-grid">
          <span className="mono tel-role">{roleBadge}</span>
          <span className="mono tel-host-center">{hostCallsign || "RIDER-01"}</span>
          <span aria-hidden="true" />
        </div>

        <div className="lcd-code-row-style2">
          <span className="mono tel-code">{rideCode || "----"}</span>
          <span className="mono lcd-ch-side">
            CH
            <br />
            CODE
          </span>
        </div>

        <div className="tel-ecg-stack">
          <div className="ecg-lane ecg-tx">
            <svg viewBox="0 0 180 28" preserveAspectRatio="none" className="ecg-svg" aria-hidden="true">
              <path
                d={txPath}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="mono ecg-tag">
              TX
              <br />
              MIC
            </span>
          </div>

          <div className="ecg-lane ecg-rx">
            <svg viewBox="0 0 180 28" preserveAspectRatio="none" className="ecg-svg" aria-hidden="true">
              <path
                d={rxPath}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="mono ecg-tag">
              RX
              <br />
              EAR
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
