# Moto Talkie — Cross-Platform Motorcycle Walkie-Talkie

**Ride Together. Talk Together.** Moto Talkie is a zero-cloud-dependency, cross-platform group intercom built for **Windows (Desktop EXE)**, **Android (APK)**, and **Web / iOS (PWA & GitHub Pages)**.

Works seamlessly **with Internet**, **on local Wi-Fi / Mobile Hotspot without Internet**, and **Android-to-Android Nearby (Wi-Fi Direct + DNS-SD) without a router or hotspot**.

---

## Live Web PWA
Open directly from GitHub Pages in Chrome, Safari, or Edge, or add to your phone's Home Screen:
- Installs for offline launch via `sw.js` (`mototalkie-pwa-v11`) and `manifest.webmanifest`.

---

## Connectivity Modes

| Mode | Supported Platforms | How It Links |
| :--- | :--- | :--- |
| **Internet / Cloud Mesh** | Windows EXE, Android APK, iOS/Web PWA | 4-digit ride codes via PeerJS + WebRTC Opus + DataChannels |
| **Wi-Fi / Hotspot (Zero Internet)** | Windows ↔ Windows, Windows ↔ Android, Android ↔ Android, PWA | UDP `45821` + active `/24` TCP subnet probe (`45822` Windows / `8080` & `8443` Android/Node) + WebRTC `iceServers: []` + automatic 16 kHz TCP `WS_VOICE` relay |
| **Android Nearby (Zero Internet & Zero Hotspot)** | Android ↔ Android | Native AOSP `WifiP2pManager` Wi-Fi Direct group + `NsdManager` (`_mototalkie._tcp`) service discovery |
| **Offline Browser HTTPS Pairing** | Android Host → Any Browser / iPhone | In-memory BouncyCastle X.509 self-signed `https://<LAN_IP>:8443` & `wss://<LAN_IP>:8443` serving built PWA assets directly from the Android APK |
| **Camera QR & BTZ1 Key Exchange** | All Platforms (Zero Servers) | Gzip-compact `BTZ1:` WebRTC SDP tokens via QR scan or copy/paste |

---

## Features & UI Highlights

- **Clean 5-Tab Console**:
  - **Ride**: Welcome splash (first-time CTA / returning loading bar), saved rider callsign, Host / Join cards, Screen 4 Ride Code lobby (`Copy Code`, `QR Code` popup, integrated `Connected Riders` count, side-by-side `Close` & `Open Intercom Console`), **OLED LCD** with integrated rider badge & 18-segment TX/RX telemetry bars, **CONTINUOUS** & **PTT HOLD** modes, quick **REC** toggle, and **End Ride**.
  - **11 Real-Time Character Voice Effects**: 6 rapid-toggle side orbs on the Ride Console (`ROBOT`, `CHIPMUNK`, `MONSTER`, `ALIEN`, `WALKIE`, `GHOST`) plus 11 full voices in **Settings** (`TX`, `RX`, `TX+RX`) processed cleanly on the Web Audio graph without external AI lag.
  - **Crew**: Header CH badge with icon tools (`Copy`, `Share`, `QR Popup`), `Ring All`, `Voice: All`, live per-rider `MM:SS` connection timer badges, icon actions (`Voice Target`, `Direct Chat`, `Ring`, Host `Mute`/`Warn`/`Make Host`/`Kick`), and Rider `Request Host` control.
  - **Chat**: Custom themed recipient selector, 6 tactical riding Quick Cards (`PULL OVER`, `FUEL LOW`, `HAZARD`, `WAIT UP`, `SLOW DOWN`, `ALL GOOD`), and group/DM text chat.
  - **Alerts**: Real-time ride alerts & call logs with native OS/background notifications.
  - **Settings**: Saved Rider Name, Audio Hardware Mic/Speaker selection, 11 Voice Effects, Offline LAN & Background Service status, **Session Audio Recording** (auto-record + playback + `.webm` download), **Session Logs History** (`EXPORT JSON`), and Day/Night theme switch.
- **Host Continuity & Self-Healing Leave**: Host can explicitly **Pass Host & Leave** to the earliest joined rider so an active channel keeps running, or **Make Host** with explicit confirmation. Rooms stay open until the Host explicitly closes them, allowing out-of-range riders to automatically reconnect.

---

## Repository Structure

| Path | Description |
| :--- | :--- |
| `app/` | Unified TypeScript + React + Vite frontend (`crossplatform` source) |
| `app/src-tauri/` | Windows native Tauri + Rust backend (`UDP 45821`, non-blocking `TCP/WS 45822`, `/24` LAN probe, Windows notifications) |
| `app/android/` | Android Capacitor wrapper (`LanRadioService`, `WifiDirectNearbyHelper`, `SslCertUtil` HTTPS/WSS `8443`/`8080`, Foreground Radio & BT audio routing) |
| `server.js` | Zero-dependency HTTP/HTTPS + RFC 6455 WebSocket relay for standalone LAN browser hosting |
| `index.html`, `assets/`, `img/`, `vendor/` (`main` branch) | Built static PWA deployed directly on **GitHub Pages** |

---

## Build & Run Commands

### Frontend + Unit Tests
```bash
cd app
npm install
npm run build
npm test
```

### Local Offline LAN PWA Server (`Node.js`)
```bash
node server.js
# Optional HTTPS+WSS for mobile browsers: place cert.pem and key.pem next to server.js
```

### Windows Desktop EXE (`Tauri + Rust`)
```bash
cd app
npx tauri build --no-bundle
```

### Android APK (`Capacitor + Gradle`)
```bash
cd app
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```
