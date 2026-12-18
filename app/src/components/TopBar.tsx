import React, { useEffect, useState } from "react";
import type { AppTab, ThemeMode } from "../types/radio";
import { AppLogoBadge, BackArrowIcon, SettingsIcon } from "./Icons";

interface TopBarProps {
  activeTab: AppTab;
  inRideLobby: boolean;
  inActiveRide: boolean;
  statusKind: "ready" | "linked" | "syncing" | "tx" | "linking";
  statNodes: number;
  mode: ThemeMode;
  lanReady: boolean;
  onBack?: () => void;
  onToggleMode: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  inRideLobby,
  inActiveRide,
  statusKind,
  statNodes,
  mode,
  lanReady,
  onBack,
  onToggleMode
}) => {
  const [showStatusText, setShowStatusText] = useState(false);
  const isLight = mode === "light";

  let dotTone: "green" | "orange" = "green";
  let statusLabel = lanReady ? "Wi-Fi Ready" : "Hotspot Ready";

  if (inRideLobby) {
    dotTone = "green";
    statusLabel = "Hosting LAN";
  } else if (activeTab === "SQUAD" && inActiveRide) {
    dotTone = "green";
    statusLabel = `${Math.max(1, statNodes)} Online`;
  } else if (inActiveRide) {
    if (statusKind === "linked") {
      dotTone = "green";
      statusLabel = "Connected";
    } else if (statusKind === "tx") {
      dotTone = "orange";
      statusLabel = "Wait Rider";
    } else {
      dotTone = "orange";
      statusLabel = "Linking";
    }
  }

  useEffect(() => {
    if (!showStatusText) return;
    const t = setTimeout(() => setShowStatusText(false), 3000);
    return () => clearTimeout(t);
  }, [showStatusText]);

  let leftBrand: React.ReactNode = (
    <div className="top-brand">
      <AppLogoBadge size={26} />
      <span>
        MOTO <span className="brand-accent">TALKIE</span>
      </span>
    </div>
  );

  if (activeTab === "SQUAD") {
    leftBrand = (
      <button type="button" className="top-back-btn" onClick={onBack}>
        <BackArrowIcon size={18} />
        <span>Crew</span>
      </button>
    );
  } else if (activeTab === "CHAT") {
    leftBrand = <div className="top-screen-title">Quick Cards &amp; Chat</div>;
  } else if (activeTab === "ALERTS") {
    leftBrand = <div className="top-screen-title">Notifications</div>;
  } else if (activeTab === "SETUP") {
    leftBrand = (
      <div className="top-screen-title">
        <span style={{ color: "#ff7e1b", display: "inline-flex" }}>
          <SettingsIcon size={18} />
        </span>
        <span>Settings</span>
      </div>
    );
  }

  return (
    <header className="top-bar">
      {leftBrand}
      <div className="row-wrap" style={{ gap: "7px", flexWrap: "nowrap" }}>
        <button
          type="button"
          className={`status-dot-pill ${dotTone}${showStatusText ? " expanded" : ""}`}
          aria-label={`Connection status: ${statusLabel}`}
          title={statusLabel}
          onClick={() => setShowStatusText((v) => !v)}
        >
          <span className="pill-dot" aria-hidden="true" />
          {showStatusText && <span className="status-dot-label">{statusLabel}</span>}
        </button>

        <button
          type="button"
          className="chip-btn theme-pill-btn"
          aria-label="Toggle Day or Night Mode"
          title={isLight ? "Switch to Night Mode" : "Switch to Day Mode"}
          onClick={onToggleMode}
        >
          <span>{isLight ? "☾" : "☀"}</span>
        </button>
      </div>
    </header>
  );
};
