import React from "react";
import type { AlertItem } from "../types/radio";
import { AlertsIcon, WifiBroadcastIcon, WarnTriangleIcon } from "./Icons";

interface AlertsTabProps {
  visible: boolean;
  notifications: AlertItem[];
  onClearAll: () => void;
}

export const AlertsTab: React.FC<AlertsTabProps> = ({ visible, notifications, onClearAll }) => {
  if (!visible) return null;

  return (
    <section className="tab-pane" style={{ flex: 1 }}>
      <div className="row-between" style={{ flexShrink: 0 }}>
        <span className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)" }}>
          RIDE LOG ({notifications.length})
        </span>
        <button type="button" className="btn-clear-orange" onClick={onClearAll}>
          Clear All
        </button>
      </div>

      <div className="scroll-list">
        {notifications.length === 0 ? (
          <div className="card" style={{ alignItems: "center", padding: "24px 14px" }}>
            <span className="mono" style={{ fontSize: "11px", color: "var(--text-dim)" }}>
              NO NOTIFICATIONS YET
            </span>
          </div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={`alert-card-row${n.isError ? " err" : ""}`}>
              <div className={`alert-icon-circle${n.isError ? " err" : ""}`}>
                {n.isError ? (
                  <WarnTriangleIcon size={16} color="#ef4444" />
                ) : n.message.includes("CALL") || n.message.includes("RING") ? (
                  <AlertsIcon size={16} />
                ) : (
                  <WifiBroadcastIcon size={16} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="alert-card-title">{n.message}</div>
              </div>
              <span className="alert-card-time mono">{n.time}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
