import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";
import { detectPlatform, isNativePushConfigured, type LanBridgeHandle } from "./platformBridge";

let channelsReady = false;
let notifIdSeq = 100;

export type NotificationKind = "CALL" | "WARN" | "ALERT" | "CHAT";

export async function initNotificationSubsystem(): Promise<{
  localGranted: boolean;
  pushReady: boolean;
}> {
  const platform = detectPlatform();
  let localGranted = false;
  let pushReady = false;

  if (platform === "android" || platform === "ios") {
    try {
      const perm = await LocalNotifications.requestPermissions();
      localGranted = perm.display === "granted";
    } catch {
      localGranted = false;
    }

    if (platform === "android" && !channelsReady) {
      try {
        await LocalNotifications.createChannel({
          id: "mototalkie_calls",
          name: "Moto Talkie Incoming Calls",
          description: "High-priority offline Wi-Fi/Hotspot radio call rings",
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: "#10b981"
        });
        await LocalNotifications.createChannel({
          id: "mototalkie_alerts",
          name: "Moto Talkie Tactical Alerts",
          description: "Host warnings, hazard cards, and channel alerts",
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: "#ef4444"
        });
        await LocalNotifications.createChannel({
          id: "mototalkie_chat",
          name: "Moto Talkie Messages",
          description: "Group and direct rider messages",
          importance: 4,
          visibility: 1,
          vibration: true
        });
        channelsReady = true;
      } catch {
        // Native LanRadioService also creates channels directly
      }
    }

    // Online FCM/APNs push registration ONLY when Firebase/APNs is actually configured
    // (Calling PushNotifications.register() on Android without google-services.json crashes FirebaseApp!)
    if (typeof navigator !== "undefined" && navigator.onLine) {
      try {
        const configured = platform === "ios" ? true : await isNativePushConfigured();
        if (configured) {
          const pushPerm = await PushNotifications.checkPermissions();
          if (pushPerm.receive === "granted") {
            await PushNotifications.register();
            pushReady = true;
          }
        }
      } catch {
        pushReady = false;
      }
    }
  } else if (platform === "web" || platform === "windows") {
    if (typeof Notification !== "undefined") {
      if (Notification.permission === "granted") {
        localGranted = true;
      } else if (Notification.permission === "default") {
        try {
          const res = await Notification.requestPermission();
          localGranted = res === "granted";
        } catch {
          localGranted = false;
        }
      }
    }
  }

  return { localGranted, pushReady };
}

export async function requestOnlinePushOptIn(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== "undefined") {
      const res = await Notification.requestPermission().catch(() => "denied");
      return res === "granted";
    }
    return false;
  }
  try {
    if (detectPlatform() === "android") {
      const configured = await isNativePushConfigured();
      if (!configured) return false;
    }
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive === "granted") {
      await PushNotifications.register();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function dispatchAppNotification(
  lanBridge: LanBridgeHandle | null,
  opts: {
    kind: NotificationKind;
    title: string;
    body: string;
    callsign?: string;
    rideCode?: string;
    onlyWhenBackground?: boolean;
  }
): Promise<void> {
  const isBackground = typeof document !== "undefined" && document.visibilityState !== "visible";
  if (opts.onlyWhenBackground && !isBackground) return;

  // Prefer native plugin / Windows toast when running inside Capacitor or Tauri
  if (lanBridge) {
    const sentNative = await lanBridge.notifyNative({
      kind: opts.kind,
      title: opts.title,
      body: opts.body,
      callsign: opts.callsign,
      rideCode: opts.rideCode
    });
    if (sentNative) return;
  }

  const platform = detectPlatform();
  if (platform === "android" || platform === "ios") {
    try {
      const channelId =
        opts.kind === "CALL"
          ? "mototalkie_calls"
          : opts.kind === "CHAT"
          ? "mototalkie_chat"
          : "mototalkie_alerts";
      await LocalNotifications.schedule({
        notifications: [
          {
            id: ++notifIdSeq,
            title: opts.title,
            body: opts.body,
            channelId,
            schedule: { at: new Date(Date.now() + 50) },
            extra: { kind: opts.kind, rideCode: opts.rideCode || "" }
          }
        ]
      });
      return;
    } catch {
      // Fallback to Web Notification below
    }
  }

  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(opts.title, {
        body: opts.body,
        icon: "./icon-192.png",
        tag: `mototalkie-${opts.kind.toLowerCase()}`,
        requireInteraction: opts.kind === "CALL" || opts.kind === "WARN"
      });
    } catch {
      // Ignore if blocked in browser context
    }
  }
}
