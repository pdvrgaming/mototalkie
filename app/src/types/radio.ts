export type ThemeName = "tactical" | "moto" | "stealth" | "retro" | "mil-spec";
export type ThemeMode = "dark" | "light";
export type AppTab = "RADIO" | "SQUAD" | "CHAT" | "ALERTS" | "SETUP";
export type ScreenName = "HOME" | "JOIN" | "INTERCOM";
export type RoleName = "NONE" | "HOST" | "CLIENT";
export type TxMode = "CONTINUOUS" | "PTT";
export type DspScope = "TX" | "RX" | "BOTH";
export type DspPreset = "BYPASS" | "WALKIE" | "TELEPHONY" | "DEFENCE" | "VOICE_NC" | "WIND" | "CUSTOM";
export type ChannelScope = "public" | "private";

export interface ChannelItem {
  name: string;
  code: string;
}

export interface RosterItem {
  peerId: string;
  callsign: string;
  role: "HOST" | "UNIT";
  muted: boolean;
  mutedByHost: boolean;
}

export interface PeerCardView {
  peerId: string;
  callsign: string;
  role: string;
  connected: boolean;
  mutedByHost: boolean;
  selfMuted: boolean;
  canVoiceSelect: boolean;
}

export interface DiscoveredRide {
  hostId: string;
  callsign: string;
  rideCode: string;
  lastSeen: number;
  source?: "LAN_UDP" | "LAN_WS" | "PEERJS" | "LOCAL";
  lanIp?: string;
  wsPort?: number;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  text: string;
  isPrivate: boolean;
  isMe: boolean;
  isQuickCard: boolean;
}

export interface AlertItem {
  id: string;
  message: string;
  isError: boolean;
  time: string;
}

export interface IncomingCallRing {
  fromPeerId: string;
  fromCallsign: string;
  rideCode: string;
  ts: number;
}

export interface SignalEnvelope {
  type: string;
  from?: string;
  to?: string;
  callsign?: string;
  rideCode?: string;
  msgId?: string;
  ts?: number;
  sdp?: string;
  candidate?: RTCIceCandidateInit;
  muted?: boolean;
  roster?: RosterItem[];
  reason?: string;
  text?: string;
  isCard?: boolean;
  lanIp?: string;
  wsPort?: number;
  [key: string]: unknown;
}

export interface DspState {
  scope: DspScope;
  preset: DspPreset;
  hpf: number;
  lpf: number;
  noise: number;
  gate: number;
  voiceNc: boolean;
  echoGuard: boolean;
  comp: boolean;
  squelchTail: boolean;
}
