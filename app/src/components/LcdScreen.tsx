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

const SEGMENTS = 18;
// Symmetric crisp acoustic envelope weightings so voice looks like a clean live telemetry analyzer
const ENV_WEIGHTS = [
  0.34, 0.48, 0.64, 0.78, 0.92, 1.0, 0.94, 0.82, 0.7,
  0.74, 0.88, 1.0, 0.92, 0.78, 0.64, 0.5, 0.38, 0.28
];

function computeBarHeights(levelPct: number, phaseShift: number): number[] {
  const clamped = Math.max(0, Math.min(100, levelPct));
  const bars: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const w = ENV_WEIGHTS[(i + phaseShift) % SEGMENTS];
    if (clamped < 3) {
      bars.push(18);
    } else {
      const h = Math.round(20 + (clamped / 100) * 80 * w);
      bars.push(Math.min(100, h));
    }
  }
  return bars;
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
  const txBars = computeBarHeights(txLevel, 0);
  const rxBars = computeBarHeights(rxLevel, 5);

  return (
    <div className="lcd-outer-group">
      {/* Style 2 OLED Carbon Telemetry LCD: Connected count badge integrated cleanly inside LCD */}
      <section
        aria-label="Radio LCD"
        className={`radio-lcd style2-oled${compact ? " compact" : " enlarged"}`}
      >
        <div className="lcd-top-grid">
          <span className="mono tel-role">{roleBadge}</span>
          <span className="mono tel-host-center">{hostCallsign || "RIDER-01"}</span>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <span className="lcd-inner-count mono" aria-label={`Connected devices: ${statNodes}`}>
              <SquadIcon size={12} />
              <span>{statNodes}</span>
            </span>
          </div>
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
            <span className="mono ecg-tag-left">TX MIC</span>
            <div className="telemetry-bars" aria-hidden="true">
              {txBars.map((h, idx) => (
                <span
                  key={idx}
                  className={`tel-bar${txLevel > 4 ? " hot" : ""}`}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>

          <div className="ecg-lane ecg-rx">
            <span className="mono ecg-tag-left">RX EAR</span>
            <div className="telemetry-bars" aria-hidden="true">
              {rxBars.map((h, idx) => (
                <span
                  key={idx}
                  className={`tel-bar${rxLevel > 4 ? " hot" : ""}`}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
