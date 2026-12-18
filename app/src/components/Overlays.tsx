import React from "react";
import type { IncomingCallRing } from "../types/radio";
import { PhoneRingIcon, WarnTriangleIcon } from "./Icons";

interface OverlaysProps {
  warnVisible: boolean;
  onDismissWarn: () => void;
  incomingCall: IncomingCallRing | null;
  onAcceptCall: () => void;
  onDeclineCall: () => void;
  confirmModal: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
    secondaryLabel?: string;
    onSecondary?: () => void;
  } | null;
  onCancelConfirm: () => void;
  banner: { message: string; isError: boolean } | null;
  onHideBanner: () => void;
}

export const Overlays: React.FC<OverlaysProps> = ({
  warnVisible,
  onDismissWarn,
  incomingCall,
  onAcceptCall,
  onDeclineCall,
  confirmModal,
  onCancelConfirm,
  banner,
  onHideBanner
}) => {
  return (
    <>
      {warnVisible && (
        <div
          role="alert"
          className="warn-overlay"
          title="Tap to dismiss warning"
          onClick={onDismissWarn}
        >
          <WarnTriangleIcon size={84} color="#fef08a" />
          <div className="mono" style={{ fontSize: "20px", fontWeight: 800, letterSpacing: "0.14em", color: "#ffffff" }}>
            WARNING FROM HOST
          </div>
          <div className="mono" style={{ fontSize: "11px", fontWeight: 700, color: "#fef08a" }}>
            TAP TO DISMISS
          </div>
        </div>
      )}

      {incomingCall && (
        <div role="alertdialog" aria-modal="true" className="call-ring-overlay">
          <div className="call-ring-badge">
            <PhoneRingIcon />
          </div>
          <div className="mono" style={{ fontSize: "11px", fontWeight: 800, color: "var(--accent-2-text)", letterSpacing: "0.14em" }}>
            INCOMING LAN RADIO CALL
          </div>
          <div className="mono" style={{ fontSize: "22px", fontWeight: 800, color: "#ffffff" }}>
            {incomingCall.fromCallsign}
          </div>
          {incomingCall.rideCode && (
            <div className="mono" style={{ fontSize: "12px", color: "var(--accent-text)" }}>
              CHANNEL {incomingCall.rideCode}
            </div>
          )}
          <div className="call-ring-actions">
            <button
              type="button"
              className="tactile-btn mono"
              style={{ background: "#dc2626", color: "#ffffff", fontSize: "12px" }}
              onClick={onDeclineCall}
            >
              DECLINE
            </button>
            <button
              type="button"
              className="tactile-btn btn-emerald mono"
              style={{ fontSize: "12px" }}
              onClick={onAcceptCall}
            >
              ANSWER
            </button>
          </div>
        </div>
      )}

      {confirmModal && (
        <div role="alertdialog" aria-modal="true" className="modal-backdrop">
          <div className="modal-box">
            <div className="mono modal-title" style={{ color: "#f87171" }}>
              {confirmModal.title}
            </div>
            <p className="mono modal-body">{confirmModal.message}</p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: confirmModal.secondaryLabel ? "1fr" : "1fr 1fr",
                gap: "8px"
              }}
            >
              {confirmModal.secondaryLabel && confirmModal.onSecondary && (
                <button
                  type="button"
                  className="tactile-btn btn-emerald mono"
                  style={{ fontSize: "11px", minHeight: "40px" }}
                  onClick={confirmModal.onSecondary}
                >
                  {confirmModal.secondaryLabel}
                </button>
              )}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "8px",
                  gridColumn: confirmModal.secondaryLabel ? "1 / -1" : "1 / -1"
                }}
              >
                <button
                  type="button"
                  className="tactile-btn btn-sec mono"
                  style={{ fontSize: "11px", minHeight: "40px" }}
                  onClick={onCancelConfirm}
                >
                  STAY
                </button>
                <button
                  type="button"
                  className="tactile-btn mono"
                  style={{ background: "#dc2626", color: "#ffffff", fontSize: "11px", minHeight: "40px" }}
                  onClick={confirmModal.onConfirm}
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {banner && (
        <div
          role="status"
          aria-live="polite"
          className={`toast-float ${banner.isError ? "banner-err" : "banner-ok"}`}
        >
          <span className="mono" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {banner.message}
          </span>
          <button type="button" className="mini-btn" aria-label="Dismiss toast" onClick={onHideBanner}>
            X
          </button>
        </div>
      )}

      <div className="portrait-guard mono" aria-hidden="true">
        <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--accent-text)" }}>
          PORTRAIT LOCKED
        </div>
        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
          ROTATE DEVICE TO PORTRAIT FOR WALKIE-TALKIE MODE
        </div>
      </div>
    </>
  );
};
