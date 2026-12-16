import React from "react";
import type { AlertItem } from "../types/radio";

interface AlertsTabProps {
  visible: boolean;
  notifications: AlertItem[];
  onClearAll: () => void;
}

export const AlertsTab: React.FC<AlertsTabProps> = ({ visible, notifications, onClearAll }) => {
  if (!visible) return null;

  return (
    <section className="tab-pane" style={{ flex: 1 }}>
      <div className="card" style={{ flex: 1, minHeight: 0 }}>
        <div className="row-between">
          <span className="mono" style={{ fontSize: "11px", fontWeight: 800, color: "var(--accent-text)" }}>
            NOTIFICATIONS
          </span>
          <button type="button" className="mini-btn mono" style={{ color: "#ef4444" }} onClick={onClearAll}>
            CLEAR ALL
          </button>
        </div>

        <div className="scroll-list mono">
          {notifications.length === 0 ? (
            <div style={{ fontSize: "11px", color: "var(--text-dim)", textAlign: "center", padding: "18px 0" }}>
              NO NOTIFICATIONS
            </div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`alert-row${n.isError ? " err" : ""}`}>
                <span style={{ fontWeight: 700 }}>{n.message}</span>
                <span style={{ fontSize: "9px", color: "var(--text-dim)", flexShrink: 0 }}>{n.time}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
