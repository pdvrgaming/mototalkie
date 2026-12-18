import React from "react";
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
  const isLight = mode === "light";

  let statusPill = (
    <span className="pill-badge-green">
      <span className="pill-dot" aria-hidden="true" />
      <span>{lanReady ? "Wi-Fi Ready" : "Hotspot Ready"}</span>
    </span>
  );

  if (inRideLobby) {
    statusPill = (
      <span className="pill-badge-green">
        <span className="pill-dot" aria-hidden="true" />
        <span>Hosting LAN</span>
      </span>
    );
  } else if (activeTab === "SQUAD" && inActiveRide) {
    statusPill = (
      <span className="pill-badge-green">
        <span className="pill-dot" aria-hidden="true" />
        <span>{Math.max(1, statNodes)} Online</span>
      </span>
    );
  } else if (inActiveRide) {
    const label =
      statusKind === "linked"
        ? "CONNECTED"
        : statusKind === "tx"
        ? "WAIT RIDER"
        : "LINKING";
    statusPill = (
      <span className={statusKind === "linked" ? "pill-badge-green" : "pill-badge-orange"}>
        <span className="pill-dot" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  let leftBrand: React.ReactNode = (
    <div className="top-brand">
      <AppLogoBadge size={26} />
      <span>
        MOTO <span className="brand-accent">TALKIE</span>
      </span>
    </div>
  );

  if (inRideLobby && activeTab === "RADIO") {
    leftBrand = (
      <button type="button" className="top-back-btn" onClick={onBack}>
        <BackArrowIcon size={18} />
        <span>Ride Code</span>
      </button>
    );
  } else if (activeTab === "SQUAD") {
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
        {statusPill}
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
