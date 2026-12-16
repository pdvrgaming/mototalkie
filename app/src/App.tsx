import React, { useCallback } from "react";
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

export const App: React.FC = () => {
  const eng = useMotoTalkieEngine();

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

  const activeIntercom = eng.screen === "INTERCOM";
  const selectedPeer = eng.rosterCards.find((p) => p.peerId === eng.voiceTarget);
  const voiceTargetLabel =
    eng.voiceTarget === "ALL"
      ? "ALL (GROUP)"
      : `@${selectedPeer?.callsign || "RIDER"}`;

  const lcdTargetLabel =
    eng.voiceTarget === "ALL" ? "NODES / RTT" : `TX → ${voiceTargetLabel}`;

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

      <TopBar
        callsign={eng.callsign}
        statusKind={eng.statusKind}
        mode={eng.mode}
        onToggleMode={eng.toggleMode}
      />

      <LcdScreen
        role={eng.role}
        screen={eng.screen}
        statusText={eng.statusText}
        statusKind={eng.statusKind}
        rideCode={eng.rideCode}
        voiceTargetLabel={lcdTargetLabel}
        statNodes={eng.statNodes}
        statRtt={eng.statRtt}
        txLevel={eng.txLevel}
        rxLevel={eng.rxLevel}
        activeMicLabel={eng.activeMicLabel}
        activeSpeakerLabel={eng.activeSpeakerLabel}
      />

      {activeIntercom && (
        <div className="quick-voice-bar">
          <label htmlFor="voiceTargetSelect" className="mono voice-bar-label">
            VOICE TX
          </label>
          <select
            id="voiceTargetSelect"
            className="mono field-select voice-select"
            value={eng.voiceTarget}
            onChange={(e) => {
              const next = e.target.value || "ALL";
              eng.setVoiceTarget(next);
              const found = eng.rosterCards.find((r) => r.peerId === next);
              const lbl = next === "ALL" ? "GROUP (ALL)" : `@${found?.callsign || "RIDER"}`;
              eng.showBanner(`VOICE → ${lbl}`, false, false);
            }}
          >
            <option value="ALL">ALL (GROUP)</option>
            {eng.rosterCards
              .filter((r) => r.canVoiceSelect)
              .map((r) => (
                <option key={r.peerId} value={r.peerId}>
                  @{r.callsign}
                </option>
              ))}
          </select>
        </div>
      )}

      <div className="app-viewport">
        <RadioTab
          visible={eng.activeTab === "RADIO"}
          screen={eng.screen}
          isHost={eng.isHost}
          peerCount={eng.rosterCards.filter((r) => r.canVoiceSelect).length}
          callsign={eng.callsign}
          onChangeCallsign={eng.updateCallsign}
          onHostTx={eng.hostChannel}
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
          txMode={eng.txMode}
          onSetTxMode={eng.setTxMode}
          transmitting={eng.transmitting}
          forceMutedByHost={eng.forceMutedByHost}
          onToggleContinuousMute={eng.toggleContinuousMute}
          onPressPtt={eng.pressPtt}
          onReleasePtt={eng.releasePtt}
          voiceTargetLabel={voiceTargetLabel}
          onJumpToQr={() => {
            eng.setAppTab("SQUAD");
            eng.setQrOpen(true);
          }}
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
          audioInputs={eng.audioInputs}
          audioOutputs={eng.audioOutputs}
          selectedMicId={eng.selectedMicId}
          selectedSpeakerId={eng.selectedSpeakerId}
          supportsSinkId={eng.supportsSinkId}
          onChangeMic={eng.setSelectedMicId}
          onChangeSpeaker={eng.setSelectedSpeakerId}
          onRefreshDevices={eng.refreshAudioDevices}
          dsp={eng.dsp}
          activeDspBadge={eng.activeDspBadge}
          onSelectDspScope={eng.selectDspScope}
          onSelectDspPreset={eng.selectDspPreset}
          onUpdateDsp={eng.updateDsp}
          theme={eng.theme}
          mode={eng.mode}
          onSelectTheme={eng.setTheme}
          lanInfo={eng.lanInfo}
          notifStatus={eng.notifStatus}
          backgroundLanGuard={eng.backgroundLanGuard}
          onToggleBackgroundLan={eng.setBackgroundLanGuard}
          onTestNotification={eng.testOfflineNotification}
          onEnablePush={eng.enablePushOptIn}
        />
      </div>

      <BottomNav
        activeTab={eng.activeTab}
        onSelectTab={eng.setAppTab}
        activeIntercom={activeIntercom}
        role={eng.role}
        statNodes={eng.statNodes}
        unreadChats={eng.unreadChats}
        unreadAlerts={eng.unreadAlerts}
      />

      <div ref={eng.remoteAudioBinRef} className="hidden" />
    </main>
  );
};

export default App;
