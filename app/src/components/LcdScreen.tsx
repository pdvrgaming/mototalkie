import React from "react";
import type { RoleName } from "../types/radio";

interface LcdScreenProps {
  role: RoleName;
  screen: "HOME" | "JOIN" | "INTERCOM";
  statusText: string;
  statusKind: "ready" | "linked" | "syncing" | "tx" | "linking";
  rideCode: string;
  voiceTargetLabel: string;
  statNodes: number;
  statRtt: string;
  txLevel: number;
  rxLevel: number;
  activeMicLabel: string;
  activeSpeakerLabel: string;
}

export const LcdScreen: React.FC<LcdScreenProps> = ({
  role,
  screen,
  statusText,
  statusKind,
  rideCode,
  voiceTargetLabel,
  statNodes,
  statRtt,
  txLevel,
  rxLevel,
  activeMicLabel,
  activeSpeakerLabel
}) => {
  const roleBadge =
    role === "HOST"
      ? "HOST"
      : role === "CLIENT"
      ? screen === "JOIN"
        ? "SCAN"
        : "RX UNIT"
      : "STANDBY";

  const isPulse = statusKind === "syncing" || statusKind === "tx";
  const dotBg =
    statusKind === "linked" || statusKind === "tx" ? "var(--lcd-text)" : "var(--lcd-sub)";

  return (
    <section aria-label="Radio LCD" className="radio-lcd">
      <div className="lcd-top-row">
        <span className="mono tel-role">{roleBadge}</span>
        <span className="tel-status">
          <span
            className={`status-dot${isPulse ? " pulse" : ""}`}
            style={{ background: dotBg }}
            aria-hidden="true"
          />
          <span className="mono">{statusText}</span>
        </span>
      </div>

      <div className="lcd-mid-row">
        <div>
          <span className="mono lcd-mini-label">CH CODE</span>
          <span className="mono tel-code">{rideCode || "----"}</span>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className="mono lcd-mini-label">{voiceTargetLabel}</span>
          <span className="mono tel-sub">
            <span>{statNodes}</span> | <span>{statRtt}</span>
          </span>
        </div>
      </div>

      <div className="tel-meters">
        <div className="meter-col">
          <div className="mono meter-head">
            <span>TX MIC</span>
            <span className="meter-dev">{activeMicLabel}</span>
          </div>
          <div className="meter-track">
            <div className="meter-fill-tx" style={{ width: `${txLevel}%` }} />
          </div>
        </div>
        <div className="meter-col">
          <div className="mono meter-head">
            <span>RX EAR</span>
            <span className="meter-dev">{activeSpeakerLabel}</span>
          </div>
          <div className="meter-track">
            <div className="meter-fill-rx" style={{ width: `${rxLevel}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
};
