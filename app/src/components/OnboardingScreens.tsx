import React, { useState } from "react";
import { AppLogoBadge, MicLiveIcon } from "./Icons";

interface WelcomeScreenProps {
  isReturningSplash?: boolean;
  onGetStarted: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  isReturningSplash = false,
  onGetStarted
}) => {
  return (
    <section
      className="onboard-welcome"
      aria-label={isReturningSplash ? "Moto Talkie Splash" : "Welcome to Moto Talkie"}
    >
      <img
        src="./img/bg-welcome-bike.jpg"
        alt=""
        aria-hidden="true"
        decoding="async"
        className="welcome-hero-img"
      />
      <div className="welcome-scrim" aria-hidden="true" />

      <div className="welcome-top">
        <AppLogoBadge size={40} />
        <div className="welcome-wordmark">
          MOTO <span>TALKIE</span>
        </div>
      </div>

      <div className="welcome-bottom">
        <h2 className="welcome-title">
          Ride Together.
          <br />
          <span>Talk Together.</span>
        </h2>
        {isReturningSplash ? (
          <div className="splash-loader-wrap" role="progressbar" aria-label="Loading Moto Talkie">
            <div className="splash-loader-track">
              <div className="splash-loader-fill" />
            </div>
            <span className="splash-loader-text mono">SYNCING INTERCOM...</span>
          </div>
        ) : (
          <button type="button" className="cta-orange-pill" onClick={onGetStarted}>
            Get Started &nbsp;→
          </button>
        )}
      </div>
    </section>
  );
};

interface RiderNameScreenProps {
  callsign: string;
  onChangeCallsign: (val: string) => void;
  onRefreshDevices: () => void;
  onContinue: () => void;
}

export const RiderNameScreen: React.FC<RiderNameScreenProps> = ({
  callsign,
  onChangeCallsign,
  onRefreshDevices,
  onContinue
}) => {
  const [micStatus, setMicStatus] = useState<"ready" | "checking" | "granted" | "denied">("ready");

  const testMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus("granted");
      return;
    }
    setMicStatus("checking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus("granted");
      onRefreshDevices();
    } catch {
      setMicStatus("denied");
    }
  };

  return (
    <section className="onboard-rider" aria-label="Rider Name Setup">
      <img
        src="./img/bg-rider-helmet.jpg"
        alt=""
        aria-hidden="true"
        decoding="async"
        className="rider-helmet-bg"
      />
      <div className="rider-bg-scrim" aria-hidden="true" />

      {/* Motorsport HUD corner reticles (Style 2 Screen 2) */}
      <span className="hud-reticle tl" aria-hidden="true">+</span>
      <span className="hud-reticle tr" aria-hidden="true">+</span>
      <span className="hud-reticle bl" aria-hidden="true">+</span>
      <span className="hud-reticle br" aria-hidden="true">+</span>

      <div aria-hidden="true" />

      <div className="rider-form-wrap">
        <div className="hud-rider-card">
          <h2 className="hud-rider-title">Welcome, Rider!</h2>
          <div className="hud-name-input-row">
            <label htmlFor="riderCallsignInput" className="visually-hidden">
              Enter Your Rider Name
            </label>
            <input
              id="riderCallsignInput"
              type="text"
              maxLength={12}
              value={callsign}
              onChange={(e) => onChangeCallsign(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onContinue();
              }}
              placeholder="RIDER-01"
              className="rider-name-field mono"
            />
            <button
              type="button"
              className={`hud-mic-badge${micStatus === "denied" ? " err" : ""}`}
              onClick={testMic}
              aria-label="Test Microphone Permission"
              title={
                micStatus === "denied"
                  ? "Microphone blocked — tap to retry"
                  : micStatus === "granted"
                  ? "Mic Active"
                  : "Tap to check Mic"
              }
            >
              <MicLiveIcon size={18} />
            </button>
          </div>
          <button type="button" className="cta-orange-pill" onClick={onContinue}>
            Continue &nbsp;→
          </button>
        </div>
      </div>
    </section>
  );
};
