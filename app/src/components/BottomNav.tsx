import React from "react";
import type { AppTab, RoleName } from "../types/radio";
import { AlertsIcon, ChatIcon, HelmetNavIcon, SettingsIcon, SquadIcon } from "./Icons";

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
        aria-current={activeTab === "RADIO" ? "page" : undefined}
        className={`nav-btn${activeTab === "RADIO" ? " active" : ""}`}
        onClick={() => onSelectTab("RADIO")}
      >
        <HelmetNavIcon size={20} />
        <span>Ride</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === "SQUAD" ? "page" : undefined}
        className={`nav-btn${activeTab === "SQUAD" ? " active" : ""}`}
        disabled={!activeIntercom}
        onClick={() => onSelectTab("SQUAD")}
      >
        {activeIntercom && <span className="nav-badge">{statNodes}</span>}
        <SquadIcon size={20} />
        <span>Crew</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === "CHAT" ? "page" : undefined}
        className={`nav-btn${activeTab === "CHAT" ? " active" : ""}`}
        disabled={!activeIntercom}
        onClick={() => onSelectTab("CHAT")}
      >
        {unreadChats > 0 && <span className="nav-badge alert">{unreadChats}</span>}
        <ChatIcon size={20} />
        <span>Chat</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === "ALERTS" ? "page" : undefined}
        className={`nav-btn${activeTab === "ALERTS" ? " active" : ""}`}
        onClick={() => onSelectTab("ALERTS")}
      >
        {unreadAlerts > 0 && <span className="nav-badge alert">{unreadAlerts}</span>}
        <AlertsIcon size={20} />
        <span>Alerts</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === "SETUP" ? "page" : undefined}
        className={`nav-btn${activeTab === "SETUP" ? " active" : ""}`}
        onClick={() => onSelectTab("SETUP")}
      >
        <SettingsIcon size={20} />
        <span>Settings</span>
      </button>
    </nav>
  );
};
