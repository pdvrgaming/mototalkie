import React, { useCallback, useEffect, useState } from "react";
import { useMotoTalkieEngine } from "./engine/useMotoTalkieEngine";
import { TopBar } from "./components/TopBar";
import { LcdScreen } from "./components/LcdScreen";
import { RadioTab } from "./components/RadioTab";
import { SquadTab } from "./components/SquadTab";
import { ChatTab } from "./components/ChatTab";
import { AlertsTab } from "./components/AlertsTab";
import { SettingsTab } from "./components/SettingsTab";
import { BottomNav } from "./components/BottomNav";
import { Overlays } from "./components/Overlays";
import { RiderNameScreen, WelcomeScreen } from "./components/OnboardingScreens";
import { ThemedSelect } from "./components/ThemedSelect";

type OnboardStep = "WELCOME" | "RETURNING_SPLASH" | "RIDER_NAME" | "DONE";

function getInitialOnboardStep(): OnboardStep {
  if (typeof window === "undefined") return "DONE";
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("join") || params.get("code")) return "DONE";
    return localStorage.getItem("mototalkie_v3_onboard_done") === "1"
      ? "RETURNING_SPLASH"
      : "WELCOME";
  } catch {
    return "WELCOME";
  }
}

export const App: React.FC = () => {
  const eng = useMotoTalkieEngine();
  const [onboardStep, setOnboardStep] = useState<OnboardStep>(() => getInitialOnboardStep());
  const [hostLobbyOpen, setHostLobbyOpen] = useState<boolean>(false);

  const peerCount = eng.rosterCards.filter((r) => r.canVoiceSelect).length;

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", eng.mode === "light" ? "light" : "dark");
  }, [eng.mode]);

  // Show Screen 1 splash for 2.1s when returning (name already saved), then jump directly to Screen 3
  useEffect(() => {
    if (onboardStep !== "RETURNING_SPLASH") return;
    const timer = setTimeout(() => {
      setOnboardStep("DONE");
    }, 2100);
    return () => clearTimeout(timer);
  }, [onboardStep]);

  useEffect(() => {
    if (eng.screen !== "INTERCOM") {
      setHostLobbyOpen(false);
    }
  }, [eng.screen]);

  // Auto-open Intercom Console for Host as soon as any rider connects from Screen 4 Ride Code
  useEffect(() => {
    if (eng.screen === "INTERCOM" && eng.isHost && hostLobbyOpen && peerCount > 0) {
      setHostLobbyOpen(false);
      eng.showBanner("RIDER CONNECTED — INTERCOM OPENED", false, false);
    }
  }, [eng.screen, eng.isHost, hostLobbyOpen, peerCount, eng]);

  const copyStringSafely = useCallback(
    async (text: string, label: string) => {
      if (!text) return eng.showBanner(`NO ${label} DATA`, true);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return eng.showBanner(`${label} COPIED`, false, false);
        }
      } catch {}
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        document.execCommand("copy");
        ta.remove();
        eng.showBanner(`${label} COPIED`, false, false);
      } catch {
        eng.showBanner("COPY FAILED", true, false);
      }
    },
    [eng]
  );

  const finishOnboarding = useCallback(() => {
    try {
      localStorage.setItem("mototalkie_v3_onboard_done", "1");
      eng.updateCallsign(eng.callsign || "RIDER-01");
    } catch {}
    setOnboardStep("DONE");
  }, [eng]);

  const handleHostRide = useCallback(() => {
    setHostLobbyOpen(true);
    eng.hostChannel();
  }, [eng]);

  const inIntercom = eng.screen === "INTERCOM";
  const inRideLobby = inIntercom && eng.isHost && hostLobbyOpen;
  const showActiveLcd = inIntercom && !inRideLobby;

  const selectedPeer = eng.rosterCards.find((p) => p.peerId === eng.voiceTarget);
  const voiceTargetLabel =
    eng.voiceTarget === "ALL"
      ? "ALL (GROUP)"
      : `@${selectedPeer?.callsign || "RIDER"}`;

  // Screen 3 (HOME), Screen 4 (Ride Code Lobby), and Join share the vibrant neon highway riders photo (Style 2)
  let screenBgSrc: string | null = null;
  if (onboardStep === "DONE" && eng.activeTab === "RADIO" && !showActiveLcd) {
    if (eng.screen === "HOME" || inRideLobby || eng.screen === "JOIN") {
      screenBgSrc = "./img/bg-crew-highway.jpg";
    }
  }

  return (
    <main
      id="chassisRoot"
      className={`app-shell${eng.warnFlashAnim ? " warn-flash" : ""}`}
    >
      <h1 className="visually-hidden">Moto Talkie Tactical Radio Intercom</h1>

      <Overlays
        warnVisible={eng.warnVisible}
        onDismissWarn={eng.dismissWarn}
        incomingCall={eng.incomingCall}
        onAcceptCall={eng.acceptIncomingCall}
        onDeclineCall={eng.declineIncomingCall}
        confirmModal={eng.confirmModal}
        onCancelConfirm={() => eng.setConfirmModal(null)}
        banner={eng.banner}
        onHideBanner={eng.hideBanner}
      />

      {(onboardStep === "WELCOME" || onboardStep === "RETURNING_SPLASH") && (
        <WelcomeScreen
          isReturningSplash={onboardStep === "RETURNING_SPLASH"}
          onGetStarted={() =>
            setOnboardStep(onboardStep === "RETURNING_SPLASH" ? "DONE" : "RIDER_NAME")
          }
        />
      )}

      {onboardStep === "RIDER_NAME" && (
        <RiderNameScreen
          callsign={eng.callsign}
          onChangeCallsign={eng.updateCallsign}
          onRefreshDevices={eng.refreshAudioDevices}
          onContinue={finishOnboarding}
        />
      )}

      {onboardStep === "DONE" && (
        <>
          {screenBgSrc && (
            <>
              <img
                src={screenBgSrc}
                alt=""
                aria-hidden="true"
                decoding="async"
                className="shell-full-bike-bg"
              />
              <div className="shell-bike-scrim" aria-hidden="true" />
            </>
          )}

          <TopBar
            activeTab={eng.activeTab}
            inRideLobby={inRideLobby}
            inActiveRide={showActiveLcd}
            statusKind={eng.statusKind}
            statNodes={eng.statNodes}
            mode={eng.mode}
            lanReady={eng.lanInfo.active}
            onBack={() => {
              if (inRideLobby && eng.activeTab === "RADIO") {
                eng.requestDisconnectWithConfirm();
              } else {
                eng.setAppTab("RADIO");
              }
            }}
            onToggleMode={eng.toggleMode}
          />

          {showActiveLcd && (
            <LcdScreen
              role={eng.role}
              screen={eng.screen}
              hostCallsign={eng.hostCallsign}
              rideCode={eng.rideCode}
              statNodes={eng.statNodes}
              txLevel={eng.txLevel}
              rxLevel={eng.rxLevel}
              activeMicLabel={eng.activeMicLabel}
              activeSpeakerLabel={eng.activeSpeakerLabel}
              voicePreset={eng.dsp.preset}
              compact={eng.activeTab !== "RADIO"}
            />
          )}

          {showActiveLcd && eng.activeTab === "RADIO" && (
            <div className="quick-voice-bar">
              <span className="voice-bar-label">VOICE TX</span>
              <ThemedSelect
                id="voiceTargetSelect"
                ariaLabel="Voice TX Target"
                value={eng.voiceTarget}
                options={[
                  { value: "ALL", label: "ALL (GROUP)" },
                  ...eng.rosterCards
                    .filter((r) => r.canVoiceSelect)
                    .map((r) => ({ value: r.peerId, label: `@${r.callsign}` }))
                ]}
                onChange={(next) => {
                  const val = next || "ALL";
                  eng.setVoiceTarget(val);
                  const found = eng.rosterCards.find((r) => r.peerId === val);
                  const lbl = val === "ALL" ? "ALL (GROUP)" : `@${found?.callsign || "RIDER"}`;
                  eng.showBanner(`VOICE → ${lbl}`, false, false);
                }}
              />
            </div>
          )}

          <div className="app-viewport">
            <RadioTab
              visible={eng.activeTab === "RADIO"}
              screen={eng.screen}
              hostLobbyOpen={inRideLobby}
              onEnterIntercom={() => setHostLobbyOpen(false)}
              isHost={eng.isHost}
              rideCode={eng.rideCode}
              lanIp={eng.lanInfo.lanIp}
              wsPort={eng.lanInfo.wsPort}
              peerCount={peerCount}
              callsign={eng.callsign}
              onOpenSettings={() => eng.setAppTab("SETUP")}
              onHostTx={handleHostRide}
              onScanRx={eng.openScanner}
              discoveredRides={eng.discoveredRides}
              onSweepHosts={eng.sweepNearbyHosts}
              joinCodeInput={eng.joinCodeInput}
              onChangeJoinCode={eng.setJoinCodeInput}
              onJoinByCode={eng.joinDiscoveredRide}
              manualHostIp={eng.manualHostIp}
              onChangeManualHostIp={eng.setManualHostIp}
              onConnectHostIp={eng.connectToHostIp}
              onConnectDirectWs={eng.connectDirectHostWs}
              onCancelJoin={() => eng.disconnectRide(false)}
              clientLocalOfferToken={eng.clientLocalOfferToken}
              onPrepareClientOffer={eng.prepareClientOfflineOffer}
              onAcceptClientAnswer={eng.acceptClientOfflineAnswer}
              hostLocalAnswerToken={eng.hostLocalAnswerToken}
              onProcessHostOffer={eng.processHostOfflineOffer}
              txMode={eng.txMode}
              onSetTxMode={eng.setTxMode}
              transmitting={eng.transmitting}
              forceMutedByHost={eng.forceMutedByHost}
              onToggleContinuousMute={eng.toggleContinuousMute}
              onPressPtt={eng.pressPtt}
              onReleasePtt={eng.releasePtt}
              dspPreset={eng.dsp.preset}
              onToggleDspPreset={eng.toggleDspPreset}
              onResetDspToNormal={() => eng.selectDspPreset("BYPASS")}
              onJumpToQr={() => {
                setHostLobbyOpen(false);
                eng.setAppTab("SQUAD");
                eng.setQrOpen(true);
              }}
              isRecording={eng.isRecording}
              recordingSeconds={eng.recordingSeconds}
              onToggleRecording={eng.toggleRecording}
              onRequestDisconnect={eng.requestDisconnectWithConfirm}
              onShowBanner={eng.showBanner}
              onCopyText={copyStringSafely}
            />

            <SquadTab
              visible={eng.activeTab === "SQUAD"}
              isHost={eng.isHost}
              rideCode={eng.rideCode}
              lanIp={eng.lanInfo.lanIp}
              wsPort={eng.lanInfo.wsPort}
              qrOpen={eng.qrOpen}
              onToggleQr={eng.setQrOpen}
              rosterCards={eng.rosterCards}
              voiceTarget={eng.voiceTarget}
              onSetVoiceTarget={eng.setVoiceTarget}
              onOpenDm={eng.openDmWithPeer}
              onRingPeer={eng.ringPeer}
              onToggleMutePeer={eng.hostToggleMutePeer}
              onWarnPeer={eng.hostWarnPeer}
              onKickPeer={eng.hostKickPeer}
              onTransferHost={eng.transferHostTo}
              onRequestHost={eng.requestHostRole}
              hostLocalAnswerToken={eng.hostLocalAnswerToken}
              onProcessHostOffer={eng.processHostOfflineOffer}
              onCopyText={copyStringSafely}
              onShowBanner={eng.showBanner}
            />

            <ChatTab
              visible={eng.activeTab === "CHAT"}
              messages={eng.chatMessages}
              chatTarget={eng.chatTarget}
              onChangeChatTarget={eng.setChatTarget}
              peers={eng.rosterCards}
              onSendChat={eng.sendChatMessage}
              onPlayBeep={eng.playBeep}
            />

            <AlertsTab
              visible={eng.activeTab === "ALERTS"}
              notifications={eng.notifications}
              onClearAll={eng.clearNotifications}
            />

            <SettingsTab
              visible={eng.activeTab === "SETUP"}
              callsign={eng.callsign}
              onChangeCallsign={eng.updateCallsign}
              audioInputs={eng.audioInputs}
              audioOutputs={eng.audioOutputs}
              selectedMicId={eng.selectedMicId}
              selectedSpeakerId={eng.selectedSpeakerId}
              supportsSinkId={eng.supportsSinkId}
              onChangeMic={eng.setSelectedMicId}
              onChangeSpeaker={eng.setSelectedSpeakerId}
              onRefreshDevices={eng.refreshAudioDevices}
              dsp={eng.dsp}
              selfMonitor={eng.selfMonitor}
              onToggleSelfMonitor={eng.toggleSelfMonitor}
              activeDspBadge={eng.activeDspBadge}
              onSelectDspScope={eng.selectDspScope}
              onSelectDspPreset={eng.selectDspPreset}
              lanInfo={eng.lanInfo}
              notifStatus={eng.notifStatus}
              backgroundLanGuard={eng.backgroundLanGuard}
              onToggleBackgroundLan={eng.setBackgroundLanGuard}
              onTestNotification={eng.testOfflineNotification}
              onEnablePush={eng.enablePushOptIn}
              inActiveRide={eng.role !== "NONE"}
              sessionRecordingEnabled={eng.sessionRecordingEnabled}
              onToggleSessionRecordingPref={eng.setSessionRecordingEnabled}
              isRecording={eng.isRecording}
              recordingSeconds={eng.recordingSeconds}
              onToggleRecording={eng.toggleRecording}
              savedRecordings={eng.savedRecordings}
              onDeleteRecording={eng.deleteRecording}
              sessionLogs={eng.sessionLogs}
              onExportLogsJson={eng.exportSessionLogsJson}
              onClearLogs={eng.clearSessionLogs}
            />
          </div>

          <BottomNav
            activeTab={eng.activeTab}
            onSelectTab={(tab) => {
              if (inRideLobby && tab === "SQUAD") {
                setHostLobbyOpen(false);
              }
              eng.setAppTab(tab);
            }}
            activeIntercom={inIntercom}
            role={eng.role}
            statNodes={eng.statNodes}
            unreadChats={eng.unreadChats}
            unreadAlerts={eng.unreadAlerts}
          />
        </>
      )}

      <div
        ref={eng.remoteAudioBinRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          width: "1px",
          height: "1px",
          opacity: 0,
          pointerEvents: "none",
          overflow: "hidden"
        }}
      />
    </main>
  );
};

export default App;
