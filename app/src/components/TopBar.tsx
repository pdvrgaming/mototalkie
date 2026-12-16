import React from "react";
import type { ThemeMode } from "../types/radio";

interface TopBarProps {
  callsign: string;
  statusKind: "ready" | "linked" | "syncing" | "tx" | "linking";
  mode: ThemeMode;
  onToggleMode: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  callsign,
  statusKind,
  mode,
  onToggleMode
}) => {
  const ledStyle: React.CSSProperties =
    statusKind === "linked"
      ? { background: "var(--accent-2)", boxShadow: "0 0 10px var(--accent-2)" }
      : statusKind === "syncing" || statusKind === "tx"
      ? { background: "var(--accent)" }
      : statusKind === "linking"
      ? { background: "#3b82f6" }
      : {};

  const isLight = mode === "light";

  return (
    <header className="top-bar">
      <div className="unit-badge">
        <span className="hw-led" style={ledStyle} aria-hidden="true" />
        <span className="mono unit-id-text">{callsign || "BT-TAC UNIT"}</span>
      </div>
      <div className="row-wrap">
        <button
          type="button"
          className="mono chip-btn"
          aria-label="Toggle Day or Night Mode"
          onClick={onToggleMode}
        >
          <span>{isLight ? "☾" : "☀"}</span>
          <span>{isLight ? "NIGHT" : "DAY"}</span>
        </button>
      </div>
    </header>
  );
};
