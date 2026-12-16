# BikeTalk — Tactical P2P Motorcycle & Helmet Intercom PWA

Offline-first, peer-to-peer WebRTC voice intercom and quick-card radio built for riders on local Wi-Fi, mobile hotspots, and helmet Bluetooth headsets.

Live Web App (GitHub Pages): `https://pdvrgaming.github.io/biketalkie/`

## Features

- **App-Like Mobile Layout & Bottom Bar**: Viewport-locked single-screen radio shell with 4 tabs (`RADIO`, `SQUAD`, `CHAT`, `AUDIO`) and zero scrolling needed to transmit.
- **4 Design Skins**: Switch anytime between **Tactical**, **Daylight** (high-contrast bright theme for sunlight), **Crimson**, and **Cyber Volt**.
- **Immediate Host Speaking UI**: Tapping `HOST TX` opens the full transmit pad (`CONTINUOUS` or `PTT HOLD`), voice target selector, and live squad roster right away, with QR pairing cleanly tucked into the `SQUAD` tab.
- **Online + Zero-Internet Offline Pairing**:
  - **Hotspot / Wi-Fi with Internet**: Join via 4-digit code or `?join=XXXX` QR link with auto-reconnecting signaling and non-expiring STUN/LAN ICE.
  - **Zero Internet (Camera QR-to-QR Pair)**: Built-in offline camera QR handshake (`BTZ1:` compressed SDP) works directly over local Wi-Fi/Hotspot with zero internet and zero server.
  - **Optional LAN Server (`server.js`)**: Zero-dependency Node server for automatic `SCAN RX` host discovery on local Wi-Fi without internet.
- **Multi-Rider Mesh & Moderation**: All riders hear each other, plus Host `MUTE` / `WARN` (with flashing screen alert) / `KICK`, individual voice targeting, and Group/DM Quick Cards (`PULL OVER`, `FUEL LOW`, `HAZARD`, `WAIT UP`, `SLOW DOWN`, `ALL GOOD`).
- **Audio DSP & Echo Guard**: WebRTC echo cancellation + smart `ECHO GUARD` speaker ducking + optional `RADIO FX: VHF` bandpass/compressor/squelch tail.
- **Installable PWA**: Network-First Service Worker auto-updates when online and runs offline from cache.
