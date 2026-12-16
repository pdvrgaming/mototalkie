import { describe, expect, it } from "vitest";
import {
  DSP_CURVES,
  DSP_PRESETS,
  isDspGraphActive,
  pickCurveForPreset,
  shouldApplyDspTo
} from "../engine/dsp";
import {
  compactSdpForQr,
  decodeSdpToken,
  encodeSdpToken,
  tuneSdpForOpusVoice
} from "../engine/qr";
import {
  EMBEDDED_WS_PORT,
  UDP_LAN_PORT,
  createNativeLanBridge,
  detectPlatform
} from "../native/platformBridge";
import type { DspState, SignalEnvelope } from "../types/radio";

describe("DSP Engine", () => {
  const baseDsp: DspState = {
    scope: "BOTH",
    preset: "BYPASS",
    hpf: 80,
    lpf: 8000,
    noise: 0,
    gate: 0,
    voiceNc: false,
    echoGuard: true,
    comp: false,
    squelchTail: false
  };

  it("bypasses graph when clean defaults are active", () => {
    expect(isDspGraphActive(baseDsp)).toBe(false);
    expect(shouldApplyDspTo(baseDsp, "TX")).toBe(false);
    expect(shouldApplyDspTo(baseDsp, "RX")).toBe(false);
  });

  it("activates TX/RX selectively based on dspScope", () => {
    const walkieTx: DspState = { ...baseDsp, preset: "WALKIE", scope: "TX" };
    expect(isDspGraphActive(walkieTx)).toBe(true);
    expect(shouldApplyDspTo(walkieTx, "TX")).toBe(true);
    expect(shouldApplyDspTo(walkieTx, "RX")).toBe(false);
    expect(pickCurveForPreset("WALKIE")).toBe(DSP_CURVES.walkie);
    expect(pickCurveForPreset("DEFENCE")).toBe(DSP_CURVES.defence);
    expect(DSP_PRESETS.WIND.nc).toBe(true);
  });
});

describe("WebRTC SDP Tuning & Offline QR Compaction", () => {
  const sampleSdp = [
    "v=0",
    "o=- 123 2 IN IP4 127.0.0.1",
    "s=-",
    "t=0 0",
    "m=audio 9 UDP/TLS/RTP/SAVPF 111 103 9",
    "a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level",
    "a=rtpmap:111 opus/48000/2",
    "a=fmtp:111 minptime=10;useinbandfec=1",
    "a=rtpmap:103 ISAC/16000",
    "a=rtpmap:9 G722/8000",
    "a=candidate:1 1 udp 2122260223 192.168.43.1 54000 typ host",
    "a=candidate:2 1 tcp 1518280447 192.168.43.1 9 typ host tcptype active"
  ].join("\r\n");

  it("prioritizes Opus 48kHz with FEC and DTX disabled", () => {
    const tuned = tuneSdpForOpusVoice(sampleSdp);
    expect(tuned).toContain("m=audio 9 UDP/TLS/RTP/SAVPF 111 103 9");
    expect(tuned).toContain("a=fmtp:111 minptime=10;useinbandfec=1;usedtx=0;maxaveragebitrate=32000");
  });

  it("compacts SDP for QR by stripping non-Opus codecs, extmaps, and prioritizing IPv4 UDP hosts", () => {
    const compacted = compactSdpForQr(sampleSdp);
    expect(compacted).not.toContain("ISAC/16000");
    expect(compacted).not.toContain("a=extmap:");
    expect(compacted).not.toContain("tcptype active");
    expect(compacted).toContain("192.168.43.1");
  });

  it("round-trips BTZ1 gzipped offline pairing tokens", async () => {
    const token = await encodeSdpToken(
      { type: "offer", sdp: sampleSdp },
      { peerId: "BT-TEST-1", callsign: "RIDER-1" }
    );
    expect(token.startsWith("BTZ1:") || token.startsWith("{")).toBe(true);
    const decoded = await decodeSdpToken(token);
    expect(decoded.type).toBe("offer");
    expect(decoded.peerId).toBe("BT-TEST-1");
    expect(decoded.callsign).toBe("RIDER-1");
  });
});

describe("Cross-Platform LAN Bridge & Constants", () => {
  it("uses matching cross-platform LAN ports across Windows, Android, and iOS", () => {
    expect(UDP_LAN_PORT).toBe(45821);
    expect(EMBEDDED_WS_PORT).toBe(8080);
    expect(detectPlatform()).toBe("web");
  });

  it("handles bridge lifecycle cleanly in headless/web environment", async () => {
    const packets: SignalEnvelope[] = [];
    const bridge = createNativeLanBridge((pkt) => packets.push(pkt));
    const started = await bridge.start({
      mode: "HOST",
      callsign: "RIDER-1",
      peerId: "BT-1",
      rideCode: "4821"
    });
    expect(started.wsPort).toBe(8080);
    await bridge.stop();
    expect(packets).toEqual([]);
  });
});
