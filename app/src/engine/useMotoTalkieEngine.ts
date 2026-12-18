import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AlertItem,
  AppTab,
  ChannelScope,
  ChatMessage,
  DiscoveredRide,
  DspPreset,
  DspScope,
  DspState,
  IncomingCallRing,
  PeerCardView,
  RideSessionLog,
  RoleName,
  RosterItem,
  SavedRecording,
  ScreenName,
  SignalEnvelope,
  ThemeMode,
  TxMode
} from "../types/radio";
import {
  decodePcm16Base64,
  electNextHostPeer,
  encodePcm16Base64,
  WS_VOICE_SAMPLE_RATE
} from "./wsVoiceRelay";
import {
  applyDspParamsToGraph,
  createRadioDspGraph,
  destroyDspGraph,
  playKeyUpTone,
  playRadioBeep,
  playSquelchTail,
  shouldApplyDspTo,
  VOICE_PRESETS,
  type DspNodes
} from "./dsp";
import {
  decodeSdpToken,
  encodeSdpToken
} from "./qr";
import {
  applyPlatformAttributes,
  createNativeLanBridge,
  detectPlatform,
  enforceWalkieWindowSize,
  lockPortraitOrientation,
  type LanBridgeHandle,
  type PlatformKind
} from "../native/platformBridge";
import {
  dispatchAppNotification,
  initNotificationSubsystem,
  requestOnlinePushOptIn
} from "../native/notifications";

declare global {
  interface Window {
    Peer?: new (
      id: string,
      opts: { debug: number; config: RTCConfiguration }
    ) => PeerBroker;
  }
}

interface PeerDataConn {
  peer: string;
  open: boolean;
  send: (data: unknown) => void;
  close: () => void;
  on: (event: string, cb: (arg?: unknown) => void) => void;
}

interface PeerBroker {
  disconnected: boolean;
  destroyed: boolean;
  reconnect: () => void;
  destroy: () => void;
  connect: (peerId: string, opts: { reliable: boolean }) => PeerDataConn;
  on: (event: string, cb: (arg?: unknown) => void) => void;
}

interface PeerSession {
  peerId: string;
  callsign: string;
  role: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  mutedByHost: boolean;
  selfMuted: boolean;
  connected: boolean;
  joinedAt: number;
  connectedAt: number | null;
  wsVoiceFallback: boolean;
  isManualOffline: boolean;
  rawRxAudioEl: HTMLAudioElement;
  rawRxStream: MediaStream | null;
  rxDspNodes: DspNodes | null;
  lastRxSpeechAt: number;
  rxCarrierActive: boolean;
  audioEl: HTMLAudioElement;
  iceRestartTimer: ReturnType<typeof setTimeout> | null;
  lastSeen: number;
}

const SESSION_LOGS_KEY = "mototalkie_session_logs_v1";
const RECORDING_PREF_KEY = "mototalkie_rec_pref_v1";

function loadSessionLogs(): RideSessionLog[] {
  try {
    const raw = localStorage.getItem(SESSION_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessionLogs(logs: RideSessionLog[]) {
  try {
    localStorage.setItem(SESSION_LOGS_KEY, JSON.stringify(logs.slice(0, 30)));
  } catch {}
}

const RTC_CONFIG_LOCAL_AND_STUN: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ],
  iceCandidatePoolSize: 4,
  bundlePolicy: "max-bundle",
  rtcpMuxPolicy: "require"
};

const RTC_CONFIG_OFFLINE_ONLY: RTCConfiguration = {
  iceServers: [],
  bundlePolicy: "max-bundle",
  rtcpMuxPolicy: "require"
};

const MODE_COLORS: Record<ThemeMode, string> = {
  dark: "#0c1017",
  light: "#f4f7fc"
};

const CALLSIGN_STORAGE_KEY = "mototalkie_callsign_v1";

function loadSavedCallsign(fallback: string): string {
  try {
    const saved = (localStorage.getItem(CALLSIGN_STORAGE_KEY) || "").trim().toUpperCase();
    return saved || fallback;
  } catch {
    return fallback;
  }
}

const CHANNEL_NAME = "mototalkie_local_lan_bus_v3";

function hostBrokerIdForCode(code: string): string {
  return `mototalkie-v3-host-${code}`;
}

function freshPeerId(): string {
  return (
    "BT-" +
    Math.random().toString(36).slice(2, 7).toUpperCase() +
    "-" +
    Date.now().toString(36).slice(-3).toUpperCase()
  );
}

function isPrivateLanHost(hostname: string): boolean {
  if (!hostname) return false;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".local")) return true;
  if (/^10\./.test(hostname) || /^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)) return true;
  return false;
}

export function buildJoinUrl(code: string, lanIp = "", wsPort = 8080): string {
  if (typeof window === "undefined") return `?join=${code}`;
  try {
    const u = new URL(window.location.href);
    const isNativeShellHost =
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "tauri.localhost" ||
      u.protocol === "capacitor:" ||
      u.protocol === "tauri:";

    if (!isNativeShellHost && (u.protocol === "http:" || u.protocol === "https:")) {
      u.searchParams.set("join", code);
      return u.toString();
    }
    // Webapp hosted locally on PC (node server.js) with resolved LAN IP
    if (detectPlatform() === "web" && lanIp && (u.protocol === "http:" || u.protocol === "https:")) {
      u.hostname = lanIp;
      u.searchParams.set("join", code);
      return u.toString();
    }
  } catch {}
  if (lanIp && detectPlatform() === "android") {
    return `https://${lanIp}:8443/?join=${code}&ip=${encodeURIComponent(lanIp)}&ws=${wsPort}`;
  }
  return lanIp
    ? `mototalkie://join?code=${code}&ip=${encodeURIComponent(lanIp)}&ws=${wsPort}`
    : `mototalkie://join?code=${code}`;
}

export function useMotoTalkieEngine() {
  const defaultTagRef = useRef<string>(
    loadSavedCallsign("RIDER-" + Math.floor(10 + Math.random() * 89))
  );

  const [platform] = useState<PlatformKind>(() => applyPlatformAttributes());
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem("mototalkie_theme_mode") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  const [activeTab, setActiveTabState] = useState<AppTab>("RADIO");
  const [screen, setScreen] = useState<ScreenName>("HOME");
  const [role, setRole] = useState<RoleName>("NONE");
  const [rideCode, setRideCode] = useState<string>("");
  const [callsign, setCallsignState] = useState<string>(defaultTagRef.current);
  const [txMode, setTxModeState] = useState<TxMode>("CONTINUOUS");
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [forceMutedByHost, setForceMutedByHost] = useState<boolean>(false);
  const [isPttPressed, setIsPttPressed] = useState<boolean>(false);
  const [voiceTarget, setVoiceTargetState] = useState<string>("ALL");

  const [statusText, setStatusText] = useState<string>("READY");
  const [statusKind, setStatusKind] = useState<"ready" | "linked" | "syncing" | "tx" | "linking">("ready");
  const [statNodes, setStatNodes] = useState<number>(0);
  const [statRtt, setStatRtt] = useState<string>("--ms");
  const [txLevel, setTxLevel] = useState<number>(0);
  const [rxLevel, setRxLevel] = useState<number>(0);
  const [activeMicLabel, setActiveMicLabel] = useState<string>("INT");
  const [activeSpeakerLabel, setActiveSpeakerLabel] = useState<string>("BT");

  const [audioInputs, setAudioInputs] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [audioOutputs, setAudioOutputs] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>("");
  const [supportsSinkId, setSupportsSinkId] = useState<boolean>(false);

  const [dsp, setDsp] = useState<DspState>({
    scope: "TX",
    preset: "BYPASS",
    hpf: 80,
    lpf: 8500,
    noise: 0,
    gate: 0,
    voiceNc: false,
    echoGuard: true,
    comp: false,
    squelchTail: false
  });
  const [selfMonitor, setSelfMonitor] = useState<boolean>(false);

  const [banner, setBanner] = useState<{ message: string; isError: boolean } | null>(null);
  const [warnVisible, setWarnVisible] = useState<boolean>(false);
  const [warnFlashAnim, setWarnFlashAnim] = useState<boolean>(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallRing | null>(null);

  const [notifications, setNotifications] = useState<AlertItem[]>([]);
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);
  const [unreadChats, setUnreadChats] = useState<number>(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatTarget, setChatTarget] = useState<string>("ALL");
  const [discoveredRides, setDiscoveredRides] = useState<DiscoveredRide[]>([]);
  const [rosterCards, setRosterCards] = useState<PeerCardView[]>([]);

  const [qrOpen, setQrOpen] = useState<boolean>(false);
  const [joinCodeInput, setJoinCodeInput] = useState<string>("");
  const [clientLocalOfferToken, setClientLocalOfferToken] = useState<string>("");
  const [hostLocalAnswerToken, setHostLocalAnswerToken] = useState<string>("");

  const [lanInfo, setLanInfo] = useState<{ active: boolean; lanIp: string; wsPort: number }>({
    active: false,
    lanIp: "",
    wsPort: 8080
  });
  const [manualHostIp, setManualHostIp] = useState<string>(() => {
    try {
      return localStorage.getItem("mototalkie_manual_host_ip") || "";
    } catch {
      return "";
    }
  });
  const [notifStatus, setNotifStatus] = useState<{ localGranted: boolean; pushReady: boolean }>({
    localGranted: false,
    pushReady: false
  });
  const [backgroundLanGuard, setBackgroundLanGuard] = useState<boolean>(false);
  const [channelScope, setChannelScope] = useState<ChannelScope>("public");
  const [wsVoiceActive, setWsVoiceActive] = useState<boolean>(false);
  const [sessionRecordingEnabled, setSessionRecordingEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(RECORDING_PREF_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [savedRecordings, setSavedRecordings] = useState<SavedRecording[]>([]);
  const [sessionLogs, setSessionLogs] = useState<RideSessionLog[]>(() => loadSessionLogs());

  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
    secondaryLabel?: string;
    onSecondary?: () => void;
  } | null>(null);

  // Mutable engine refs for real-time audio/WebRTC callbacks
  const peerIdRef = useRef<string>(freshPeerId());
  const roleRef = useRef<RoleName>("NONE");
  const rideCodeRef = useRef<string>("");
  const hostLogicalIdRef = useRef<string | null>(null);
  const callsignRef = useRef<string>(defaultTagRef.current);
  const activeTabRef = useRef<AppTab>("RADIO");
  const txModeRef = useRef<TxMode>("CONTINUOUS");
  const isMutedRef = useRef<boolean>(false);
  const forceMutedByHostRef = useRef<boolean>(false);
  const isPttPressedRef = useRef<boolean>(false);
  const voiceTargetRef = useRef<string>("ALL");
  const dspRef = useRef<DspState>(dsp);
  const selfMonitorRef = useRef<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const rawMicStreamRef = useRef<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const dspNodesRef = useRef<DspNodes | null>(null);
  const localMeterSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const lastLocalSpeechAtRef = useRef<number>(0);

  const peersRef = useRef<Map<string, PeerSession>>(new Map());
  const rosterSnapshotRef = useRef<RosterItem[]>([]);
  const discoveredRidesRef = useRef<Map<string, DiscoveredRide>>(new Map());
  const rxAnalysersRef = useRef<
    Map<
      string,
      {
        source: MediaStreamAudioSourceNode;
        analyser: AnalyserNode;
        rxPlayGain: GainNode;
        data: Uint8Array<ArrayBuffer>;
        stream: MediaStream;
      }
    >
  >(new Map());
  const rxMeterRunningRef = useRef<boolean>(false);

  const peerBrokerRef = useRef<PeerBroker | null>(null);
  const dataConnsRef = useRef<Map<string, PeerDataConn>>(new Map());
  const lanWsRef = useRef<WebSocket | null>(null);
  const directHostWsRef = useRef<WebSocket | null>(null);
  const pendingLanJoinRef = useRef<SignalEnvelope | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const lanBridgeRef = useRef<LanBridgeHandle | null>(null);

  const msgSeqRef = useRef<number>(0);
  const voiceSeqRef = useRef<number>(0);
  const offlineSeqRef = useRef<number>(0);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const seenVoiceIdsRef = useRef<Set<string>>(new Set());
  const wakeLockRef = useRef<{ release: () => Promise<void>; addEventListener: (ev: string, cb: () => void) => void } | null>(null);

  const statsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const beaconTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const keepaliveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clientReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hostLastHeartbeatRef = useRef<number>(Date.now());
  const preferLanOnlyIceRef = useRef<boolean>(false);
  const wsVoiceProcRef = useRef<ScriptProcessorNode | null>(null);
  const wsVoiceMuteGainRef = useRef<GainNode | null>(null);
  const wsVoiceSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const wsVoiceStreamRef = useRef<MediaStream | null>(null);
  const wsPlayHeadRef = useRef<Map<string, number>>(new Map());
  const mixDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const mixMicSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mixMicStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordingStartedAtRef = useRef<number>(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionRecPrefRef = useRef<boolean>(sessionRecordingEnabled);
  const activeSessionLogRef = useRef<RideSessionLog | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warnOverlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ringToneTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const remoteAudioBinRef = useRef<HTMLDivElement | null>(null);

  dspRef.current = dsp;
  roleRef.current = role;
  rideCodeRef.current = rideCode;
  activeTabRef.current = activeTab;
  txModeRef.current = txMode;
  isMutedRef.current = isMuted;
  forceMutedByHostRef.current = forceMutedByHost;
  isPttPressedRef.current = isPttPressed;
  voiceTargetRef.current = voiceTarget;

  const getCleanCallsign = useCallback(() => {
    const raw = (callsignRef.current || "").trim().toUpperCase().replace(/[^A-Z0-9\-_ ]/g, "");
    const clean = raw || defaultTagRef.current;
    callsignRef.current = clean;
    return clean;
  }, []);

  const ensureAudioContextUnlocked = useCallback(() => {
    try {
      if (!audioCtxRef.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new AC();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    } catch {}
    return audioCtxRef.current;
  }, []);

  const addNotification = useCallback((message: string, isError = false) => {
    const time = new Date().toTimeString().slice(0, 8);
    const entry: AlertItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message: message.toUpperCase(),
      isError,
      time
    };
    setNotifications((prev) => [entry, ...prev].slice(0, 50));
    if (activeTabRef.current !== "ALERTS") {
      setUnreadAlerts((n) => n + 1);
    }
  }, []);

  const showBanner = useCallback(
    (message: string, isError = true, logNotification = true) => {
      if (logNotification) addNotification(message, isError);
      setBanner({ message: message.toUpperCase(), isError });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setBanner(null), 3500);
    },
    [addNotification]
  );

  const hideBanner = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setBanner(null);
  }, []);

  const isLocallyTransmitting = useCallback(() => {
    const localAllowed =
      txModeRef.current === "CONTINUOUS" ? !isMutedRef.current : isPttPressedRef.current;
    return localAllowed && !forceMutedByHostRef.current;
  }, []);

  const applyThemeAndMode = useCallback((nextMode: ThemeMode) => {
    const m: ThemeMode = nextMode === "light" ? "light" : "dark";
    setMode(m);
    document.documentElement.setAttribute("data-mode", m);
    const meta = document.getElementById("metaThemeColor");
    if (meta) meta.setAttribute("content", MODE_COLORS[m]);
    try {
      localStorage.setItem("mototalkie_theme_mode", m);
    } catch {}
  }, []);

  useEffect(() => {
    applyThemeAndMode(mode);
  }, [applyThemeAndMode, mode]);

  const setAppTab = useCallback((tab: AppTab) => {
    activeTabRef.current = tab;
    setActiveTabState(tab);
    if (tab === "CHAT") setUnreadChats(0);
    if (tab === "ALERTS") setUnreadAlerts(0);
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: string) => Promise<typeof wakeLockRef.current> };
      };
      if (nav.wakeLock && !wakeLockRef.current && roleRef.current !== "NONE") {
        const wl = await nav.wakeLock.request("screen");
        wakeLockRef.current = wl;
        wl?.addEventListener("release", () => {
          wakeLockRef.current = null;
        });
      }
    } catch {}
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const playWarningSiren = useCallback(() => {
    const ctx = ensureAudioContextUnlocked();
    playRadioBeep(ctx, 880, 0.12);
    setTimeout(() => playRadioBeep(ctx, 1320, 0.14), 140);
    setTimeout(() => playRadioBeep(ctx, 880, 0.12), 300);
    setWarnFlashAnim(false);
    setTimeout(() => setWarnFlashAnim(true), 10);
    setWarnVisible(true);
    if (warnOverlayTimerRef.current) clearTimeout(warnOverlayTimerRef.current);
    warnOverlayTimerRef.current = setTimeout(() => setWarnVisible(false), 3200);
  }, [ensureAudioContextUnlocked]);

  const stopRingToneLoop = useCallback(() => {
    if (ringToneTimerRef.current) {
      clearInterval(ringToneTimerRef.current);
      ringToneTimerRef.current = null;
    }
  }, []);

  const startRingToneLoop = useCallback(() => {
    stopRingToneLoop();
    const chirp = () => {
      const ctx = ensureAudioContextUnlocked();
      playRadioBeep(ctx, 1180, 0.09);
      setTimeout(() => playRadioBeep(ctx, 1520, 0.11), 110);
    };
    chirp();
    ringToneTimerRef.current = setInterval(chirp, 1600);
  }, [ensureAudioContextUnlocked, stopRingToneLoop]);

  const renderRoster = useCallback(() => {
    const peers = peersRef.current;
    const myId = peerIdRef.current;
    const mySign = getCleanCallsign();

    if (roleRef.current === "CLIENT" && rosterSnapshotRef.current.length > 0) {
      const items = rosterSnapshotRef.current;
      setStatNodes(items.length);
      setRosterCards(
        items.map((item) => {
          const p = peers.get(item.peerId) || (item.role === "HOST" ? peers.get("OFFLINE-HOST") : undefined);
          const isMe = item.peerId === myId;
          return {
            peerId: item.peerId,
            callsign: item.callsign,
            role: item.role,
            connected: isMe || Boolean(p && (p.connected || p.wsVoiceFallback)),
            mutedByHost: Boolean(p ? p.mutedByHost : item.mutedByHost),
            selfMuted: isMe ? !isLocallyTransmitting() : Boolean(p ? p.selfMuted : item.muted),
            canVoiceSelect: Boolean(!isMe && p),
            joinedAt: item.joinedAt,
            connectedAt: isMe ? activeSessionLogRef.current ? Date.parse(activeSessionLogRef.current.startedAt) : null : (p?.connectedAt ?? item.connectedAt ?? null)
          };
        })
      );
      return;
    }

    const list: PeerCardView[] = [
      {
        peerId: myId,
        callsign: mySign,
        role: roleRef.current,
        connected: true,
        mutedByHost: false,
        selfMuted: !isLocallyTransmitting(),
        canVoiceSelect: false,
        joinedAt: activeSessionLogRef.current ? Date.parse(activeSessionLogRef.current.startedAt) : undefined,
        connectedAt: activeSessionLogRef.current ? Date.parse(activeSessionLogRef.current.startedAt) : null
      }
    ];
    peers.forEach((p) => {
      list.push({
        peerId: p.peerId,
        callsign: p.callsign,
        role: p.role,
        connected: p.connected || p.wsVoiceFallback,
        mutedByHost: p.mutedByHost,
        selfMuted: p.selfMuted,
        canVoiceSelect: true,
        joinedAt: p.joinedAt,
        connectedAt: p.connectedAt
      });
    });
    setStatNodes(1 + peers.size);
    setRosterCards(list);
  }, [getCleanCallsign, isLocallyTransmitting]);

  const sendSignal = useCallback(
    (packet: SignalEnvelope) => {
      const envelope: SignalEnvelope = {
        ...packet,
        from: peerIdRef.current,
        callsign: getCleanCallsign(),
        msgId: packet.msgId || `${peerIdRef.current}-${++msgSeqRef.current}`,
        ts: packet.ts || Date.now()
      };

      const raw = JSON.stringify(envelope);
      let sentDirectDc = false;
      if (envelope.to && peersRef.current.has(envelope.to)) {
        const targetPeer = peersRef.current.get(envelope.to);
        if (targetPeer?.dc && targetPeer.dc.readyState === "open") {
          try {
            targetPeer.dc.send(raw);
            sentDirectDc = true;
          } catch {}
        }
      }
      if (!sentDirectDc && roleRef.current === "CLIENT") {
        const hostPeer =
          (hostLogicalIdRef.current ? peersRef.current.get(hostLogicalIdRef.current) : undefined) ||
          peersRef.current.get("OFFLINE-HOST");
        if (hostPeer?.dc && hostPeer.dc.readyState === "open") {
          try {
            hostPeer.dc.send(raw);
          } catch {}
        }
      }

      if (lanWsRef.current && lanWsRef.current.readyState === WebSocket.OPEN) {
        try {
          lanWsRef.current.send(raw);
        } catch {}
      }
      wsPoolRef.current.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          try { ws.send(raw); } catch {}
        }
      });

      // Send via native UDP/LAN broadcast (Android/iOS/Windows zero-internet Wi-Fi/Hotspot)
      lanBridgeRef.current?.send(envelope).catch(() => {});

      if (envelope.to && dataConnsRef.current.has(envelope.to)) {
        const dc = dataConnsRef.current.get(envelope.to);
        if (dc && dc.open) {
          try { dc.send(envelope); } catch {}
        }
      } else if (roleRef.current === "CLIENT") {
        const hc =
          dataConnsRef.current.get(hostBrokerIdForCode(rideCodeRef.current)) ||
          dataConnsRef.current.values().next().value;
        if (hc && hc.open) {
          try { hc.send(envelope); } catch {}
        }
      } else if (!envelope.to || envelope.to === "ALL") {
        dataConnsRef.current.forEach((c) => {
          if (c && c.open) {
            try { c.send(envelope); } catch {}
          }
        });
      }

      if (bcRef.current) {
        try { bcRef.current.postMessage(envelope); } catch {}
      }
      try {
        localStorage.setItem(CHANNEL_NAME, raw);
      } catch {}
    },
    [getCleanCallsign]
  );

  const appendSessionEvent = useCallback((type: string, detail: string) => {
    const log = activeSessionLogRef.current;
    if (!log) return;
    log.events.push({
      time: new Date().toISOString(),
      type,
      detail
    });
    if (log.events.length > 40) {
      log.events = log.events.slice(-40);
    }
    setSessionLogs((prev) => {
      const next = [ { ...log, events: [...log.events], peersJoined: [...log.peersJoined] }, ...prev.filter((x) => x.sessionId !== log.sessionId) ].slice(0, 30);
      saveSessionLogs(next);
      return next;
    });
  }, []);

  const startNewSessionLog = useCallback(
    (rideCode: string, roleName: "HOST" | "CLIENT", hostName: string) => {
      const entry: RideSessionLog = {
        sessionId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        rideCode,
        startedAt: new Date().toISOString(),
        endedAt: null,
        durationSec: 0,
        hostCallsign: hostName,
        role: roleName,
        peersJoined: [],
        recordingCount: 0,
        events: [{ time: new Date().toISOString(), type: "SESSION_START", detail: `${roleName} on CH ${rideCode}` }]
      };
      activeSessionLogRef.current = entry;
      setSessionLogs((prev) => {
        const next = [entry, ...prev].slice(0, 30);
        saveSessionLogs(next);
        return next;
      });
    },
    []
  );

  const finalizeSessionLog = useCallback((reason: string) => {
    const log = activeSessionLogRef.current;
    if (!log) return;
    const endedMs = Date.now();
    const startMs = Date.parse(log.startedAt) || endedMs;
    log.endedAt = new Date(endedMs).toISOString();
    log.durationSec = Math.max(0, Math.round((endedMs - startMs) / 1000));
    log.events.push({ time: log.endedAt, type: "SESSION_END", detail: reason });
    const snapshot = { ...log, events: [...log.events], peersJoined: [...log.peersJoined] };
    activeSessionLogRef.current = null;
    setSessionLogs((prev) => {
      const next = [snapshot, ...prev.filter((x) => x.sessionId !== snapshot.sessionId)].slice(0, 30);
      saveSessionLogs(next);
      return next;
    });
  }, []);

  const ensureMixBus = useCallback(() => {
    const ctx = ensureAudioContextUnlocked();
    if (!ctx || typeof ctx.createMediaStreamDestination !== "function") return null;
    if (!mixDestRef.current || mixDestRef.current.context !== ctx) {
      mixDestRef.current = ctx.createMediaStreamDestination();
    }
    const txStream = localStreamRef.current || rawMicStreamRef.current;
    if (txStream && mixMicStreamRef.current !== txStream) {
      if (mixMicSourceRef.current) {
        try { mixMicSourceRef.current.disconnect(); } catch {}
      }
      try {
        const src = ctx.createMediaStreamSource(txStream);
        src.connect(mixDestRef.current);
        mixMicSourceRef.current = src;
        mixMicStreamRef.current = txStream;
      } catch {}
    }
    return mixDestRef.current;
  }, [ensureAudioContextUnlocked]);

  const stopSessionRecording = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try { rec.stop(); } catch {}
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  const startSessionRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") return;
    if (typeof MediaRecorder === "undefined") {
      showBanner("RECORDING UNSUPPORTED ON BROWSER", true);
      return;
    }
    const dest = ensureMixBus();
    if (!dest) {
      showBanner("AUDIO MIXER NOT READY", true);
      return;
    }
    try {
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
      const mr = mimeType ? new MediaRecorder(dest.stream, { mimeType }) : new MediaRecorder(dest.stream);
      recordChunksRef.current = [];
      const startedAt = new Date().toISOString();
      recordingStartedAtRef.current = Date.now();
      const recRideCode = rideCodeRef.current || "LOCAL";

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const chunks = recordChunksRef.current;
        recordChunksRef.current = [];
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000));
        const url = URL.createObjectURL(blob);
        const item: SavedRecording = {
          id: `rec-${Date.now().toString(36)}`,
          rideCode: recRideCode,
          startedAt,
          durationSec,
          mimeType: blob.type || "audio/webm",
          url,
          sizeBytes: blob.size
        };
        setSavedRecordings((prev) => [item, ...prev].slice(0, 20));
        if (activeSessionLogRef.current) {
          activeSessionLogRef.current.recordingCount += 1;
        }
        appendSessionEvent("RECORDING_SAVED", `${durationSec}s (${Math.round(blob.size / 1024)} KB)`);
        showBanner(`REC SAVED (${durationSec}s)`, false);
      };

      mr.start(1000);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setRecordingSeconds(0);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(Math.max(0, Math.round((Date.now() - recordingStartedAtRef.current) / 1000)));
      }, 500);
      appendSessionEvent("RECORDING_STARTED", `CH ${recRideCode}`);
      showBanner("RECORDING STARTED", false, false);
    } catch {
      showBanner("RECORDING FAILED TO START", true);
    }
  }, [appendSessionEvent, ensureMixBus, showBanner]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopSessionRecording();
    } else {
      startSessionRecording();
    }
  }, [isRecording, startSessionRecording, stopSessionRecording]);

  const sendVoicePacket = useCallback(
    (packet: SignalEnvelope) => {
      const vid = `${peerIdRef.current}-v-${++voiceSeqRef.current}`;
      const envelope: SignalEnvelope = {
        ...packet,
        from: peerIdRef.current,
        callsign: getCleanCallsign(),
        msgId: vid,
        ts: Date.now()
      };
      const raw = JSON.stringify(envelope);

      // Single-best-transport delivery to avoid multi-path flooding / duplicate echo
      if (envelope.to && envelope.to !== "ALL") {
        const target = peersRef.current.get(envelope.to);
        if (target?.dc && target.dc.readyState === "open") {
          try {
            target.dc.send(raw);
            return;
          } catch {}
        }
      }

      if (roleRef.current === "HOST") {
        if (lanBridgeRef.current?.active) {
          lanBridgeRef.current.send(envelope).catch(() => {});
        } else if (lanWsRef.current?.readyState === WebSocket.OPEN) {
          try { lanWsRef.current.send(raw); } catch {}
        }
        return;
      }

      // Client prefers one open direct host WebSocket -> local lanWs -> native bridge -> Host DC
      for (const ws of wsPoolRef.current.values()) {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(raw);
            return;
          } catch {}
        }
      }
      if (lanWsRef.current?.readyState === WebSocket.OPEN) {
        try {
          lanWsRef.current.send(raw);
          return;
        } catch {}
      }
      if (lanBridgeRef.current?.active) {
        lanBridgeRef.current.send(envelope).catch(() => {});
        return;
      }
      const hostPeer =
        (hostLogicalIdRef.current ? peersRef.current.get(hostLogicalIdRef.current) : undefined) ||
        peersRef.current.get("OFFLINE-HOST");
      if (hostPeer?.dc && hostPeer.dc.readyState === "open") {
        try { hostPeer.dc.send(raw); } catch {}
      }
    },
    [getCleanCallsign]
  );

  const stopWsVoiceCapture = useCallback(() => {
    if (wsVoiceProcRef.current) {
      try { wsVoiceProcRef.current.disconnect(); } catch {}
      wsVoiceProcRef.current.onaudioprocess = null;
      wsVoiceProcRef.current = null;
    }
    if (wsVoiceSourceRef.current) {
      try { wsVoiceSourceRef.current.disconnect(); } catch {}
      wsVoiceSourceRef.current = null;
    }
    if (wsVoiceMuteGainRef.current) {
      try { wsVoiceMuteGainRef.current.disconnect(); } catch {}
      wsVoiceMuteGainRef.current = null;
    }
    wsVoiceStreamRef.current = null;
  }, []);

  const syncWsVoiceCapture = useCallback(
    (needRelay: boolean) => {
      if (!needRelay || roleRef.current === "NONE") {
        stopWsVoiceCapture();
        return;
      }
      const stream = localStreamRef.current || rawMicStreamRef.current;
      const ctx = ensureAudioContextUnlocked();
      if (!stream || !ctx || typeof ctx.createScriptProcessor !== "function") return;
      if (wsVoiceProcRef.current && wsVoiceStreamRef.current === stream) return;
      stopWsVoiceCapture();
      try {
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(1024, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;

        proc.onaudioprocess = (ev) => {
          if (roleRef.current === "NONE" || !isLocallyTransmitting()) return;
          let hasFallbackPeer = false;
          peersRef.current.forEach((p, id) => {
            if (!p.wsVoiceFallback) return;
            if (voiceTargetRef.current === "ALL" || voiceTargetRef.current === id) {
              hasFallbackPeer = true;
            }
          });
          if (!hasFallbackPeer) return;
          const chan = ev.inputBuffer.getChannelData(0);
          const b64 = encodePcm16Base64(chan, ctx.sampleRate, WS_VOICE_SAMPLE_RATE);
          if (!b64) return;
          sendVoicePacket({
            type: "WS_VOICE",
            to: voiceTargetRef.current,
            rideCode: rideCodeRef.current,
            sr: WS_VOICE_SAMPLE_RATE,
            pcm: b64
          });
        };

        src.connect(proc);
        proc.connect(silentGain);
        silentGain.connect(ctx.destination);
        wsVoiceSourceRef.current = src;
        wsVoiceProcRef.current = proc;
        wsVoiceMuteGainRef.current = silentGain;
        wsVoiceStreamRef.current = stream;
      } catch {}
    },
    [ensureAudioContextUnlocked, isLocallyTransmitting, sendVoicePacket, stopWsVoiceCapture]
  );

  const playWsVoiceFrame = useCallback(
    (senderId: string, base64Pcm: string, sr = WS_VOICE_SAMPLE_RATE) => {
      const ctx = ensureAudioContextUnlocked();
      if (!ctx || !base64Pcm) return;
      const samples = decodePcm16Base64(base64Pcm);
      if (samples.length === 0) return;

      let peak = 0;
      for (let i = 0; i < samples.length; i += 4) {
        const a = Math.abs(samples[i]);
        if (a > peak) peak = a;
      }
      setRxLevel(Math.min(100, Math.round(peak * 140)));

      try {
        const sampleRate = sr >= 8000 && sr <= 48000 ? sr : WS_VOICE_SAMPLE_RATE;
        const buf = ctx.createBuffer(1, samples.length, sampleRate);
        buf.getChannelData(0).set(samples);
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const gain = ctx.createGain();
        const duckVol =
          !dspRef.current.echoGuard
            ? 1.0
            : txModeRef.current === "PTT" && isPttPressedRef.current
            ? 0.35
            : 1.0;
        gain.gain.value = duckVol;
        src.connect(gain);
        gain.connect(ctx.destination);
        if (mixDestRef.current && mixDestRef.current.context === ctx) {
          gain.connect(mixDestRef.current);
        }

        const nowAudio = ctx.currentTime;
        const prevHead = wsPlayHeadRef.current.get(senderId) || 0;
        // Strict low-latency jitter window [35ms..200ms] so delayed packets snap cleanly instead of creating echo/lag
        const startAt =
          prevHead > nowAudio + 0.005 && prevHead < nowAudio + 0.2
            ? prevHead
            : nowAudio + 0.035;
        wsPlayHeadRef.current.set(senderId, startAt + buf.duration);
        src.start(startAt);
      } catch {}
    },
    [ensureAudioContextUnlocked]
  );

  const buildRosterSnapshot = useCallback((): RosterItem[] => {
    const snapshot: RosterItem[] = [
      {
        peerId: peerIdRef.current,
        callsign: getCleanCallsign(),
        role: "HOST",
        muted: !isLocallyTransmitting(),
        mutedByHost: false,
        joinedAt: activeSessionLogRef.current ? Date.parse(activeSessionLogRef.current.startedAt) : Date.now(),
        connectedAt: activeSessionLogRef.current ? Date.parse(activeSessionLogRef.current.startedAt) : Date.now()
      }
    ];
    peersRef.current.forEach((p) => {
      snapshot.push({
        peerId: p.peerId,
        callsign: p.callsign,
        role: "UNIT",
        muted: p.mutedByHost || p.selfMuted,
        mutedByHost: Boolean(p.mutedByHost),
        joinedAt: p.joinedAt,
        connectedAt: p.connectedAt
      });
    });
    return snapshot;
  }, [getCleanCallsign, isLocallyTransmitting]);

  const broadcastRosterSync = useCallback(() => {
    if (roleRef.current !== "HOST") return;
    const snapshot = buildRosterSnapshot();
    rosterSnapshotRef.current = snapshot;
    peersRef.current.forEach((p) => {
      sendSignal({
        type: "ROSTER_SYNC",
        to: p.peerId,
        rideCode: rideCodeRef.current || "OFFLINE",
        roster: snapshot
      });
    });
  }, [buildRosterSnapshot, sendSignal]);

  const applyRemoteEchoDucking = useCallback(
    (_isLocalSpeakingNow: boolean) => {
      const duckVol = !dspRef.current.echoGuard
        ? 1.0
        : txModeRef.current === "PTT" && isPttPressedRef.current
        ? 0.35
        : 1.0;

      peersRef.current.forEach((peer, id) => {
        if (peer.audioEl && !peer.mutedByHost) {
          peer.audioEl.volume = duckVol;
        }
        const rxEntry = rxAnalysersRef.current.get(id);
        if (rxEntry && audioCtxRef.current) {
          const needWebAudioFallback =
            !peer.mutedByHost &&
            (!peer.audioEl || peer.audioEl.paused || peer.audioEl.muted) &&
            !shouldApplyDspTo(dspRef.current, "RX");
          rxEntry.rxPlayGain.gain.setTargetAtTime(
            needWebAudioFallback ? duckVol : 0.0,
            audioCtxRef.current.currentTime,
            0.02
          );
        }
      });
    },
    []
  );

  const applyMicrophoneGate = useCallback(() => {
    const shouldTransmit = isLocallyTransmitting() || (roleRef.current === "NONE" && selfMonitorRef.current);
    if (rawMicStreamRef.current) {
      rawMicStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = shouldTransmit;
      });
    }
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = shouldTransmit;
      });
    }
    applyRemoteEchoDucking(txModeRef.current === "PTT" && isPttPressedRef.current);
    renderRoster();
  }, [applyRemoteEchoDucking, isLocallyTransmitting, renderRoster]);

  const cleanupDspNodes = useCallback(() => {
    if (dspNodesRef.current) {
      destroyDspGraph(dspNodesRef.current);
      dspNodesRef.current = null;
    }
  }, []);

  const buildOutgoingStream = useCallback(() => {
    cleanupDspNodes();
    if (!rawMicStreamRef.current) return null;
    const needDspNode =
      shouldApplyDspTo(dspRef.current, "TX") || (roleRef.current === "NONE" && selfMonitorRef.current);
    if (!needDspNode) {
      localStreamRef.current = rawMicStreamRef.current;
      return localStreamRef.current;
    }
    try {
      const ctx = ensureAudioContextUnlocked();
      if (!ctx) {
        localStreamRef.current = rawMicStreamRef.current;
        return localStreamRef.current;
      }
      dspNodesRef.current = createRadioDspGraph(
        ctx,
        rawMicStreamRef.current,
        "TX",
        dspRef.current,
        isLocallyTransmitting(),
        selfMonitorRef.current
      );
      localStreamRef.current = dspNodesRef.current.dest.stream;
      return localStreamRef.current;
    } catch {
      localStreamRef.current = rawMicStreamRef.current;
      return localStreamRef.current;
    }
  }, [cleanupDspNodes, ensureAudioContextUnlocked, isLocallyTransmitting]);

  const applyRxDspPipeline = useCallback(
    (session: PeerSession) => {
      if (!session || !session.rawRxStream || !session.audioEl) return;
      const wantRx = shouldApplyDspTo(dspRef.current, "RX");
      if (wantRx) {
        if (session.rxDspNodes) {
          applyDspParamsToGraph(audioCtxRef.current, session.rxDspNodes, dspRef.current, true, false);
        } else {
          try {
            const ctx = ensureAudioContextUnlocked();
            if (ctx) {
              session.rxDspNodes = createRadioDspGraph(ctx, session.rawRxStream, "RX", dspRef.current, true, false);
              session.audioEl.srcObject = session.rxDspNodes.dest.stream;
              session.audioEl.play().catch(() => {});
            }
          } catch {
            session.audioEl.srcObject = session.rawRxStream;
          }
        }
      } else {
        if (session.rxDspNodes) {
          destroyDspGraph(session.rxDspNodes);
          session.rxDspNodes = null;
        }
        if (session.audioEl.srcObject !== session.rawRxStream) {
          session.audioEl.srcObject = session.rawRxStream;
          session.audioEl.play().catch(() => {});
        }
      }
    },
    [ensureAudioContextUnlocked]
  );

  const syncOutgoingTrackToPeers = useCallback(() => {
    const stream = buildOutgoingStream();
    const activeTrack = stream ? stream.getAudioTracks()[0] : null;
    const transmitting = isLocallyTransmitting();
    if (rawMicStreamRef.current) {
      rawMicStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = transmitting;
      });
    }
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = transmitting;
      });
    }
    peersRef.current.forEach((peer, peerId) => {
      const sender = peer.pc.getSenders().find((s) => !s.track || s.track.kind === "audio");
      if (!sender) return;
      const allowed = voiceTargetRef.current === "ALL" || voiceTargetRef.current === peerId;
      sender.replaceTrack(allowed && activeTrack ? activeTrack : null).catch(() => {});
    });
    if (roleRef.current !== "NONE") {
      ensureMixBus();
      const anyWs = Array.from(peersRef.current.values()).some((p) => p.wsVoiceFallback);
      if (anyWs) syncWsVoiceCapture(true);
    }
  }, [buildOutgoingStream, ensureMixBus, isLocallyTransmitting, syncWsVoiceCapture]);

  const refreshOverallConnectionStatus = useCallback(() => {
    let anyConnected = false;
    let anySyncing = false;
    let anyWsFallback = false;
    peersRef.current.forEach((p) => {
      const s = p.pc.iceConnectionState;
      if (s === "connected" || s === "completed") {
        anyConnected = true;
      } else if (p.wsVoiceFallback) {
        anyConnected = true;
        anyWsFallback = true;
      } else if (s === "new" || s === "checking" || s === "disconnected") {
        anySyncing = true;
      }
    });
    setWsVoiceActive(anyWsFallback);
    syncWsVoiceCapture(anyWsFallback);

    if (anyConnected) {
      setStatusKind("linked");
      setStatusText(anyWsFallback ? "LAN VOICE" : "LINKED");
      if (!statsTimerRef.current) {
        statsTimerRef.current = setInterval(async () => {
          let bestRtt: number | null = null;
          for (const peer of peersRef.current.values()) {
            if (!peer.connected) continue;
            try {
              const stats = await peer.pc.getStats();
              stats.forEach((report) => {
                if (
                  report.type === "candidate-pair" &&
                  report.state === "succeeded" &&
                  typeof report.currentRoundTripTime === "number"
                ) {
                  const ms = Math.round(report.currentRoundTripTime * 1000);
                  if (bestRtt === null || ms < bestRtt) bestRtt = ms;
                }
              });
            } catch {}
          }
          setStatRtt(bestRtt !== null ? `${bestRtt}ms` : "--ms");
        }, 1500);
      }
    } else if (anySyncing) {
      setStatusKind("syncing");
      setStatusText("SYNCING");
    } else if (roleRef.current === "HOST") {
      setStatusKind("tx");
      setStatusText("TX LIVE");
    } else if (roleRef.current === "CLIENT") {
      setStatusKind("linking");
      setStatusText("LINKING");
    } else {
      setStatusKind("ready");
      setStatusText("READY");
    }
  }, []);

  const refreshAudioDevices = useCallback(
    async (requestPermissionFirst = false) => {
      try {
        if (requestPermissionFirst && navigator.mediaDevices?.getUserMedia) {
          const temp = await navigator.mediaDevices.getUserMedia({ audio: true });
          temp.getTracks().forEach((t) => t.stop());
        }
        if (!navigator.mediaDevices?.enumerateDevices) return;
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices
          .filter((d) => d.kind === "audioinput")
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: "MIC: " + (d.label || `CH-${idx + 1}`).toUpperCase()
          }));
        const outputs = devices
          .filter((d) => d.kind === "audiooutput")
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: "OUT: " + (d.label || `SPK-${idx + 1}`).toUpperCase()
          }));
        setAudioInputs(inputs);
        setAudioOutputs(outputs);
        const testAudio = document.createElement("audio") as HTMLAudioElement & {
          setSinkId?: (id: string) => Promise<void>;
        };
        setSupportsSinkId(outputs.length > 0 && typeof testAudio.setSinkId === "function");
      } catch {
        showBanner("HW SCAN ERR", true);
      }
    },
    [showBanner]
  );

  const applyOutputRoutingToElement = useCallback(
    async (audioEl: HTMLAudioElement, explicitSinkId?: string) => {
      const sinkId = explicitSinkId ?? selectedSpeakerId;
      const found = audioOutputs.find((o) => o.deviceId === sinkId);
      const rawLabel = found ? found.label.replace("OUT: ", "") : "BT";
      setActiveSpeakerLabel(rawLabel.slice(0, 10));
      const elWithSink = audioEl as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      if (sinkId && typeof elWithSink.setSinkId === "function") {
        try {
          await elWithSink.setSinkId(sinkId);
        } catch {}
      }
    },
    [audioOutputs, selectedSpeakerId]
  );

  const registerRxAnalyser = useCallback(
    (peerId: string, stream: MediaStream) => {
      try {
        const ctx = ensureAudioContextUnlocked();
        if (!ctx) return;
        const prev = rxAnalysersRef.current.get(peerId);
        if (prev?.source) {
          try { prev.source.disconnect(); } catch {}
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const rxPlayGain = ctx.createGain();
        rxPlayGain.gain.value = 0.0;
        source.connect(analyser);
        source.connect(rxPlayGain);
        rxPlayGain.connect(ctx.destination);
        if (mixDestRef.current && mixDestRef.current.context === ctx) {
          source.connect(mixDestRef.current);
        }
        rxAnalysersRef.current.set(peerId, {
          source,
          analyser,
          rxPlayGain,
          data: new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>,
          stream
        });

        if (!rxMeterRunningRef.current) {
          rxMeterRunningRef.current = true;
          const tick = () => {
            if (rxAnalysersRef.current.size === 0) {
              setRxLevel(0);
              rxMeterRunningRef.current = false;
              return;
            }
            let maxPct = 0;
            rxAnalysersRef.current.forEach((entry, id) => {
              if (!entry.stream.active) {
                try { entry.source.disconnect(); } catch {}
                rxAnalysersRef.current.delete(id);
                return;
              }
              entry.analyser.getByteFrequencyData(entry.data);
              let sum = 0;
              for (let i = 0; i < entry.data.length; i++) sum += entry.data[i];
              const pct = Math.min(100, Math.round((sum / entry.data.length / 85) * 100));
              if (pct > maxPct) maxPct = pct;

              const peer = peersRef.current.get(id);
              if (peer && !peer.mutedByHost) {
                const nowTs = Date.now();
                const curDsp = dspRef.current;
                const effGate = Math.max(curDsp.gate, curDsp.voiceNc ? 9 : 0);
                if (pct >= Math.max(8, effGate)) {
                  peer.lastRxSpeechAt = nowTs;
                  peer.rxCarrierActive = true;
                } else if (peer.rxCarrierActive && nowTs - peer.lastRxSpeechAt > 380) {
                  peer.rxCarrierActive = false;
                  if (curDsp.squelchTail && (curDsp.scope === "RX" || curDsp.scope === "BOTH")) {
                    playSquelchTail(audioCtxRef.current, curDsp.preset, true);
                  }
                }
                if (peer.rxDspNodes && audioCtxRef.current) {
                  const rxGateOpen =
                    effGate <= 0 || pct >= effGate || nowTs - peer.lastRxSpeechAt < 340;
                  peer.rxDspNodes.gateGain.gain.setTargetAtTime(
                    rxGateOpen ? 1.0 : 0.02,
                    audioCtxRef.current.currentTime,
                    rxGateOpen ? 0.015 : 0.06
                  );
                  const rxNoiseTarget = rxGateOpen ? (curDsp.noise / 100) * 0.28 : 0.0;
                  peer.rxDspNodes.noiseGain.gain.setTargetAtTime(
                    rxNoiseTarget,
                    audioCtxRef.current.currentTime,
                    0.03
                  );
                }
              }
            });
            setRxLevel(maxPct);
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      } catch {}
    },
    [ensureAudioContextUnlocked]
  );

  const startLocalAudioMeter = useCallback(
    (stream: MediaStream) => {
      try {
        const ctx = ensureAudioContextUnlocked();
        if (!ctx) return;
        if (localMeterSourceRef.current) {
          try { localMeterSourceRef.current.disconnect(); } catch {}
          localMeterSourceRef.current = null;
        }
        const source = ctx.createMediaStreamSource(stream);
        localMeterSourceRef.current = source;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!stream.active || rawMicStreamRef.current !== stream) {
            setTxLevel(0);
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const rawPct = Math.min(100, Math.round((sum / data.length / 85) * 100));
          const txLive = isLocallyTransmitting() || (roleRef.current === "NONE" && selfMonitorRef.current);
          setTxLevel(txLive ? rawPct : 0);

          const curDsp = dspRef.current;
          const effGate = Math.max(curDsp.gate, curDsp.voiceNc ? 9 : 0);
          if (rawPct > Math.max(18, effGate)) lastLocalSpeechAtRef.current = Date.now();
          if (dspNodesRef.current && audioCtxRef.current) {
            const gateOpen =
              effGate <= 0 || rawPct >= effGate || Date.now() - lastLocalSpeechAtRef.current < 280;
            dspNodesRef.current.gateGain.gain.setTargetAtTime(
              gateOpen ? 1.0 : 0.03,
              audioCtxRef.current.currentTime,
              gateOpen ? 0.015 : 0.06
            );
            const noiseTarget =
              txLive && (gateOpen || txModeRef.current === "PTT") ? (curDsp.noise / 100) * 0.28 : 0.0;
            dspNodesRef.current.noiseGain.gain.setTargetAtTime(
              noiseTarget,
              audioCtxRef.current.currentTime,
              0.03
            );
          }
          applyRemoteEchoDucking(Date.now() - lastLocalSpeechAtRef.current < 350);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      } catch {}
    },
    [applyRemoteEchoDucking, ensureAudioContextUnlocked, isLocallyTransmitting]
  );

  const captureLocalMicrophone = useCallback(
    async (overrideMicId?: string) => {
      ensureAudioContextUnlocked();
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("HTTPS OR NATIVE MIC REQUIRED");
      if (rawMicStreamRef.current) {
        rawMicStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const micId = overrideMicId ?? selectedMicId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: micId ? { exact: micId } : undefined,
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
          channelCount: { ideal: 1 }
        },
        video: false
      });
      rawMicStreamRef.current = stream;
      buildOutgoingStream();
      await refreshAudioDevices(false);
      const trackLabel = stream.getAudioTracks()[0]?.label || "BT-MIC";
      setActiveMicLabel(trackLabel.toUpperCase().slice(0, 10));
      applyMicrophoneGate();
      syncOutgoingTrackToPeers();
      startLocalAudioMeter(stream);
    },
    [
      applyMicrophoneGate,
      buildOutgoingStream,
      ensureAudioContextUnlocked,
      refreshAudioDevices,
      selectedMicId,
      startLocalAudioMeter,
      syncOutgoingTrackToPeers
    ]
  );

  const handleIncomingSignalRef = useRef<(msg: SignalEnvelope) => Promise<void>>(async () => {});
  const hostControlRef = useRef<{
    promoteSelfToHost: (reasonText: string) => Promise<void>;
    transferHostTo: (targetPeerId: string, leaveAfter: boolean) => void;
  }>({
    promoteSelfToHost: async () => {},
    transferHostTo: () => {}
  });

  const handlePeerDataPacket = useCallback(
    (msg: SignalEnvelope, fallbackPeerId: string) => {
      if (!msg || msg.type !== "CHAT_MSG") return;
      if (msg.msgId) {
        if (seenMsgIdsRef.current.has(msg.msgId)) return;
        seenMsgIdsRef.current.add(msg.msgId);
      }
      const isPrivate = Boolean(msg.to && msg.to !== "ALL");
      if (isPrivate && msg.to !== peerIdRef.current) return;
      const senderName =
        msg.callsign || peersRef.current.get(msg.from || fallbackPeerId)?.callsign || "RIDER";
      const text = String(msg.text || "");
      const isQuickCard = Boolean(msg.isCard);

      setChatMessages((prev) => [
        ...prev,
        {
          id: msg.msgId || `${Date.now()}-${Math.random()}`,
          senderName,
          text,
          isPrivate,
          isMe: false,
          isQuickCard
        }
      ]);

      playRadioBeep(audioCtxRef.current, isPrivate ? 1480 : 1220, 0.05);

      const isUrgentCard =
        isQuickCard && ["HAZARD AHEAD", "PULL OVER", "FUEL LOW"].includes(text.toUpperCase());

      if (activeTabRef.current !== "CHAT") {
        setUnreadChats((c) => c + 1);
        showBanner(`${isPrivate ? "DM " : ""}${senderName}: ${text}`, isUrgentCard);
      }

      dispatchAppNotification(lanBridgeRef.current, {
        kind: isUrgentCard ? "ALERT" : "CHAT",
        title: isUrgentCard
          ? `TACTICAL ALERT • ${senderName}`
          : `${isPrivate ? "DM" : "SQUAD"} • ${senderName}`,
        body: isQuickCard ? `[${text}]` : text,
        callsign: senderName,
        rideCode: rideCodeRef.current,
        onlyWhenBackground: !isUrgentCard
      }).catch(() => {});
    },
    [showBanner]
  );

  const attachDataChannel = useCallback(
    (session: PeerSession, dc: RTCDataChannel) => {
      session.dc = dc;
      dc.onopen = () => {
        if (roleRef.current === "HOST") {
          sendSignal({
            type: "ROSTER_SYNC",
            to: session.peerId,
            rideCode: rideCodeRef.current || "OFFLINE",
            roster: buildRosterSnapshot()
          });
        }
      };
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as SignalEnvelope;
          if (msg && msg.type && msg.type !== "CHAT_MSG") {
            handleIncomingSignalRef.current(msg);
          } else {
            handlePeerDataPacket(msg, session.peerId);
          }
        } catch {}
      };
    },
    [buildRosterSnapshot, handlePeerDataPacket, sendSignal]
  );

  const removePeerSession = useCallback(
    (remotePeerId: string) => {
      const session = peersRef.current.get(remotePeerId);
      if (!session) return;
      if (session.iceRestartTimer) clearTimeout(session.iceRestartTimer);
      const rxEntry = rxAnalysersRef.current.get(remotePeerId);
      if (rxEntry?.source) {
        try { rxEntry.source.disconnect(); } catch {}
      }
      rxAnalysersRef.current.delete(remotePeerId);
      if (session.rxDspNodes) {
        destroyDspGraph(session.rxDspNodes);
        session.rxDspNodes = null;
      }
      try { session.dc?.close(); } catch {}
      try { session.pc.close(); } catch {}
      session.rawRxAudioEl.srcObject = null;
      session.rawRxAudioEl.remove();
      session.audioEl.srcObject = null;
      session.audioEl.remove();
      peersRef.current.delete(remotePeerId);
      if (voiceTargetRef.current === remotePeerId) {
        setVoiceTargetState("ALL");
      }
      refreshOverallConnectionStatus();
      renderRoster();
    },
    [refreshOverallConnectionStatus, renderRoster]
  );

  const initiateOfferToPeer = useCallback(
    async (targetPeerId: string, iceRestart = false) => {
      const session = peersRef.current.get(targetPeerId);
      if (!session || session.pc.signalingState === "closed") return;
      try {
        if (!session.dc && !iceRestart) {
          attachDataChannel(session, session.pc.createDataChannel("mototalkie-chat"));
        }
        const offer = await session.pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: false,
          iceRestart
        });
        await session.pc.setLocalDescription(offer);
        sendSignal({
          type: "OFFER",
          to: targetPeerId,
          rideCode: rideCodeRef.current,
          sdp: session.pc.localDescription?.sdp
        });
      } catch (err) {
        console.warn("createOffer/setLocalDescription failed", err);
      }
    },
    [attachDataChannel, sendSignal]
  );

  const getOrCreatePeerSession = useCallback(
    (
      remotePeerId: string,
      remoteCallsign?: string,
      remoteRole?: string,
      options: { offlineOnly?: boolean; isManualOffline?: boolean } = {}
    ): PeerSession => {
      if (peersRef.current.has(remotePeerId)) {
        const existing = peersRef.current.get(remotePeerId)!;
        if (remoteCallsign) existing.callsign = remoteCallsign;
        if (remoteRole) existing.role = remoteRole;
        existing.lastSeen = Date.now();
        return existing;
      }

      const rtcConfig =
        options.offlineOnly || !navigator.onLine || preferLanOnlyIceRef.current
          ? RTC_CONFIG_OFFLINE_ONLY
          : RTC_CONFIG_LOCAL_AND_STUN;
      const pc = new RTCPeerConnection(rtcConfig);

      if (localStreamRef.current) {
        const track = localStreamRef.current.getAudioTracks()[0];
        if (track) {
          const sender = pc.addTrack(track, localStreamRef.current);
          if (voiceTargetRef.current !== "ALL" && voiceTargetRef.current !== remotePeerId) {
            sender.replaceTrack(null).catch(() => {});
          }
        } else {
          pc.addTransceiver("audio", { direction: "sendrecv" });
        }
      } else {
        pc.addTransceiver("audio", { direction: "sendrecv" });
      }

      const rawRxAudioEl = document.createElement("audio");
      rawRxAudioEl.autoplay = true;
      rawRxAudioEl.setAttribute("playsinline", "true");
      rawRxAudioEl.muted = true;
      rawRxAudioEl.volume = 0;

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.setAttribute("playsinline", "true");
      audioEl.volume = 1.0;

      if (remoteAudioBinRef.current) {
        remoteAudioBinRef.current.appendChild(rawRxAudioEl);
        remoteAudioBinRef.current.appendChild(audioEl);
      }

      const session: PeerSession = {
        peerId: remotePeerId,
        callsign: remoteCallsign || remotePeerId,
        role: remoteRole || "UNIT",
        pc,
        dc: null,
        pendingIce: [],
        remoteDescSet: false,
        mutedByHost: false,
        selfMuted: false,
        connected: false,
        joinedAt: Date.now(),
        connectedAt: null,
        wsVoiceFallback: false,
        isManualOffline: Boolean(options.isManualOffline),
        rawRxAudioEl,
        rawRxStream: null,
        rxDspNodes: null,
        lastRxSpeechAt: 0,
        rxCarrierActive: false,
        audioEl,
        iceRestartTimer: null,
        lastSeen: Date.now()
      };

      pc.ondatachannel = (ev) => {
        if (ev.channel?.label === "mototalkie-chat") attachDataChannel(session, ev.channel);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && !session.isManualOffline) {
          sendSignal({
            type: "ICE_CANDIDATE",
            to: remotePeerId,
            rideCode: rideCodeRef.current,
            candidate: event.candidate.toJSON()
          });
        }
      };

      pc.ontrack = async (event) => {
        if (event.track && event.track.kind !== "audio") return;
        if (event.track) event.track.enabled = !session.mutedByHost;
        const remoteStream =
          event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);
        session.rawRxStream = remoteStream;
        if (session.rawRxAudioEl.srcObject !== remoteStream) {
          session.rawRxAudioEl.srcObject = remoteStream;
        }
        session.rawRxAudioEl.play().catch(() => {});
        applyRxDspPipeline(session);
        audioEl.muted = Boolean(session.mutedByHost);
        if (session.mutedByHost) audioEl.volume = 0;
        await applyOutputRoutingToElement(audioEl);
        try {
          await audioEl.play();
        } catch {
          // AudioContext rxPlayGain fallback automatically outputs remote stream cleanly without user tap!
        }
        registerRxAnalyser(remotePeerId, remoteStream);
        applyRemoteEchoDucking(false);
      };

      pc.oniceconnectionstatechange = () => {
        const s = pc.iceConnectionState;
        const prevConnected = session.connected;
        session.connected = s === "connected" || s === "completed";
        session.lastSeen = Date.now();
        if (session.connected && !prevConnected) {
          if (!session.connectedAt) session.connectedAt = Date.now();
          session.wsVoiceFallback = false;
          playRadioBeep(audioCtxRef.current, 1450, 0.06);
          appendSessionEvent("PEER_CONNECTED", `${session.callsign} (ICE)`);
          if (activeSessionLogRef.current && !activeSessionLogRef.current.peersJoined.includes(session.callsign)) {
            activeSessionLogRef.current.peersJoined.push(session.callsign);
          }
        }
        refreshOverallConnectionStatus();
        renderRoster();

        if (session.iceRestartTimer) {
          clearTimeout(session.iceRestartTimer);
          session.iceRestartTimer = null;
        }
        const shouldInitiateRestart =
          !session.isManualOffline &&
          (roleRef.current === "HOST" ||
            (roleRef.current === "CLIENT" && session.role !== "HOST" && peerIdRef.current < remotePeerId));
        if ((s === "disconnected" || s === "failed") && shouldInitiateRestart) {
          session.iceRestartTimer = setTimeout(() => {
            const current = peersRef.current.get(remotePeerId);
            if (!current) return;
            const curState = current.pc.iceConnectionState;
            if (curState === "disconnected" || curState === "failed") {
              initiateOfferToPeer(remotePeerId, true);
            }
          }, s === "failed" ? 800 : 2500);
        }
      };

      peersRef.current.set(remotePeerId, session);
      renderRoster();
      return session;
    },
    [
      applyOutputRoutingToElement,
      applyRxDspPipeline,
      attachDataChannel,
      initiateOfferToPeer,
      refreshOverallConnectionStatus,
      registerRxAnalyser,
      renderRoster,
      sendSignal,
      showBanner
    ]
  );

  const drainPendingIce = useCallback(async (session: PeerSession) => {
    if (!session.remoteDescSet || session.pendingIce.length === 0) return;
    while (session.pendingIce.length > 0) {
      const cand = session.pendingIce.shift();
      if (!cand) continue;
      try {
        await session.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  }, []);

  const destroyPeerBroker = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (clientReconnectTimerRef.current) {
      clearTimeout(clientReconnectTimerRef.current);
      clientReconnectTimerRef.current = null;
    }
    if (keepaliveTimerRef.current) {
      clearInterval(keepaliveTimerRef.current);
      keepaliveTimerRef.current = null;
    }
    dataConnsRef.current.forEach((c) => {
      try { c.close(); } catch {}
    });
    dataConnsRef.current.clear();
    if (peerBrokerRef.current) {
      try { peerBrokerRef.current.destroy(); } catch {}
      peerBrokerRef.current = null;
    }
  }, []);

  const disconnectRide = useCallback(
    (notifyPeers = true) => {
      playRadioBeep(audioCtxRef.current, 650, 0.08);
      const wasHost = roleRef.current === "HOST";

      if (notifyPeers && rideCodeRef.current) {
        if (wasHost) {
          peersRef.current.forEach((p) => {
            if (!p.isManualOffline) {
              sendSignal({
                type: "HANGUP",
                to: p.peerId,
                rideCode: rideCodeRef.current,
                reason: "HOST_CLOSED"
              });
            }
          });
        } else {
          const targets = new Set<string>();
          if (hostLogicalIdRef.current) targets.add(hostLogicalIdRef.current);
          targets.add(hostBrokerIdForCode(rideCodeRef.current));
          peersRef.current.forEach((p) => {
            if (!p.isManualOffline) targets.add(p.peerId);
          });
          targets.forEach((toId) =>
            sendSignal({
              type: "HANGUP",
              to: toId,
              rideCode: rideCodeRef.current,
              reason: "CLIENT_LEFT"
            })
          );
        }
      }

      if (beaconTimerRef.current) {
        clearInterval(beaconTimerRef.current);
        beaconTimerRef.current = null;
      }
      if (statsTimerRef.current) {
        clearInterval(statsTimerRef.current);
        statsTimerRef.current = null;
      }
      stopRingToneLoop();
      setIncomingCall(null);
      releaseWakeLock();

      if (directHostWsRef.current) {
        try { directHostWsRef.current.close(); } catch {}
        directHostWsRef.current = null;
      }
      wsPoolRef.current.forEach((ws) => {
        try { ws.close(); } catch {}
      });
      wsPoolRef.current.clear();
      stopSessionRecording();
      stopWsVoiceCapture();
      wsPlayHeadRef.current.clear();
      setWsVoiceActive(false);
      preferLanOnlyIceRef.current = false;
      finalizeSessionLog(notifyPeers ? (wasHost ? "HOST_CLOSED" : "LEFT") : "DISCONNECTED");

      peersRef.current.forEach((p) => {
        if (p.iceRestartTimer) clearTimeout(p.iceRestartTimer);
        if (p.rxDspNodes) destroyDspGraph(p.rxDspNodes);
        try { p.dc?.close(); } catch {}
        try { p.pc.close(); } catch {}
        p.rawRxAudioEl.srcObject = null;
        p.rawRxAudioEl.remove();
        p.audioEl.srcObject = null;
        p.audioEl.remove();
      });
      peersRef.current.clear();
      rxAnalysersRef.current.forEach((e) => {
        try { e.source.disconnect(); } catch {}
      });
      rxAnalysersRef.current.clear();
      rosterSnapshotRef.current = [];
      destroyPeerBroker();

      cleanupDspNodes();
      selfMonitorRef.current = false;
      setSelfMonitor(false);
      if (localMeterSourceRef.current) {
        try { localMeterSourceRef.current.disconnect(); } catch {}
        localMeterSourceRef.current = null;
      }
      if (rawMicStreamRef.current) {
        rawMicStreamRef.current.getTracks().forEach((t) => t.stop());
        rawMicStreamRef.current = null;
      }
      localStreamRef.current = null;

      if (!backgroundLanGuard) {
        lanBridgeRef.current?.stop().catch(() => {});
        setLanInfo((prev) => ({ ...prev, active: false }));
      } else {
        lanBridgeRef.current
          ?.start({
            mode: "STANDBY",
            callsign: getCleanCallsign(),
            peerId: peerIdRef.current,
            rideCode: ""
          })
          .then((res) => setLanInfo({ active: true, lanIp: res.lanIp, wsPort: res.wsPort }))
          .catch(() => {});
      }

      roleRef.current = "NONE";
      rideCodeRef.current = "";
      hostLogicalIdRef.current = null;
      pendingLanJoinRef.current = null;
      setRole("NONE");
      setRideCode("");
      setIsMuted(false);
      setForceMutedByHost(false);
      setIsPttPressed(false);
      setTxModeState("CONTINUOUS");
      setVoiceTargetState("ALL");
      setUnreadChats(0);
      setChatMessages([]);
      setChatTarget("ALL");
      setQrOpen(false);
      setHostLocalAnswerToken("");
      setClientLocalOfferToken("");
      setRosterCards([]);
      setStatNodes(0);
      setStatRtt("--ms");
      setTxLevel(0);
      setRxLevel(0);
      setStatusKind("ready");
      setStatusText("READY");
      setScreen("HOME");
      setAppTab("RADIO");
    },
    [
      backgroundLanGuard,
      cleanupDspNodes,
      destroyPeerBroker,
      getCleanCallsign,
      releaseWakeLock,
      sendSignal,
      setAppTab,
      stopRingToneLoop
    ]
  );

  const wsPoolRef = useRef<Map<string, WebSocket>>(new Map());

  const openDirectWsUrl = useCallback(
    (url: string, _slot: "primary" | "alt") => {
      const existing = wsPoolRef.current.get(url);
      if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) {
        return;
      }
      if (wsPoolRef.current.size >= 8) {
        const firstKey = wsPoolRef.current.keys().next().value;
        if (firstKey) {
          try { wsPoolRef.current.get(firstKey)?.close(); } catch {}
          wsPoolRef.current.delete(firstKey);
        }
      }
      try {
        const ws = new WebSocket(url);
        wsPoolRef.current.set(url, ws);
        directHostWsRef.current = ws;
        ws.onopen = () => {
          if (wsPoolRef.current.get(url) !== ws) return;
          if (roleRef.current === "HOST" && rideCodeRef.current) {
            try {
              ws.send(
                JSON.stringify({
                  type: "HOST_BEACON",
                  from: peerIdRef.current,
                  callsign: getCleanCallsign(),
                  rideCode: rideCodeRef.current,
                  lanIp: lanInfo.lanIp || undefined,
                  wsPort: lanInfo.wsPort || 8080,
                  msgId: `${peerIdRef.current}-${++msgSeqRef.current}`,
                  ts: Date.now()
                })
              );
            } catch {}
          } else if (roleRef.current === "CLIENT" && pendingLanJoinRef.current && peersRef.current.size === 0) {
            try {
              ws.send(
                JSON.stringify({
                  ...pendingLanJoinRef.current,
                  from: peerIdRef.current,
                  callsign: getCleanCallsign(),
                  msgId: `${peerIdRef.current}-${++msgSeqRef.current}`,
                  ts: Date.now()
                })
              );
            } catch {}
          }
        };
        ws.onmessage = (ev) => {
          try {
            handleIncomingSignalRef.current(JSON.parse(String(ev.data)) as SignalEnvelope);
          } catch {}
        };
        ws.onclose = () => {
          if (wsPoolRef.current.get(url) === ws) wsPoolRef.current.delete(url);
          if (directHostWsRef.current === ws) directHostWsRef.current = null;
        };
        ws.onerror = () => {
          try { ws.close(); } catch {}
        };
      } catch {}
    },
    [getCleanCallsign, lanInfo.lanIp, lanInfo.wsPort]
  );

  const connectDirectHostWs = useCallback(
    (lanIp: string, wsPort?: number) => {
      const cleaned = (lanIp || "").trim().replace(/^https?:\/\//i, "").replace(/^wss?:\/\//i, "").split("/")[0];
      if (!cleaned) return;
      const hasPort = /:\d+$/.test(cleaned);
      if (hasPort || wsPort) {
        const targetHost = hasPort ? cleaned : `${cleaned}:${wsPort || 8080}`;
        openDirectWsUrl(`ws://${targetHost}`, "primary");
      } else {
        // Bare IP entered: probe both 8080 (Android APK / PWA server.js) and 45822 (Windows EXE)
        openDirectWsUrl(`ws://${cleaned}:8080`, "primary");
        openDirectWsUrl(`ws://${cleaned}:45822`, "alt");
      }
    },
    [openDirectWsUrl]
  );

  const connectLocalLanWebSocket = useCallback(() => {
    if (typeof window === "undefined") return;
    let wsUrl = "";
    if (detectPlatform() === "windows") {
      // Connect to local server.js PWA relay on 127.0.0.1:8080 if running
      wsUrl = "ws://127.0.0.1:8080";
    } else {
      if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return;
      if (!isPrivateLanHost(window.location.hostname)) return;
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      wsUrl = `${wsProto}//${window.location.host}`;
    }
    if (
      lanWsRef.current &&
      (lanWsRef.current.readyState === WebSocket.OPEN ||
        lanWsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    try {
      const ws = new WebSocket(wsUrl);
      lanWsRef.current = ws;
      ws.onopen = () => {
        if (lanWsRef.current !== ws) return;
        if (roleRef.current === "HOST" && rideCodeRef.current) {
          sendSignal({ type: "HOST_BEACON", rideCode: rideCodeRef.current });
        } else if (roleRef.current === "CLIENT" && pendingLanJoinRef.current && peersRef.current.size === 0) {
          sendSignal(pendingLanJoinRef.current);
        }
      };
      ws.onmessage = (ev) => {
        try {
          handleIncomingSignalRef.current(JSON.parse(String(ev.data)) as SignalEnvelope);
        } catch {}
      };
      ws.onclose = () => {
        if (lanWsRef.current === ws) lanWsRef.current = null;
      };
      ws.onerror = () => {
        try { ws.close(); } catch {}
      };
    } catch {}
  }, [sendSignal]);

  const pruneAndUpdateDiscoveredRides = useCallback(() => {
    const now = Date.now();
    for (const [id, ride] of discoveredRidesRef.current.entries()) {
      if (now - ride.lastSeen > 5500) discoveredRidesRef.current.delete(id);
    }
    setDiscoveredRides(Array.from(discoveredRidesRef.current.values()));
  }, []);

  handleIncomingSignalRef.current = async (msg: SignalEnvelope) => {
    if (!msg || !msg.type || msg.from === peerIdRef.current) return;

    if (msg.type === "WS_VOICE" && msg.rideCode === rideCodeRef.current && typeof msg.pcm === "string") {
      if (msg.to && msg.to !== "ALL" && msg.to !== peerIdRef.current) return;
      if (msg.msgId) {
        if (seenVoiceIdsRef.current.has(msg.msgId)) return;
        seenVoiceIdsRef.current.add(msg.msgId);
        if (seenVoiceIdsRef.current.size > 240) {
          const oldest = seenVoiceIdsRef.current.values().next().value;
          if (oldest) seenVoiceIdsRef.current.delete(oldest);
        }
      }
      const peer = msg.from ? peersRef.current.get(msg.from) : undefined;
      if (peer?.mutedByHost) return;
      // Never overlay WebSocket PCM audio if direct WebRTC ICE audio is already live for this peer
      if (peer && peer.connected) return;
      if (peer) {
        peer.lastSeen = Date.now();
        if (!peer.wsVoiceFallback) {
          peer.wsVoiceFallback = true;
          if (!peer.connectedAt) peer.connectedAt = Date.now();
          appendSessionEvent("WS_VOICE_ACTIVE", `${peer.callsign} via TCP WebSocket`);
          refreshOverallConnectionStatus();
          renderRoster();
        }
      }
      playWsVoiceFrame(String(msg.from || "UNIT"), String(msg.pcm), Number(msg.sr || WS_VOICE_SAMPLE_RATE));
      return;
    }

    if (msg.type === "PROBE_HOST_FOUND" && msg.lanIp && msg.wsPort) {
      connectDirectHostWs(String(msg.lanIp), Number(msg.wsPort));
      return;
    }

    if (msg.msgId) {
      if (seenMsgIdsRef.current.has(msg.msgId)) return;
      seenMsgIdsRef.current.add(msg.msgId);
      if (seenMsgIdsRef.current.size > 600) {
        const first = seenMsgIdsRef.current.values().next().value;
        if (first) seenMsgIdsRef.current.delete(first);
      }
    }
    if (msg.type === "SIG_PING") {
      if (msg.from) {
        const p = peersRef.current.get(msg.from);
        if (p) p.lastSeen = Date.now();
        if (roleRef.current === "CLIENT" && msg.from === hostLogicalIdRef.current) {
          hostLastHeartbeatRef.current = Date.now();
        }
      }
      return;
    }

    // Incoming offline call ring can wake up a rider on the same Wi-Fi/hotspot even on Standby!
    if (msg.type === "CALL_RING") {
      if (msg.to && msg.to !== "ALL" && msg.to !== peerIdRef.current) return;
      const caller = String(msg.callsign || "RIDER");
      const code = String(msg.rideCode || "");
      setIncomingCall({
        fromPeerId: String(msg.from || ""),
        fromCallsign: caller,
        rideCode: code,
        ts: Date.now()
      });
      startRingToneLoop();
      addNotification(`INCOMING CALL FROM ${caller}${code ? ` (CH ${code})` : ""}`, false);
      dispatchAppNotification(lanBridgeRef.current, {
        kind: "CALL",
        title: `INCOMING RADIO CALL • ${caller}`,
        body: code ? `Tap to join CH ${code} on local Wi-Fi/Hotspot` : "Tap to answer Moto Talkie call",
        callsign: caller,
        rideCode: code,
        onlyWhenBackground: false
      }).catch(() => {});
      return;
    }

    if (msg.type === "CALL_DECLINE" && (!msg.to || msg.to === peerIdRef.current)) {
      showBanner(`${msg.callsign || "RIDER"} DECLINED CALL`, true);
      return;
    }

    if (msg.type === "CALL_ACCEPT" && (!msg.to || msg.to === peerIdRef.current)) {
      showBanner(`${msg.callsign || "RIDER"} ACCEPTED CALL`, false);
      return;
    }

    if (msg.type === "HOST_BEACON" && (roleRef.current === "CLIENT" || roleRef.current === "NONE")) {
      if (msg.from && msg.rideCode) {
        if (roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current && (!hostLogicalIdRef.current || msg.from === hostLogicalIdRef.current)) {
          hostLastHeartbeatRef.current = Date.now();
        }
        discoveredRidesRef.current.set(msg.from, {
          hostId: msg.from,
          callsign: msg.callsign || "HOST",
          rideCode: msg.rideCode,
          lastSeen: Date.now(),
          source: msg.lanIp ? "LAN_UDP" : "LAN_WS",
          lanIp: msg.lanIp ? String(msg.lanIp) : undefined,
          wsPort: msg.wsPort ? Number(msg.wsPort) : undefined
        });
        if (msg.lanIp && msg.wsPort && roleRef.current === "CLIENT" && rideCodeRef.current === msg.rideCode) {
          connectDirectHostWs(String(msg.lanIp), Number(msg.wsPort));
        }
        pruneAndUpdateDiscoveredRides();
      }
      return;
    }

    const isTargetedToHost =
      msg.to === peerIdRef.current ||
      (roleRef.current === "HOST" && msg.to === hostBrokerIdForCode(rideCodeRef.current));

    if (roleRef.current === "HOST" && msg.to && !isTargetedToHost) {
      const targetConn = dataConnsRef.current.get(msg.to);
      if (targetConn?.open) {
        try { targetConn.send(msg); } catch {}
      }
      const targetPeer = peersRef.current.get(msg.to);
      if (targetPeer?.dc?.readyState === "open") {
        try { targetPeer.dc.send(JSON.stringify(msg)); } catch {}
      }
      return;
    }
    if (msg.to && !isTargetedToHost && msg.to !== "ALL") return;

    if (msg.type === "CHAT_MSG" && msg.rideCode === rideCodeRef.current) {
      handlePeerDataPacket(msg, msg.from || "");
      return;
    }

    if (msg.type === "JOIN_REQUEST" && roleRef.current === "HOST" && msg.rideCode === rideCodeRef.current && msg.from) {
      // Remove any stale disconnected session sharing this peerId or callsign so rejoin never leaves ghosts
      const incomingCallsign = String(msg.callsign || "").trim().toUpperCase();
      if (incomingCallsign) {
        for (const [oldId, oldPeer] of peersRef.current.entries()) {
          if (oldId !== msg.from && oldPeer.callsign === incomingCallsign && !oldPeer.connected) {
            removePeerSession(oldId);
          }
        }
      }
      const existing = peersRef.current.get(msg.from);
      if (existing) {
        const ice = existing.pc.iceConnectionState;
        const ageMs = Date.now() - existing.lastSeen;
        if (existing.connected || ice === "connected" || ice === "completed") {
          existing.lastSeen = Date.now();
          broadcastRosterSync();
          return;
        }
        // Ignore duplicate JOIN_REQUEST arriving across a second transport (UDP + PeerJS) while ICE is still handshaking
        if (ageMs < 5000 && ice !== "failed" && ice !== "closed") {
          if (existing.pc.localDescription?.sdp) {
            sendSignal({
              type: "OFFER",
              to: msg.from,
              rideCode: rideCodeRef.current,
              sdp: existing.pc.localDescription.sdp
            });
          }
          return;
        }
        removePeerSession(msg.from);
      }
      const session = getOrCreatePeerSession(msg.from, msg.callsign, "UNIT");
      refreshOverallConnectionStatus();
      await initiateOfferToPeer(msg.from, false);
      broadcastRosterSync();
      showBanner(`${session.callsign} JOINED`, false);
      dispatchAppNotification(lanBridgeRef.current, {
        kind: "ALERT",
        title: `RIDER JOINED • ${session.callsign}`,
        body: `Joined CH ${rideCodeRef.current}`,
        onlyWhenBackground: true
      }).catch(() => {});
      return;
    }

    if (msg.type === "OFFER" && roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current && msg.from && msg.sdp) {
      setScreen("INTERCOM");
      if (!hostLogicalIdRef.current && msg.from) hostLogicalIdRef.current = msg.from;
      const peerRole = msg.from === hostLogicalIdRef.current ? "HOST" : "UNIT";
      const session = getOrCreatePeerSession(msg.from, msg.callsign, peerRole);
      try {
        await session.pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
        session.remoteDescSet = true;
        await drainPendingIce(session);
        const answer = await session.pc.createAnswer();
        await session.pc.setLocalDescription(answer);
        sendSignal({
          type: "ANSWER",
          to: msg.from,
          rideCode: rideCodeRef.current,
          sdp: session.pc.localDescription?.sdp
        });
        refreshOverallConnectionStatus();
      } catch (err) {
        console.warn("handleOffer/setLocalDescription failed", err);
      }
      return;
    }

    if (msg.type === "ANSWER" && msg.rideCode === rideCodeRef.current && msg.from && msg.sdp) {
      const session = peersRef.current.get(msg.from);
      if (!session) return;
      try {
        await session.pc.setRemoteDescription({ type: "answer", sdp: msg.sdp });
        session.remoteDescSet = true;
        await drainPendingIce(session);
      } catch {}
      return;
    }

    if (msg.type === "ICE_CANDIDATE" && msg.candidate && msg.from) {
      const session = peersRef.current.get(msg.from);
      if (!session) return;
      if (session.remoteDescSet) {
        try {
          await session.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {}
      } else {
        session.pendingIce.push(msg.candidate);
      }
      return;
    }

    if (msg.type === "MUTE_STATE" && roleRef.current === "HOST" && msg.rideCode === rideCodeRef.current && msg.from) {
      const peer = peersRef.current.get(msg.from);
      if (peer) {
        peer.selfMuted = Boolean(msg.muted);
        renderRoster();
        broadcastRosterSync();
      }
      return;
    }

    if (msg.type === "MOD_MUTE" && roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current) {
      const nextMuted = Boolean(msg.muted);
      forceMutedByHostRef.current = nextMuted;
      setForceMutedByHost(nextMuted);
      playRadioBeep(audioCtxRef.current, nextMuted ? 650 : 1300, 0.08);
      showBanner(nextMuted ? "HOST MUTED YOUR MIC" : "HOST UNMUTED YOUR MIC", nextMuted);
      applyMicrophoneGate();
      return;
    }

    if (msg.type === "MOD_WARN" && roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current) {
      playWarningSiren();
      showBanner("WARNING FROM HOST", true);
      dispatchAppNotification(lanBridgeRef.current, {
        kind: "WARN",
        title: "WARNING FROM HOST",
        body: `Host ${msg.callsign || ""} triggered an urgent ride alert on CH ${rideCodeRef.current}`,
        callsign: msg.callsign,
        rideCode: rideCodeRef.current,
        onlyWhenBackground: false
      }).catch(() => {});
      return;
    }

    if (msg.type === "MOD_KICK" && roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current) {
      disconnectRide(false);
      showBanner("REMOVED BY HOST", true);
      return;
    }

    if (msg.type === "HOST_REQUEST" && roleRef.current === "HOST" && msg.rideCode === rideCodeRef.current && msg.from) {
      const requester = peersRef.current.get(msg.from);
      const reqName = String(msg.callsign || requester?.callsign || "RIDER");
      const targetId = String(msg.from);
      appendSessionEvent("HOST_REQUEST", reqName);
      setConfirmModal({
        title: "HOST TRANSFER REQUEST",
        message: `@${reqName} wants to take over Host control for CH ${rideCodeRef.current}. Transfer Host role?`,
        confirmLabel: "TRANSFER HOST",
        onConfirm: () => {
          setConfirmModal(null);
          hostControlRef.current.transferHostTo(targetId, false);
        }
      });
      return;
    }

    if (msg.type === "HOST_TRANSFER" && msg.rideCode === rideCodeRef.current && typeof msg.newHostId === "string") {
      const newHostId = String(msg.newHostId);
      const newHostName = String(msg.newHostCallsign || "HOST");
      const prevHostId = typeof msg.previousHostId === "string" ? msg.previousHostId : null;
      hostLastHeartbeatRef.current = Date.now();

      if (prevHostId && msg.leaving) {
        removePeerSession(prevHostId);
      }

      if (newHostId === peerIdRef.current) {
        await hostControlRef.current.promoteSelfToHost(`FROM @${String(msg.callsign || "HOST")}`);
        return;
      }

      roleRef.current = "CLIENT";
      setRole("CLIENT");
      hostLogicalIdRef.current = newHostId;
      peersRef.current.forEach((p, id) => {
        p.role = id === newHostId ? "HOST" : "UNIT";
      });
      if (rosterSnapshotRef.current.length > 0) {
        rosterSnapshotRef.current = rosterSnapshotRef.current
          .filter((r) => !(msg.leaving && prevHostId && r.peerId === prevHostId))
          .map((r) => ({ ...r, role: r.peerId === newHostId ? "HOST" : "UNIT" }));
      }
      if (activeSessionLogRef.current) activeSessionLogRef.current.hostCallsign = newHostName;
      appendSessionEvent("HOST_TRANSFER", `New Host: ${newHostName}`);
      renderRoster();
      showBanner(`NEW HOST: @${newHostName}`, false);
      return;
    }

    if (msg.type === "ROSTER_SYNC" && roleRef.current === "CLIENT" && msg.rideCode === rideCodeRef.current) {
      hostLastHeartbeatRef.current = Date.now();
      const roster = Array.isArray(msg.roster) ? msg.roster : [];
      rosterSnapshotRef.current = roster;
      const selfEntry = roster.find((r) => r.peerId === peerIdRef.current);
      if (selfEntry && typeof selfEntry.mutedByHost === "boolean" && selfEntry.mutedByHost !== forceMutedByHostRef.current) {
        forceMutedByHostRef.current = selfEntry.mutedByHost;
        setForceMutedByHost(selfEntry.mutedByHost);
        applyMicrophoneGate();
      }

      const activeIds = new Set(roster.map((r) => r.peerId));
      for (const [pId, peer] of peersRef.current.entries()) {
        if (peer.role !== "HOST" && !peer.isManualOffline && !activeIds.has(pId)) {
          removePeerSession(pId);
        }
      }
      for (const item of roster) {
        if (item.peerId === peerIdRef.current || item.role === "HOST") continue;
        let p = peersRef.current.get(item.peerId);
        if (!p && peerIdRef.current < item.peerId) {
          p = getOrCreatePeerSession(item.peerId, item.callsign, "UNIT");
          await initiateOfferToPeer(item.peerId, false);
        }
        if (p && typeof item.mutedByHost === "boolean") {
          p.mutedByHost = item.mutedByHost;
          p.audioEl.muted = p.mutedByHost;
          if (p.mutedByHost) p.audioEl.volume = 0;
          p.pc.getReceivers().forEach((r) => {
            if (r.track?.kind === "audio") r.track.enabled = !p!.mutedByHost;
          });
        }
      }
      renderRoster();
      return;
    }

    if (msg.type === "HANGUP" && msg.from) {
      const departed = peersRef.current.get(msg.from);
      const name = departed ? departed.callsign : "UNIT";
      removePeerSession(msg.from);
      if (roleRef.current === "HOST") {
        broadcastRosterSync();
        appendSessionEvent("PEER_LEFT", name);
        showBanner(`${name} LEFT CHANNEL`, false);
      } else if (msg.reason === "HOST_CLOSED") {
        disconnectRide(false);
        showBanner("HOST CLOSED CHANNEL", true);
      } else if (msg.from === hostLogicalIdRef.current) {
        // Keep Client in CH XXXX so when Host/range returns they seamlessly reconnect
        setStatusKind("linking");
        setStatusText("LINKING");
        refreshOverallConnectionStatus();
        renderRoster();
        showBanner("RECONNECTING TO HOST...", false);
      }
    }
  };

  const startSignalingKeepalive = useCallback(() => {
    if (keepaliveTimerRef.current) clearInterval(keepaliveTimerRef.current);
    keepaliveTimerRef.current = setInterval(() => {
      if (roleRef.current === "NONE") return;
      if (peerBrokerRef.current?.disconnected && !peerBrokerRef.current.destroyed) {
        try { peerBrokerRef.current.reconnect(); } catch {}
      }
      if (!lanWsRef.current) connectLocalLanWebSocket();
      const now = Date.now();
      sendSignal({
        type: "SIG_PING",
        rideCode: rideCodeRef.current,
        ts: now
      });

      const hasLanLink = Boolean(
        lanWsRef.current?.readyState === WebSocket.OPEN ||
          wsPoolRef.current.size > 0 ||
          lanBridgeRef.current?.active
      );

      let activatedWsFallback = false;
      peersRef.current.forEach((peer) => {
        const ice = peer.pc.iceConnectionState;
        const dcOpen = Boolean(peer.dc && peer.dc.readyState === "open");
        if (ice !== "connected" && ice !== "completed" && !peer.wsVoiceFallback) {
          if ((hasLanLink || dcOpen) && (now - peer.joinedAt >= 3500 || ice === "failed")) {
            peer.wsVoiceFallback = true;
            if (!peer.connectedAt) peer.connectedAt = now;
            activatedWsFallback = true;
            appendSessionEvent("WS_VOICE_FALLBACK", `${peer.callsign} -> LAN TCP Relay`);
          }
        }
      });
      if (activatedWsFallback) {
        refreshOverallConnectionStatus();
        renderRoster();
      }

      if (roleRef.current === "CLIENT" && peersRef.current.size === 0 && pendingLanJoinRef.current) {
        sendSignal({
          ...pendingLanJoinRef.current,
          msgId: `${peerIdRef.current}-retry-${Date.now()}`
        });
      }

      if (roleRef.current === "HOST") {
        let evicted = false;
        peersRef.current.forEach((peer, pId) => {
          if (peer.isManualOffline) return;
          const ice = peer.pc.iceConnectionState;
          const iceAlive = ice === "connected" || ice === "completed";
          // Evict ghost/closed tabs/devices if not ICE-connected and silent > 8s
          if (!iceAlive && now - peer.lastSeen > 8000) {
            removePeerSession(pId);
            evicted = true;
          }
        });
        if (evicted) broadcastRosterSync();
      }
    }, 2500);
  }, [appendSessionEvent, broadcastRosterSync, connectLocalLanWebSocket, refreshOverallConnectionStatus, removePeerSession, renderRoster, sendSignal]);

  const initHostPeerBroker = useCallback(
    (code: string, attempt = 0) => {
      destroyPeerBroker();
      startSignalingKeepalive();
      connectLocalLanWebSocket();
      if (typeof window.Peer === "undefined" || !navigator.onLine) return;
      try {
        const broker = new window.Peer(hostBrokerIdForCode(code), {
          debug: 0,
          config: RTC_CONFIG_LOCAL_AND_STUN
        });
        peerBrokerRef.current = broker;
        broker.on("connection", (rawConn) => {
          const conn = rawConn as PeerDataConn;
          let mappedPeerId = conn.peer;
          dataConnsRef.current.set(conn.peer, conn);
          conn.on("open", () => dataConnsRef.current.set(mappedPeerId, conn));
          conn.on("data", (raw) => {
            const data = raw as SignalEnvelope;
            if (data?.from) {
              mappedPeerId = data.from;
              dataConnsRef.current.set(data.from, conn);
              const s = peersRef.current.get(data.from);
              if (s) s.lastSeen = Date.now();
            }
            handleIncomingSignalRef.current(data);
          });
          const gone = () => {
            if (dataConnsRef.current.get(mappedPeerId) === conn) dataConnsRef.current.delete(mappedPeerId);
            if (dataConnsRef.current.get(conn.peer) === conn) dataConnsRef.current.delete(conn.peer);
          };
          conn.on("close", gone);
          conn.on("error", gone);
        });
        broker.on("disconnected", () => {
          if (roleRef.current !== "HOST" || peerBrokerRef.current !== broker) return;
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => {
            if (roleRef.current === "HOST" && peerBrokerRef.current === broker && !broker.destroyed && navigator.onLine) {
              try { broker.reconnect(); } catch {}
            }
          }, 2000);
        });
        broker.on("error", (err) => {
          const e = err as { type?: string };
          if (roleRef.current === "HOST" && e?.type === "unavailable-id" && peersRef.current.size === 0 && attempt < 4) {
            const newCode = String(Math.floor(1000 + Math.random() * 9000));
            rideCodeRef.current = newCode;
            setRideCode(newCode);
            initHostPeerBroker(newCode, attempt + 1);
          }
        });
      } catch {}
    },
    [connectLocalLanWebSocket, destroyPeerBroker, startSignalingKeepalive]
  );

  const connectClientToHostBroker = useCallback(
    (code: string, timeoutMs = 6000) => {
      return new Promise<boolean>(async (resolve) => {
        destroyPeerBroker();
        startSignalingKeepalive();
        connectLocalLanWebSocket();
        const lanReady = Boolean(
          (lanWsRef.current && lanWsRef.current.readyState === WebSocket.OPEN) ||
            (directHostWsRef.current && directHostWsRef.current.readyState === WebSocket.OPEN) ||
            lanBridgeRef.current?.active
        );
        let settled = false;
        const finish = (ok: boolean) => {
          if (!settled) {
            settled = true;
            resolve(ok);
          }
        };
        if (lanReady) finish(true);
        if (typeof window.Peer === "undefined" || !navigator.onLine) return finish(lanReady);

        try {
          const broker = new window.Peer(peerIdRef.current, {
            debug: 0,
            config: RTC_CONFIG_LOCAL_AND_STUN
          });
          peerBrokerRef.current = broker;
          const hostBrokerId = hostBrokerIdForCode(code);

          const attachHostConn = () => {
            if (roleRef.current !== "CLIENT" || broker.destroyed) return finish(lanReady);
            const conn = broker.connect(hostBrokerId, { reliable: true });
            conn.on("open", () => {
              dataConnsRef.current.set(hostBrokerId, conn);
              if (hostLogicalIdRef.current) dataConnsRef.current.set(hostLogicalIdRef.current, conn);
              if (roleRef.current === "CLIENT" && rideCodeRef.current === code && peersRef.current.size === 0) {
                sendSignal({
                  type: "JOIN_REQUEST",
                  to: hostLogicalIdRef.current || hostBrokerId,
                  rideCode: code
                });
              }
              finish(true);
            });
            conn.on("data", (raw) => {
              const data = raw as SignalEnvelope;
              if (data?.from) {
                if (!hostLogicalIdRef.current && data.type === "OFFER" && data.from !== peerIdRef.current) {
                  hostLogicalIdRef.current = data.from;
                  dataConnsRef.current.set(data.from, conn);
                }
                const p = peersRef.current.get(data.from);
                if (p) p.lastSeen = Date.now();
              }
              handleIncomingSignalRef.current(data);
            });
            conn.on("close", () => {
              dataConnsRef.current.delete(hostBrokerId);
              if (roleRef.current === "CLIENT" && rideCodeRef.current === code) {
                if (clientReconnectTimerRef.current) clearTimeout(clientReconnectTimerRef.current);
                clientReconnectTimerRef.current = setTimeout(() => {
                  if (roleRef.current === "CLIENT" && rideCodeRef.current === code && !broker.destroyed && navigator.onLine) {
                    if (broker.disconnected) {
                      try { broker.reconnect(); } catch {}
                    } else {
                      attachHostConn();
                    }
                  }
                }, 2500);
              }
            });
            conn.on("error", () => finish(lanReady));
          };

          broker.on("open", attachHostConn);
          broker.on("disconnected", () => {
            if (roleRef.current !== "CLIENT" || peerBrokerRef.current !== broker) return;
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = setTimeout(() => {
              if (roleRef.current === "CLIENT" && peerBrokerRef.current === broker && !broker.destroyed && navigator.onLine) {
                try { broker.reconnect(); } catch {}
              }
            }, 2000);
          });
          broker.on("error", () => finish(lanReady));
          setTimeout(() => finish(lanReady), timeoutMs);
        } catch {
          finish(lanReady);
        }
      });
    },
    [connectLocalLanWebSocket, destroyPeerBroker, sendSignal, startSignalingKeepalive]
  );

  // =========================================================================
  // PUBLIC USER ACTIONS
  // =========================================================================
  const updateCallsign = useCallback((val: string) => {
    const clean = val.toUpperCase().replace(/[^A-Z0-9\-_ ]/g, "");
    callsignRef.current = clean;
    setCallsignState(clean);
    try {
      if (clean) localStorage.setItem(CALLSIGN_STORAGE_KEY, clean);
    } catch {}
  }, []);

  const hostChannel = useCallback(async () => {
    try {
      const ctx = ensureAudioContextUnlocked();
      playRadioBeep(ctx, 1200, 0.05);
      await captureLocalMicrophone();

      const newCode = String(Math.floor(1000 + Math.random() * 9000));
      peerIdRef.current = freshPeerId();
      hostLogicalIdRef.current = peerIdRef.current;
      rosterSnapshotRef.current = [];
      roleRef.current = "HOST";
      rideCodeRef.current = newCode;
      preferLanOnlyIceRef.current = !navigator.onLine;
      startNewSessionLog(newCode, "HOST", getCleanCallsign());

      setRole("HOST");
      setRideCode(newCode);
      setStatusKind("tx");
      setStatusText("TX LIVE");
      setStatNodes(1);
      setScreen("INTERCOM");
      setAppTab("RADIO");
      setQrOpen(false);

      applyMicrophoneGate();
      refreshOverallConnectionStatus();
      renderRoster();
      addNotification(`CHANNEL ${newCode} OPENED`, false);
      await requestWakeLock();
      if (sessionRecPrefRef.current) {
        startSessionRecording();
      }

      const lanRes = await lanBridgeRef.current?.start({
        mode: "HOST",
        callsign: getCleanCallsign(),
        peerId: peerIdRef.current,
        rideCode: newCode
      });
      if (lanRes) {
        setLanInfo({ active: true, lanIp: lanRes.lanIp, wsPort: lanRes.wsPort });
      }
      if (manualHostIp.trim()) {
        connectDirectHostWs(manualHostIp.trim());
      }

      initHostPeerBroker(newCode);

      if (beaconTimerRef.current) clearInterval(beaconTimerRef.current);
      const sendBeacon = () =>
        sendSignal({
          type: "HOST_BEACON",
          rideCode: newCode,
          lanIp: lanRes?.lanIp || undefined,
          wsPort: lanRes?.wsPort || 8080
        });
      sendBeacon();
      beaconTimerRef.current = setInterval(sendBeacon, 1200);
    } catch (err) {
      showBanner(err instanceof Error ? err.message : "MIC ACCESS DENIED", true);
    }
  }, [
    addNotification,
    applyMicrophoneGate,
    captureLocalMicrophone,
    ensureAudioContextUnlocked,
    getCleanCallsign,
    initHostPeerBroker,
    refreshOverallConnectionStatus,
    renderRoster,
    requestWakeLock,
    sendSignal,
    setAppTab,
    showBanner
  ]);

  const openScanner = useCallback(() => {
    ensureAudioContextUnlocked();
    connectLocalLanWebSocket();
    playRadioBeep(audioCtxRef.current, 1050, 0.05);
    roleRef.current = "CLIENT";
    discoveredRidesRef.current.clear();
    setRole("CLIENT");
    setDiscoveredRides([]);
    setStatusKind("linking");
    setStatusText("SWEEP");
    setScreen("JOIN");
    setAppTab("RADIO");

    lanBridgeRef.current
      ?.start({
        mode: "SCAN",
        callsign: getCleanCallsign(),
        peerId: peerIdRef.current,
        rideCode: ""
      })
      .then((res) => setLanInfo({ active: true, lanIp: res.lanIp, wsPort: res.wsPort }))
      .catch(() => {});

    if (manualHostIp.trim()) {
      connectDirectHostWs(manualHostIp.trim());
    }
  }, [connectDirectHostWs, connectLocalLanWebSocket, ensureAudioContextUnlocked, getCleanCallsign, manualHostIp, setAppTab]);

  const sweepNearbyHosts = useCallback(() => {
    connectLocalLanWebSocket();
    if (manualHostIp.trim()) connectDirectHostWs(manualHostIp.trim());
    playRadioBeep(audioCtxRef.current, 1050, 0.04);
    pruneAndUpdateDiscoveredRides();
  }, [connectDirectHostWs, connectLocalLanWebSocket, manualHostIp, pruneAndUpdateDiscoveredRides]);

  const connectToHostIp = useCallback(
    (rawIp: string) => {
      const clean = (rawIp || "").trim();
      setManualHostIp(clean);
      try {
        localStorage.setItem("mototalkie_manual_host_ip", clean);
      } catch {}
      if (!clean) return;
      connectDirectHostWs(clean);
      showBanner(`LINKING RELAY ${clean}`, false, false);
    },
    [connectDirectHostWs, showBanner]
  );

  const joinDiscoveredRide = useCallback(
    async (code: string, explicitHostId: string | null = null) => {
      const cleanCode = (code || "").trim();
      if (!/^\d{4}$/.test(cleanCode)) return showBanner("ENTER 4-DIGIT CODE", true);

      let targetHostId = explicitHostId;
      if (!targetHostId) {
        for (const [id, ride] of discoveredRidesRef.current.entries()) {
          if (ride.rideCode === cleanCode) {
            targetHostId = id;
            break;
          }
        }
      }

      try {
        playRadioBeep(audioCtxRef.current, 1100, 0.05);
        await captureLocalMicrophone();

        peerIdRef.current = freshPeerId();
        roleRef.current = "CLIENT";
        rideCodeRef.current = cleanCode;
        hostLogicalIdRef.current =
          targetHostId && !targetHostId.startsWith("mototalkie-v3-host-") ? targetHostId : null;
        rosterSnapshotRef.current = [];

        pendingLanJoinRef.current = {
          type: "JOIN_REQUEST",
          to: targetHostId || hostBrokerIdForCode(cleanCode),
          rideCode: cleanCode
        };

        setRole("CLIENT");
        setRideCode(cleanCode);
        setStatusKind("linking");
        setStatusText("LINKING");
        setQrOpen(false);
        setScreen("INTERCOM");
        setAppTab("RADIO");
        renderRoster();
        await requestWakeLock();

        const lanRes = await lanBridgeRef.current?.start({
          mode: "CLIENT",
          callsign: getCleanCallsign(),
          peerId: peerIdRef.current,
          rideCode: cleanCode
        });
        if (lanRes) setLanInfo({ active: true, lanIp: lanRes.lanIp, wsPort: lanRes.wsPort });

        const matchedRide = targetHostId
          ? discoveredRidesRef.current.get(targetHostId)
          : Array.from(discoveredRidesRef.current.values()).find((r) => r.rideCode === cleanCode);
        preferLanOnlyIceRef.current = Boolean(!navigator.onLine || (matchedRide && matchedRide.source !== "PEERJS"));
        hostLastHeartbeatRef.current = Date.now();
        startNewSessionLog(cleanCode, "CLIENT", matchedRide?.callsign || "HOST");
        if (sessionRecPrefRef.current) {
          startSessionRecording();
        }
        if (matchedRide?.lanIp) {
          connectDirectHostWs(matchedRide.lanIp, matchedRide.wsPort || 8080);
        }

        const brokerOk = await connectClientToHostBroker(cleanCode);
        if (brokerOk && !targetHostId) targetHostId = hostBrokerIdForCode(cleanCode);
        pendingLanJoinRef.current.to = targetHostId || hostBrokerIdForCode(cleanCode);
        sendSignal(pendingLanJoinRef.current);
      } catch (err) {
        showBanner(err instanceof Error ? err.message : "MIC REQUIRED", true);
      }
    },
    [
      captureLocalMicrophone,
      connectClientToHostBroker,
      getCleanCallsign,
      renderRoster,
      requestWakeLock,
      sendSignal,
      setAppTab,
      showBanner
    ]
  );

  const notifyMuteState = useCallback(() => {
    if (roleRef.current === "HOST") broadcastRosterSync();
    else if (roleRef.current === "CLIENT") {
      sendSignal({
        type: "MUTE_STATE",
        to: hostLogicalIdRef.current || hostBrokerIdForCode(rideCodeRef.current),
        rideCode: rideCodeRef.current,
        muted: !isLocallyTransmitting()
      });
    }
  }, [broadcastRosterSync, isLocallyTransmitting, sendSignal]);

  const setTxMode = useCallback(
    (nextMode: TxMode) => {
      txModeRef.current = nextMode;
      isPttPressedRef.current = false;
      setTxModeState(nextMode);
      setIsPttPressed(false);
      applyMicrophoneGate();
      notifyMuteState();
    },
    [applyMicrophoneGate, notifyMuteState]
  );

  const toggleContinuousMute = useCallback(() => {
    ensureAudioContextUnlocked();
    if (txModeRef.current !== "CONTINUOUS" || forceMutedByHostRef.current) return;
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    playRadioBeep(audioCtxRef.current, nextMuted ? 750 : 1350, 0.05);
    applyMicrophoneGate();
    notifyMuteState();
  }, [applyMicrophoneGate, ensureAudioContextUnlocked, notifyMuteState]);

  const pressPtt = useCallback(() => {
    ensureAudioContextUnlocked();
    if (txModeRef.current !== "PTT" || forceMutedByHostRef.current) return;
    isPttPressedRef.current = true;
    setIsPttPressed(true);
    if (dspRef.current.squelchTail || dspRef.current.preset !== "BYPASS") {
      playKeyUpTone(audioCtxRef.current, dspRef.current);
    } else {
      playRadioBeep(audioCtxRef.current, 1350, 0.04);
    }
    applyMicrophoneGate();
    notifyMuteState();
  }, [applyMicrophoneGate, ensureAudioContextUnlocked, notifyMuteState]);

  const releasePtt = useCallback(() => {
    if (txModeRef.current !== "PTT" || !isPttPressedRef.current) return;
    isPttPressedRef.current = false;
    setIsPttPressed(false);
    if (dspRef.current.squelchTail) {
      playSquelchTail(audioCtxRef.current, dspRef.current.preset, false);
    } else {
      playRadioBeep(audioCtxRef.current, 750, 0.05);
    }
    applyMicrophoneGate();
    notifyMuteState();
  }, [applyMicrophoneGate, notifyMuteState]);

  const setVoiceTarget = useCallback(
    (targetId: string) => {
      const next = targetId || "ALL";
      voiceTargetRef.current = next;
      setVoiceTargetState(next);
      syncOutgoingTrackToPeers();
      renderRoster();
    },
    [renderRoster, syncOutgoingTrackToPeers]
  );

  const sendChatMessage = useCallback(
    (rawText: string, isCard = false) => {
      const text = (rawText || "").trim();
      if (!text) return;
      const isPrivate = chatTarget !== "ALL";
      const packet: SignalEnvelope = {
        type: "CHAT_MSG",
        from: peerIdRef.current,
        callsign: getCleanCallsign(),
        to: isPrivate ? chatTarget : "ALL",
        rideCode: rideCodeRef.current,
        text,
        isCard,
        msgId: `${peerIdRef.current}-chat-${++msgSeqRef.current}`,
        ts: Date.now()
      };
      let sentViaDc = false;
      const rawStr = JSON.stringify(packet);
      peersRef.current.forEach((peer, pId) => {
        if (isPrivate && pId !== chatTarget) return;
        if (peer.dc?.readyState === "open") {
          try {
            peer.dc.send(rawStr);
            sentViaDc = true;
          } catch {}
        }
      });
      if (!sentViaDc) {
        sendSignal({
          type: "CHAT_MSG",
          to: isPrivate ? chatTarget : undefined,
          rideCode: rideCodeRef.current,
          text,
          isCard
        });
      }
      const targetLabel = isPrivate
        ? `YOU -> @${peersRef.current.get(chatTarget)?.callsign || "RIDER"}`
        : "YOU";
      setChatMessages((prev) => [
        ...prev,
        {
          id: packet.msgId || `${Date.now()}`,
          senderName: targetLabel,
          text,
          isPrivate,
          isMe: true,
          isQuickCard: isCard
        }
      ]);
    },
    [chatTarget, getCleanCallsign, sendSignal]
  );

  const hostToggleMutePeer = useCallback(
    (targetPeerId: string) => {
      const peer = peersRef.current.get(targetPeerId);
      if (!peer) return;
      peer.mutedByHost = !peer.mutedByHost;
      peer.audioEl.muted = peer.mutedByHost;
      peer.audioEl.volume = peer.mutedByHost ? 0 : 1.0;
      peer.pc.getReceivers().forEach((r) => {
        if (r.track?.kind === "audio") r.track.enabled = !peer.mutedByHost;
      });
      playRadioBeep(audioCtxRef.current, peer.mutedByHost ? 800 : 1250, 0.05);
      sendSignal({
        type: "MOD_MUTE",
        to: targetPeerId,
        rideCode: rideCodeRef.current,
        muted: peer.mutedByHost
      });
      renderRoster();
      broadcastRosterSync();
    },
    [broadcastRosterSync, renderRoster, sendSignal]
  );

  const hostWarnPeer = useCallback(
    (targetPeerId: string) => {
      const peer = peersRef.current.get(targetPeerId);
      if (!peer) return;
      playRadioBeep(audioCtxRef.current, 1100, 0.06);
      sendSignal({ type: "MOD_WARN", to: targetPeerId, rideCode: rideCodeRef.current });
      showBanner(`WARNING SENT TO ${peer.callsign}`, false);
    },
    [sendSignal, showBanner]
  );

  const hostKickPeer = useCallback(
    (targetPeerId: string) => {
      const peer = peersRef.current.get(targetPeerId);
      if (!peer) return;
      const name = peer.callsign;
      playRadioBeep(audioCtxRef.current, 600, 0.08);
      sendSignal({ type: "MOD_KICK", to: targetPeerId, rideCode: rideCodeRef.current });
      removePeerSession(targetPeerId);
      broadcastRosterSync();
      showBanner(`KICKED ${name}`, true);
    },
    [broadcastRosterSync, removePeerSession, sendSignal, showBanner]
  );

  const ringPeer = useCallback(
    (targetPeerId: string) => {
      const targetName =
        targetPeerId === "ALL"
          ? "SQUAD"
          : peersRef.current.get(targetPeerId)?.callsign || "RIDER";
      playRadioBeep(audioCtxRef.current, 1380, 0.06);
      sendSignal({
        type: "CALL_RING",
        to: targetPeerId,
        rideCode: rideCodeRef.current
      });
      showBanner(`RINGING ${targetName} OVER LAN`, false);
    },
    [sendSignal, showBanner]
  );

  const promoteSelfToHost = useCallback(
    async (reasonText: string) => {
      const code = rideCodeRef.current;
      if (!code) return;
      roleRef.current = "HOST";
      hostLogicalIdRef.current = peerIdRef.current;
      setRole("HOST");
      peersRef.current.forEach((p) => {
        p.role = "UNIT";
      });
      rosterSnapshotRef.current = buildRosterSnapshot();

      if (activeSessionLogRef.current) {
        activeSessionLogRef.current.role = "HOST";
        activeSessionLogRef.current.hostCallsign = getCleanCallsign();
      }
      appendSessionEvent("HOST_PROMOTED", reasonText);
      addNotification(`YOU ARE NOW HOST OF CH ${code}`, false);
      showBanner(`YOU ARE NOW HOST (${reasonText})`, false);
      renderRoster();
      refreshOverallConnectionStatus();

      const lanRes = await lanBridgeRef.current?.start({
        mode: "HOST",
        callsign: getCleanCallsign(),
        peerId: peerIdRef.current,
        rideCode: code
      });
      if (lanRes) {
        setLanInfo({ active: true, lanIp: lanRes.lanIp, wsPort: lanRes.wsPort });
      }
      initHostPeerBroker(code);
      if (beaconTimerRef.current) clearInterval(beaconTimerRef.current);
      const sendBeacon = () =>
        sendSignal({
          type: "HOST_BEACON",
          rideCode: code,
          lanIp: lanRes?.lanIp || undefined,
          wsPort: lanRes?.wsPort || 8080
        });
      sendBeacon();
      beaconTimerRef.current = setInterval(sendBeacon, 1200);
      broadcastRosterSync();
    },
    [
      addNotification,
      appendSessionEvent,
      broadcastRosterSync,
      buildRosterSnapshot,
      getCleanCallsign,
      initHostPeerBroker,
      refreshOverallConnectionStatus,
      renderRoster,
      sendSignal,
      showBanner
    ]
  );

  const transferHostTo = useCallback(
    (targetPeerId: string, leaveAfter: boolean) => {
      if (roleRef.current !== "HOST") return;
      const peer = peersRef.current.get(targetPeerId);
      const targetCallsign = peer?.callsign || rosterSnapshotRef.current.find((r) => r.peerId === targetPeerId)?.callsign || "RIDER";
      sendSignal({
        type: "HOST_TRANSFER",
        to: "ALL",
        rideCode: rideCodeRef.current,
        newHostId: targetPeerId,
        newHostCallsign: targetCallsign,
        previousHostId: peerIdRef.current,
        leaving: leaveAfter
      });
      appendSessionEvent("HOST_TRANSFER", `To ${targetCallsign}${leaveAfter ? " (leaving)" : ""}`);

      if (leaveAfter) {
        disconnectRide(false);
        showBanner(`PASSED HOST TO @${targetCallsign}`, false);
        return;
      }

      if (beaconTimerRef.current) {
        clearInterval(beaconTimerRef.current);
        beaconTimerRef.current = null;
      }
      roleRef.current = "CLIENT";
      hostLogicalIdRef.current = targetPeerId;
      hostLastHeartbeatRef.current = Date.now();
      setRole("CLIENT");
      if (peer) peer.role = "HOST";
      peersRef.current.forEach((p, id) => {
        p.role = id === targetPeerId ? "HOST" : "UNIT";
      });
      rosterSnapshotRef.current = rosterSnapshotRef.current.map((r) => ({
        ...r,
        role: r.peerId === targetPeerId ? "HOST" : "UNIT"
      }));
      if (activeSessionLogRef.current) {
        activeSessionLogRef.current.role = "CLIENT";
        activeSessionLogRef.current.hostCallsign = targetCallsign;
      }
      lanBridgeRef.current
        ?.start({
          mode: "CLIENT",
          callsign: getCleanCallsign(),
          peerId: peerIdRef.current,
          rideCode: rideCodeRef.current
        })
        .catch(() => {});
      renderRoster();
      refreshOverallConnectionStatus();
      showBanner(`HOST PASSED TO @${targetCallsign}`, false);
    },
    [
      appendSessionEvent,
      disconnectRide,
      getCleanCallsign,
      refreshOverallConnectionStatus,
      renderRoster,
      sendSignal,
      showBanner
    ]
  );

  const passHostAndLeave = useCallback(() => {
    const candidates: Array<{ peerId: string; role: "HOST" | "UNIT"; joinedAt?: number }> = [];
    peersRef.current.forEach((p) => {
      if (!p.isManualOffline) candidates.push({ peerId: p.peerId, role: "UNIT", joinedAt: p.joinedAt });
    });
    const next = electNextHostPeer(candidates, peerIdRef.current);
    if (!next) {
      disconnectRide(true);
      return;
    }
    transferHostTo(next.peerId, true);
  }, [disconnectRide, transferHostTo]);

  const requestHostRole = useCallback(() => {
    if (roleRef.current !== "CLIENT" || !rideCodeRef.current) return;
    playRadioBeep(audioCtxRef.current, 1280, 0.05);
    sendSignal({
      type: "HOST_REQUEST",
      to: hostLogicalIdRef.current || hostBrokerIdForCode(rideCodeRef.current),
      rideCode: rideCodeRef.current
    });
    showBanner("HOST REQUEST SENT", false);
  }, [sendSignal, showBanner]);

  hostControlRef.current = { promoteSelfToHost, transferHostTo };

  const setSessionRecordingEnabled = useCallback((next: boolean) => {
    sessionRecPrefRef.current = next;
    setSessionRecordingEnabledState(next);
    try {
      localStorage.setItem(RECORDING_PREF_KEY, next ? "1" : "0");
    } catch {}
    if (next && roleRef.current !== "NONE") {
      startSessionRecording();
    } else if (!next && isRecording) {
      stopSessionRecording();
    }
  }, [isRecording, startSessionRecording, stopSessionRecording]);

  const deleteRecording = useCallback((id: string) => {
    setSavedRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target?.url) {
        try { URL.revokeObjectURL(target.url); } catch {}
      }
      return prev.filter((r) => r.id !== id);
    });
  }, []);

  const exportSessionLogsJson = useCallback(() => {
    try {
      const payload = JSON.stringify(sessionLogs, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mototalkie-logs-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch {}
      }, 2000);
      showBanner("EXPORTED SESSION LOGS JSON", false, false);
    } catch {
      showBanner("EXPORT FAILED", true);
    }
  }, [sessionLogs, showBanner]);

  const clearSessionLogs = useCallback(() => {
    setSessionLogs([]);
    saveSessionLogs([]);
    showBanner("SESSION LOGS CLEARED", false, false);
  }, [showBanner]);

  const acceptIncomingCall = useCallback(async () => {
    const call = incomingCall;
    stopRingToneLoop();
    setIncomingCall(null);
    if (!call) return;
    sendSignal({
      type: "CALL_ACCEPT",
      to: call.fromPeerId,
      rideCode: call.rideCode
    });
    if (roleRef.current === "NONE" && /^\d{4}$/.test(call.rideCode)) {
      await joinDiscoveredRide(call.rideCode, call.fromPeerId || null);
    } else {
      setAppTab("RADIO");
      setScreen("INTERCOM");
    }
  }, [incomingCall, joinDiscoveredRide, sendSignal, setAppTab, stopRingToneLoop]);

  const declineIncomingCall = useCallback(() => {
    const call = incomingCall;
    stopRingToneLoop();
    setIncomingCall(null);
    if (!call) return;
    sendSignal({
      type: "CALL_DECLINE",
      to: call.fromPeerId,
      rideCode: call.rideCode
    });
  }, [incomingCall, sendSignal, stopRingToneLoop]);

  // Offline QR/Key Pairing
  const prepareClientOfflineOffer = useCallback(async (): Promise<string> => {
    await captureLocalMicrophone();
    roleRef.current = "CLIENT";
    setRole("CLIENT");
    peerIdRef.current = freshPeerId();
    removePeerSession("OFFLINE-HOST");
    const session = getOrCreatePeerSession("OFFLINE-HOST", "OFFLINE HOST", "HOST", {
      offlineOnly: true,
      isManualOffline: true
    });
    attachDataChannel(session, session.pc.createDataChannel("mototalkie-chat"));
    const offer = await session.pc.createOffer({ offerToReceiveAudio: true });
    await session.pc.setLocalDescription(offer);
    await new Promise<void>((resolve) => {
      if (session.pc.iceGatheringState === "complete") return resolve();
      const check = () => {
        if (session.pc.iceGatheringState === "complete") {
          session.pc.removeEventListener("icegatheringstatechange", check);
          resolve();
        }
      };
      session.pc.addEventListener("icegatheringstatechange", check);
      setTimeout(resolve, 1500);
    });
    const token = await encodeSdpToken(session.pc.localDescription!, {
      peerId: peerIdRef.current,
      callsign: getCleanCallsign()
    });
    setClientLocalOfferToken(token);
    return token;
  }, [attachDataChannel, captureLocalMicrophone, getCleanCallsign, getOrCreatePeerSession, removePeerSession]);

  const acceptClientOfflineAnswer = useCallback(
    async (rawToken: string) => {
      const session = peersRef.current.get("OFFLINE-HOST");
      if (!rawToken || !session) return showBanner("SHOW MY QR FIRST", true);
      const answerDesc = await decodeSdpToken(rawToken);
      if (answerDesc.rideCode) {
        rideCodeRef.current = answerDesc.rideCode;
        setRideCode(answerDesc.rideCode);
      }
      if (answerDesc.peerId) hostLogicalIdRef.current = answerDesc.peerId;
      if (answerDesc.callsign) session.callsign = answerDesc.callsign;
      await session.pc.setRemoteDescription({ type: answerDesc.type, sdp: answerDesc.sdp });
      session.remoteDescSet = true;
      setQrOpen(false);
      setScreen("INTERCOM");
      setAppTab("RADIO");
      await requestWakeLock();
      refreshOverallConnectionStatus();
      renderRoster();
    },
    [refreshOverallConnectionStatus, renderRoster, requestWakeLock, setAppTab, showBanner]
  );

  const processHostOfflineOffer = useCallback(
    async (rawToken: string): Promise<string> => {
      const offerDesc = await decodeSdpToken(rawToken);
      const manualId = offerDesc.peerId || "OFFLINE-RIDER-" + ++offlineSeqRef.current;
      const cs = offerDesc.callsign || `RIDER-${++offlineSeqRef.current}`;
      if (peersRef.current.has(manualId)) removePeerSession(manualId);
      const session = getOrCreatePeerSession(manualId, cs, "UNIT", {
        offlineOnly: true,
        isManualOffline: true
      });
      await session.pc.setRemoteDescription({ type: offerDesc.type, sdp: offerDesc.sdp });
      session.remoteDescSet = true;
      const answer = await session.pc.createAnswer();
      await session.pc.setLocalDescription(answer);
      await new Promise<void>((resolve) => {
        if (session.pc.iceGatheringState === "complete") return resolve();
        const check = () => {
          if (session.pc.iceGatheringState === "complete") {
            session.pc.removeEventListener("icegatheringstatechange", check);
            resolve();
          }
        };
        session.pc.addEventListener("icegatheringstatechange", check);
        setTimeout(resolve, 1500);
      });
      const token = await encodeSdpToken(session.pc.localDescription!, {
        peerId: peerIdRef.current,
        callsign: getCleanCallsign(),
        rideCode: rideCodeRef.current
      });
      setHostLocalAnswerToken(token);
      return token;
    },
    [getCleanCallsign, getOrCreatePeerSession, removePeerSession]
  );

  const updateDsp = useCallback(
    (updater: (prev: DspState) => DspState, forceRebuild = false) => {
      const ctx = ensureAudioContextUnlocked();
      const prev = dspRef.current;
      const next = updater(prev);
      dspRef.current = next;
      setDsp(next);

      const needTxNode =
        shouldApplyDspTo(next, "TX") || (roleRef.current === "NONE" && selfMonitorRef.current);
      const hasTxNode = Boolean(dspNodesRef.current);

      if (rawMicStreamRef.current) {
        if (forceRebuild && hasTxNode !== needTxNode) {
          syncOutgoingTrackToPeers();
        } else if (!needTxNode && hasTxNode) {
          syncOutgoingTrackToPeers();
        } else if (needTxNode && !hasTxNode) {
          syncOutgoingTrackToPeers();
        } else if (dspNodesRef.current && ctx) {
          applyDspParamsToGraph(
            ctx,
            dspNodesRef.current,
            next,
            isLocallyTransmitting(),
            selfMonitorRef.current
          );
        }
      }
      peersRef.current.forEach((peer) => applyRxDspPipeline(peer));
    },
    [applyRxDspPipeline, ensureAudioContextUnlocked, isLocallyTransmitting, syncOutgoingTrackToPeers]
  );

  const toggleSelfMonitor = useCallback(async () => {
    const ctx = ensureAudioContextUnlocked();
    const next = !selfMonitorRef.current;
    selfMonitorRef.current = next;
    setSelfMonitor(next);

    if (next) {
      try {
        if (!rawMicStreamRef.current) {
          await captureLocalMicrophone();
        } else if (shouldApplyDspTo(dspRef.current, "TX") || roleRef.current === "NONE") {
          syncOutgoingTrackToPeers();
        }
        applyMicrophoneGate();
        if (dspNodesRef.current && ctx) {
          applyDspParamsToGraph(ctx, dspNodesRef.current, dspRef.current, true, true);
        }
        showBanner("VOICE MONITOR ON — USE HEADPHONES", false, false);
      } catch (err) {
        selfMonitorRef.current = false;
        setSelfMonitor(false);
        showBanner(err instanceof Error ? err.message : "MIC PERMISSION NEEDED", true, false);
      }
    } else {
      if (dspNodesRef.current && ctx) {
        applyDspParamsToGraph(ctx, dspNodesRef.current, dspRef.current, isLocallyTransmitting(), false);
      }
      if (roleRef.current === "NONE") {
        cleanupDspNodes();
      selfMonitorRef.current = false;
      setSelfMonitor(false);
        if (rawMicStreamRef.current) {
          rawMicStreamRef.current.getTracks().forEach((t) => t.stop());
          rawMicStreamRef.current = null;
          localStreamRef.current = null;
        }
        setTxLevel(0);
      } else {
        applyMicrophoneGate();
        if (!shouldApplyDspTo(dspRef.current, "TX")) {
          syncOutgoingTrackToPeers();
        }
      }
    }
  }, [
    applyMicrophoneGate,
    captureLocalMicrophone,
    cleanupDspNodes,
    ensureAudioContextUnlocked,
    isLocallyTransmitting,
    showBanner,
    syncOutgoingTrackToPeers
  ]);

  const selectDspScope = useCallback(
    (scope: DspScope) => {
      updateDsp((prev) => ({ ...prev, scope }), true);
      playRadioBeep(audioCtxRef.current, 1180, 0.04);
    },
    [updateDsp]
  );

  const selectDspPreset = useCallback(
    (preset: DspPreset) => {
      const cfg = VOICE_PRESETS[preset] || VOICE_PRESETS.BYPASS;
      updateDsp(
        (prev) => ({
          ...prev,
          preset,
          hpf: cfg.hpf,
          lpf: cfg.lpf,
          noise: cfg.noise,
          gate: 0,
          voiceNc: false,
          comp: cfg.comp,
          squelchTail: cfg.squelch
        }),
        false
      );
      if (preset === "ROBOT" || preset === "CYBORG") {
        playKeyUpTone(audioCtxRef.current, { ...dspRef.current, preset, squelchTail: cfg.squelch });
      } else {
        playRadioBeep(audioCtxRef.current, preset === "BYPASS" ? 900 : 1400, 0.05);
      }
    },
    [updateDsp]
  );

  const toggleDspPreset = useCallback(
    (preset: Exclude<DspPreset, "BYPASS">) => {
      const next: DspPreset = dspRef.current.preset === preset ? "BYPASS" : preset;
      selectDspPreset(next);
    },
    [selectDspPreset]
  );

  const testOfflineNotification = useCallback(async () => {
    const ctx = ensureAudioContextUnlocked();
    playRadioBeep(ctx, 1320, 0.08);
    await dispatchAppNotification(lanBridgeRef.current, {
      kind: "ALERT",
      title: "MOTO TALKIE • OFFLINE ALERT TEST",
      body: "LAN background alerts & call rings are active on this device.",
      callsign: getCleanCallsign(),
      rideCode: rideCodeRef.current || "STANDBY",
      onlyWhenBackground: false
    });
    showBanner("NOTIFICATION DISPATCHED", false);
  }, [ensureAudioContextUnlocked, getCleanCallsign, showBanner]);

  const enablePushOptIn = useCallback(async () => {
    const ok = await requestOnlinePushOptIn();
    setNotifStatus((prev) => ({ ...prev, pushReady: ok }));
    showBanner(ok ? "ONLINE PUSH REGISTERED" : "PUSH NEEDS ONLINE FCM/APNS", !ok);
  }, [showBanner]);

  // Bootstrapping: orientation lock, Windows walkie window, LAN bridge, notifications, BroadcastChannel
  useEffect(() => {
    enforceWalkieWindowSize().catch(() => {});
    lockPortraitOrientation().catch(() => {});

    const onFirstPointer = () => {
      ensureAudioContextUnlocked();
      lockPortraitOrientation().catch(() => {});
      peersRef.current.forEach((p) => {
        if (p.audioEl.paused && p.audioEl.srcObject) p.audioEl.play().catch(() => {});
      });
    };
    document.body.addEventListener("pointerdown", onFirstPointer);

    initNotificationSubsystem().then(setNotifStatus).catch(() => {});

    const bridge = createNativeLanBridge(
      (pkt) => {
        handleIncomingSignalRef.current(pkt);
      },
      (action, code) => {
        if (action === "ACCEPT_CALL" && code) {
          joinDiscoveredRide(code).catch(() => {});
        }
      }
    );
    lanBridgeRef.current = bridge;

    if (detectPlatform() === "windows" || backgroundLanGuard) {
      bridge
        .start({
          mode: "STANDBY",
          callsign: getCleanCallsign(),
          peerId: peerIdRef.current,
          rideCode: ""
        })
        .then((res) => {
          setLanInfo({ active: true, lanIp: res.lanIp, wsPort: res.wsPort });
          if (detectPlatform() === "windows") {
            connectLocalLanWebSocket();
          }
        })
        .catch(() => {});
    }

    if ("BroadcastChannel" in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bcRef.current = bc;
      bc.onmessage = (ev) => handleIncomingSignalRef.current(ev.data as SignalEnvelope);
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === CHANNEL_NAME && ev.newValue) {
        try {
          handleIncomingSignalRef.current(JSON.parse(ev.newValue) as SignalEnvelope);
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);

    const onVis = () => {
      if (document.visibilityState === "visible" && roleRef.current !== "NONE") {
        requestWakeLock();
        ensureAudioContextUnlocked();
        if (peerBrokerRef.current?.disconnected && !peerBrokerRef.current.destroyed) {
          try { peerBrokerRef.current.reconnect(); } catch {}
        }
        connectLocalLanWebSocket();
      } else if (document.visibilityState !== "visible") {
        releasePtt();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    const onBlur = () => releasePtt();
    window.addEventListener("blur", onBlur);

    connectLocalLanWebSocket();
    refreshAudioDevices(false);

    if (detectPlatform() === "web" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      fetch("/api/lan-info")
        .then((r) => (r.ok ? r.json() : null))
        .then((info: { lanIps?: string[]; port?: number } | null) => {
          if (info?.lanIps?.[0]) {
            setLanInfo({ active: true, lanIp: info.lanIps[0], wsPort: info.port || 8080 });
          }
        })
        .catch(() => {});
    }

    const params = new URLSearchParams(window.location.search);
    const qrJoinCode = params.get("join");
    if (qrJoinCode && /^\d{4}$/.test(qrJoinCode)) {
      roleRef.current = "CLIENT";
      setRole("CLIENT");
      setJoinCodeInput(qrJoinCode);
      setRideCode(qrJoinCode);
      setStatusText("READY");
      setScreen("JOIN");
      setAppTab("RADIO");
      showBanner(`CH-${qrJoinCode} DETECTED — TAP JOIN TO CONNECT`, false);
    }

    const onPageHide = () => {
      if (roleRef.current !== "NONE" && rideCodeRef.current) {
        sendSignal({
          type: "HANGUP",
          to: roleRef.current === "HOST" ? "ALL" : (hostLogicalIdRef.current || hostBrokerIdForCode(rideCodeRef.current)),
          rideCode: rideCodeRef.current,
          reason: roleRef.current === "HOST" ? "HOST_TEMP_DROP" : "CLIENT_LEFT"
        });
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
      document.body.removeEventListener("pointerdown", onFirstPointer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      bcRef.current?.close();
      bridge.stop().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isHost = role === "HOST";
  const transmitting = isLocallyTransmitting();
  const activeDspBadge =
    (VOICE_PRESETS[dsp.preset]?.label || "CLEAN") + ` (${dsp.scope})`;
  const hostCallsign = isHost
    ? getCleanCallsign()
    : rosterCards.find((r) => r.role === "HOST")?.callsign || "HOST";

  return {
    platform,
    mode,
    toggleMode: () => applyThemeAndMode(mode === "dark" ? "light" : "dark"),
    activeTab,
    setAppTab,
    screen,
    role,
    isHost,
    hostCallsign,
    rideCode,
    callsign,
    updateCallsign,
    txMode,
    setTxMode,
    transmitting,
    forceMutedByHost,
    isPttPressed,
    toggleContinuousMute,
    pressPtt,
    releasePtt,
    voiceTarget,
    setVoiceTarget,
    statusText,
    statusKind,
    statNodes,
    statRtt,
    txLevel,
    rxLevel,
    activeMicLabel,
    activeSpeakerLabel,
    audioInputs,
    audioOutputs,
    selectedMicId,
    setSelectedMicId: async (id: string) => {
      setSelectedMicId(id);
      if (roleRef.current !== "NONE" && rawMicStreamRef.current) {
        try {
          await captureLocalMicrophone(id);
          syncOutgoingTrackToPeers();
        } catch {
          showBanner("MIC SWITCH FAILED", true);
        }
      }
    },
    selectedSpeakerId,
    setSelectedSpeakerId: (id: string) => {
      setSelectedSpeakerId(id);
      peersRef.current.forEach((p) => applyOutputRoutingToElement(p.audioEl, id));
    },
    supportsSinkId,
    refreshAudioDevices: () => {
      playRadioBeep(audioCtxRef.current, 1000, 0.04);
      refreshAudioDevices(true);
    },
    dsp,
    selfMonitor,
    toggleSelfMonitor,
    activeDspBadge,
    selectDspScope,
    selectDspPreset,
    toggleDspPreset,
    updateDsp,
    banner,
    hideBanner,
    showBanner,
    warnVisible,
    warnFlashAnim,
    dismissWarn: () => {
      setWarnVisible(false);
      if (warnOverlayTimerRef.current) clearTimeout(warnOverlayTimerRef.current);
    },
    incomingCall,
    acceptIncomingCall,
    declineIncomingCall,
    notifications,
    unreadAlerts,
    clearNotifications: () => {
      setNotifications([]);
      setUnreadAlerts(0);
    },
    unreadChats,
    chatMessages,
    chatTarget,
    setChatTarget,
    sendChatMessage,
    openDmWithPeer: (peerId: string) => {
      setChatTarget(peerId);
      setAppTab("CHAT");
    },
    discoveredRides,
    rosterCards,
    qrOpen,
    setQrOpen,
    joinCodeInput,
    setJoinCodeInput,
    clientLocalOfferToken,
    hostLocalAnswerToken,
    hostChannel,
    openScanner,
    sweepNearbyHosts,
    joinDiscoveredRide,
    disconnectRide,
    hostToggleMutePeer,
    hostWarnPeer,
    hostKickPeer,
    transferHostTo: (id: string) => {
      const target = peersRef.current.get(id);
      const targetName = target?.callsign || "RIDER";
      setConfirmModal({
        title: "TRANSFER HOST?",
        message: `Make @${targetName} the Host of CH ${rideCodeRef.current}? You will remain connected as a Rider.`,
        confirmLabel: "MAKE HOST",
        onConfirm: () => {
          setConfirmModal(null);
          transferHostTo(id, false);
        }
      });
    },
    requestHostRole,
    wsVoiceActive,
    sessionRecordingEnabled,
    setSessionRecordingEnabled,
    isRecording,
    recordingSeconds,
    toggleRecording,
    savedRecordings,
    deleteRecording,
    sessionLogs,
    exportSessionLogsJson,
    clearSessionLogs,
    ringPeer,
    prepareClientOfflineOffer,
    acceptClientOfflineAnswer,
    processHostOfflineOffer,
    confirmModal,
    setConfirmModal,
    requestDisconnectWithConfirm: () => {
      const chLabel = rideCodeRef.current ? `CH ${rideCodeRef.current}` : "THIS CHANNEL";
      const hasActiveRiders = isHost && peersRef.current.size > 0;
      setConfirmModal({
        title: isHost ? (hasActiveRiders ? "LEAVE OR CLOSE?" : "CLOSE CHANNEL?") : "DROP LINK?",
        message: hasActiveRiders
          ? `Pass Host to another rider so ${chLabel} keeps running, or close the ride for everyone.`
          : isHost
          ? `Are you sure you want to close ${chLabel}?`
          : `Are you sure you want to leave ${chLabel}?`,
        confirmLabel: hasActiveRiders ? "CLOSE ALL" : isHost ? "CLOSE CHANNEL" : "DROP LINK",
        onConfirm: () => {
          setConfirmModal(null);
          disconnectRide(true);
        },
        ...(hasActiveRiders
          ? {
              secondaryLabel: "PASS HOST & LEAVE",
              onSecondary: () => {
                setConfirmModal(null);
                passHostAndLeave();
              }
            }
          : {})
      });
    },
    lanInfo,
    manualHostIp,
    setManualHostIp,
    connectToHostIp,
    connectDirectHostWs,
    notifStatus,
    backgroundLanGuard,
    setBackgroundLanGuard: async (next: boolean) => {
      setBackgroundLanGuard(next);
      if (next) {
        const res = await lanBridgeRef.current?.start({
          mode: roleRef.current === "NONE" ? "STANDBY" : roleRef.current,
          callsign: getCleanCallsign(),
          peerId: peerIdRef.current,
          rideCode: rideCodeRef.current
        });
        if (res) setLanInfo({ active: true, lanIp: res.lanIp, wsPort: res.wsPort });
      } else if (roleRef.current === "NONE") {
        await lanBridgeRef.current?.stop();
        setLanInfo((p) => ({ ...p, active: false }));
      }
    },
    testOfflineNotification,
    enablePushOptIn,
    channelScope,
    setChannelScope,
    remoteAudioBinRef,
    playBeep: (freq = 1200, dur = 0.05) => playRadioBeep(audioCtxRef.current, freq, dur)
  };
}
