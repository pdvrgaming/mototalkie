import React from "react";
import type { AppTab, RoleName } from "../types/radio";
import { AlertsIcon, ChatIcon, MicLiveIcon, SettingsIcon, SquadIcon } from "./Icons";

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  activeIntercom: boolean;
  role: RoleName;
  statNodes: number;
  unreadChats: number;
  unreadAlerts: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  activeIntercom,
  statNodes,
  unreadChats,
  unreadAlerts
}) => {
  return (
    <nav className="bottom-nav" aria-label="App Navigation">
      <button
        type="button"
        className={`nav-btn mono${activeTab === "RADIO" ? " active" : ""}`}
        onClick={() => onSelectTab("RADIO")}
      >
        <MicLiveIcon size={20} />
        <span>RADIO</span>
      </button>

      <button
        type="button"
        className={`nav-btn mono${activeTab === "SQUAD" ? " active" : ""}`}
        disabled={!activeIntercom}
        onClick={() => onSelectTab("SQUAD")}
      >
        {activeIntercom && <span className="nav-badge">{statNodes}</span>}
        <SquadIcon />
        <span>SQUAD</span>
      </button>

      <button
        type="button"
        className={`nav-btn mono${activeTab === "CHAT" ? " active" : ""}`}
        disabled={!activeIntercom}
        onClick={() => onSelectTab("CHAT")}
      >
        {unreadChats > 0 && <span className="nav-badge alert">{unreadChats}</span>}
        <ChatIcon />
        <span>CHAT</span>
      </button>

      <button
        type="button"
        className={`nav-btn mono${activeTab === "ALERTS" ? " active" : ""}`}
        onClick={() => onSelectTab("ALERTS")}
      >
        {unreadAlerts > 0 && <span className="nav-badge alert">{unreadAlerts}</span>}
        <AlertsIcon />
        <span>ALERTS</span>
      </button>

      <button
        type="button"
        className={`nav-btn mono${activeTab === "SETUP" ? " active" : ""}`}
        onClick={() => onSelectTab("SETUP")}
      >
        <SettingsIcon />
        <span>SETTINGS</span>
      </button>
    </nav>
  );
};
