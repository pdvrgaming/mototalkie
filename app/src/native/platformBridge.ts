import { Capacitor, registerPlugin } from "@capacitor/core";
import { ScreenOrientation } from "@capacitor/screen-orientation";
import type { SignalEnvelope } from "../types/radio";

export type PlatformKind = "windows" | "android" | "ios" | "web";

interface LanRadioPlugin {
  startService(options: {
    mode: string;
    callsign: string;
    peerId: string;
    rideCode: string;
    udpPort: number;
    wsPort: number;
  }): Promise<{ started: boolean; lanIp?: string; wsPort?: number }>;
  stopService(): Promise<void>;
  sendPacket(options: { json: string }): Promise<void>;
  sendNotification(options: {
    kind: "CALL" | "WARN" | "ALERT" | "CHAT";
    title: string;
    body: string;
    callsign?: string;
    rideCode?: string;
  }): Promise<void>;
  getNetworkInfo(): Promise<{ lanIp: string; isWifiOrHotspot: boolean }>;
  isPushConfigured(): Promise<{ configured: boolean }>;
  addListener(
    eventName: "lanPacket" | "callAction",
    listenerFunc: (data: { json?: string; action?: string; rideCode?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const LanRadioNative = registerPlugin<LanRadioPlugin>("LanRadio");

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

export function detectPlatform(): PlatformKind {
  if (isTauriDesktop()) return "windows";
  if (Capacitor.isNativePlatform()) {
    const p = Capacitor.getPlatform();
    if (p === "android") return "android";
    if (p === "ios") return "ios";
  }
  return "web";
}

export function applyPlatformAttributes(): PlatformKind {
  const platform = detectPlatform();
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute(
      "data-platform",
      platform === "windows" ? "desktop" : platform
    );
  }
  return platform;
}

/**
 * Locks portrait orientation across Android, iOS, and Web browsers.
 * Windows desktop is locked via Tauri window dimensions (440x840, non-resizable).
 */
export async function lockPortraitOrientation(): Promise<void> {
  const platform = detectPlatform();
  if (platform === "android" || platform === "ios") {
    try {
      await ScreenOrientation.lock({ orientation: "portrait" });
    } catch {
      // Native manifest / Info.plist enforces portrait as fallback
    }
    return;
  }
  if (platform === "web" && typeof screen !== "undefined" && "orientation" in screen) {
    try {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      if (typeof ori.lock === "function") {
        await ori.lock("portrait");
      }
    } catch {
      // Browsers require fullscreen/standalone for JS lock; CSS portrait guard covers landscape fallback
    }
  }
}

export async function enforceWalkieWindowSize(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    const { getCurrentWindow, currentMonitor, LogicalSize } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    await win.setFullscreen(false);
    await win.setMaximizable(false);
    let targetHeight = 700;
    try {
      const monitor = await currentMonitor();
      if (monitor) {
        const logicalWorkHeight = monitor.workArea.size.height / (monitor.scaleFactor || 1);
        targetHeight = Math.min(700, Math.max(560, Math.floor(logicalWorkHeight - 52)));
      }
    } catch {}
    await win.setSize(new LogicalSize(420, targetHeight));
    await win.center();
  } catch {
    // Tauri config also enforces compact walkie-talkie window
  }
}

export async function isNativePushConfigured(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await LanRadioNative.isPushConfigured();
    return Boolean(res?.configured);
  } catch {
    return false;
  }
}

export interface LanBridgeHandle {
  active: boolean;
  lanIp: string;
  wsPort: number;
  start: (opts: {
    mode: string;
    callsign: string;
    peerId: string;
    rideCode: string;
  }) => Promise<{ lanIp: string; wsPort: number }>;
  stop: () => Promise<void>;
  send: (packet: SignalEnvelope) => Promise<boolean>;
  notifyNative: (opts: {
    kind: "CALL" | "WARN" | "ALERT" | "CHAT";
    title: string;
    body: string;
    callsign?: string;
    rideCode?: string;
  }) => Promise<boolean>;
}

export const UDP_LAN_PORT = 45821;
export const EMBEDDED_WS_PORT = 8080;
const UDP_SAFE_CHUNK_CHARS = 780;

export function splitUdpPacketChunks(packet: SignalEnvelope): string[] {
  const fullJson = JSON.stringify(packet);
  if (fullJson.length <= UDP_SAFE_CHUNK_CHARS + 120) {
    return [fullJson];
  }
  const chunkId = `${packet.from || "MT"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const total = Math.ceil(fullJson.length / UDP_SAFE_CHUNK_CHARS);
  const out: string[] = [];
  for (let idx = 0; idx < total; idx++) {
    const data = fullJson.slice(idx * UDP_SAFE_CHUNK_CHARS, (idx + 1) * UDP_SAFE_CHUNK_CHARS);
    out.push(
      JSON.stringify({
        type: "MT_CHUNK",
        from: packet.from,
        to: packet.to,
        msgId: `${chunkId}:${idx}`,
        chunkId,
        idx,
        total,
        data
      })
    );
  }
  return out;
}

export function createLanChunkReassembler(onComplete: (pkt: SignalEnvelope) => void) {
  const pending = new Map<string, { parts: Array<string | undefined>; total: number; ts: number }>();
  return (rawOrObj: string | Record<string, unknown>) => {
    try {
      const parsed =
        typeof rawOrObj === "string"
          ? (JSON.parse(rawOrObj) as Record<string, unknown>)
          : rawOrObj;
      if (!parsed || typeof parsed !== "object") return;
      if (parsed.type === "MT_CHUNK" && typeof parsed.chunkId === "string") {
        const chunkId = parsed.chunkId;
        const idx = Number(parsed.idx);
        const total = Number(parsed.total);
        const data = String(parsed.data || "");
        if (!Number.isInteger(idx) || !Number.isInteger(total) || total < 1 || idx < 0 || idx >= total) {
          return;
        }
        const now = Date.now();
        for (const [k, v] of pending.entries()) {
          if (now - v.ts > 8000) pending.delete(k);
        }
        let slot = pending.get(chunkId);
        if (!slot) {
          slot = { parts: new Array<string | undefined>(total), total, ts: now };
          pending.set(chunkId, slot);
        }
        slot.parts[idx] = data;
        let count = 0;
        for (let i = 0; i < total; i++) {
          if (slot.parts[i] !== undefined) count++;
        }
        if (count === total) {
          pending.delete(chunkId);
          const full = JSON.parse(slot.parts.join("")) as SignalEnvelope;
          onComplete(full);
        }
        return;
      }
      onComplete(parsed as SignalEnvelope);
    } catch {}
  };
}

export function createNativeLanBridge(
  onPacket: (msg: SignalEnvelope) => void,
  onCallAction?: (action: string, rideCode?: string) => void
): LanBridgeHandle {
  let active = false;
  let lanIp = "";
  let wsPort = EMBEDDED_WS_PORT;
  let unlistenTauri: (() => void) | null = null;
  let unlistenCapPacket: { remove: () => Promise<void> } | null = null;
  let unlistenCapAction: { remove: () => Promise<void> } | null = null;
  const decodePacket = createLanChunkReassembler(onPacket);

  return {
    get active() {
      return active;
    },
    get lanIp() {
      return lanIp;
    },
    get wsPort() {
      return wsPort;
    },
    async start(opts) {
      const platform = detectPlatform();
      if (platform === "windows") {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          const { listen } = await import("@tauri-apps/api/event");
          if (!unlistenTauri) {
            unlistenTauri = await listen<string>("lan-packet", (event) => {
              decodePacket(event.payload);
            });
          }
          const res = await invoke<{ lanIp: string; wsPort: number }>("start_lan_radio", {
            mode: opts.mode,
            callsign: opts.callsign,
            peerId: opts.peerId,
            rideCode: opts.rideCode
          });
          active = true;
          lanIp = res?.lanIp || "";
          wsPort = res?.wsPort || EMBEDDED_WS_PORT;
          return { lanIp, wsPort };
        } catch {
          return { lanIp: "", wsPort: EMBEDDED_WS_PORT };
        }
      }

      if (platform === "android" || platform === "ios") {
        try {
          if (!unlistenCapPacket) {
            unlistenCapPacket = await LanRadioNative.addListener("lanPacket", (ev) => {
              if (!ev?.json) return;
              decodePacket(ev.json);
            });
          }
          if (!unlistenCapAction && onCallAction) {
            unlistenCapAction = await LanRadioNative.addListener("callAction", (ev) => {
              if (ev?.action) onCallAction(ev.action, ev.rideCode);
            });
          }
          const res = await LanRadioNative.startService({
            mode: opts.mode,
            callsign: opts.callsign,
            peerId: opts.peerId,
            rideCode: opts.rideCode,
            udpPort: UDP_LAN_PORT,
            wsPort: EMBEDDED_WS_PORT
          });
          active = Boolean(res?.started);
          lanIp = res?.lanIp || "";
          wsPort = res?.wsPort || EMBEDDED_WS_PORT;
          return { lanIp, wsPort };
        } catch {
          return { lanIp: "", wsPort: EMBEDDED_WS_PORT };
        }
      }

      return { lanIp: "", wsPort: EMBEDDED_WS_PORT };
    },

    async stop() {
      active = false;
      const platform = detectPlatform();
      if (platform === "windows") {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("stop_lan_radio");
        } catch {}
        if (unlistenTauri) {
          unlistenTauri();
          unlistenTauri = null;
        }
      } else if (platform === "android" || platform === "ios") {
        try {
          await LanRadioNative.stopService();
        } catch {}
        if (unlistenCapPacket) {
          await unlistenCapPacket.remove().catch(() => {});
          unlistenCapPacket = null;
        }
        if (unlistenCapAction) {
          await unlistenCapAction.remove().catch(() => {});
          unlistenCapAction = null;
        }
      }
    },

    async send(packet) {
      const platform = detectPlatform();
      const frames = splitUdpPacketChunks(packet);
      if (platform === "windows") {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          for (const json of frames) {
            await invoke("send_lan_packet", { json });
          }
          return true;
        } catch {
          return false;
        }
      }
      if (platform === "android" || platform === "ios") {
        try {
          for (const json of frames) {
            await LanRadioNative.sendPacket({ json });
          }
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },

    async notifyNative(opts) {
      const platform = detectPlatform();
      if (platform === "windows") {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("show_windows_notification", {
            title: opts.title,
            body: opts.body,
            kind: opts.kind
          });
          return true;
        } catch {
          return false;
        }
      }
      if (platform === "android" || platform === "ios") {
        try {
          await LanRadioNative.sendNotification(opts);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  };
}
