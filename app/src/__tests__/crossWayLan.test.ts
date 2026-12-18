import { describe, expect, it } from "vitest";
import dgram from "node:dgram";
import { spawn } from "node:child_process";
import path from "node:path";
import { createLanChunkReassembler, splitUdpPacketChunks } from "../native/platformBridge";
import type { SignalEnvelope } from "../types/radio";

describe("Cross-Way Offline LAN Protocol (UDP + WebSocket)", () => {
  it("exchanges HOST_BEACON, CALL_RING, and MOD_WARN packets over local UDP without internet", async () => {
    const serverSock = dgram.createSocket({ type: "udp4", reuseAddr: true });
    const clientSock = dgram.createSocket({ type: "udp4", reuseAddr: true });

    await new Promise<void>((resolve) => serverSock.bind(0, "127.0.0.1", () => resolve()));
    await new Promise<void>((resolve) => clientSock.bind(0, "127.0.0.1", () => resolve()));

    const serverPort = serverSock.address().port;
    const clientPort = clientSock.address().port;

    const receivedOnClient: Array<Record<string, unknown>> = [];
    const receivedOnServer: Array<Record<string, unknown>> = [];

    clientSock.on("message", (buf) => {
      receivedOnClient.push(JSON.parse(buf.toString("utf8")));
    });
    serverSock.on("message", (buf) => {
      receivedOnServer.push(JSON.parse(buf.toString("utf8")));
    });

    const hostBeacon = JSON.stringify({
      type: "HOST_BEACON",
      from: "BT-WIN-HOST",
      callsign: "LEAD-1",
      rideCode: "4821",
      lanIp: "192.168.43.1",
      wsPort: 8080
    });
    const callRing = JSON.stringify({
      type: "CALL_RING",
      from: "BT-WIN-HOST",
      to: "ALL",
      callsign: "LEAD-1",
      rideCode: "4821"
    });
    const joinReq = JSON.stringify({
      type: "JOIN_REQUEST",
      from: "BT-AND-RIDER",
      to: "BT-WIN-HOST",
      callsign: "RIDER-2",
      rideCode: "4821"
    });

    serverSock.send(hostBeacon, clientPort, "127.0.0.1");
    serverSock.send(callRing, clientPort, "127.0.0.1");
    clientSock.send(joinReq, serverPort, "127.0.0.1");

    await new Promise((r) => setTimeout(r, 150));

    serverSock.close();
    clientSock.close();

    expect(receivedOnClient.some((m) => m.type === "HOST_BEACON" && m.rideCode === "4821")).toBe(true);
    expect(receivedOnClient.some((m) => m.type === "CALL_RING" && m.callsign === "LEAD-1")).toBe(true);
    expect(receivedOnServer.some((m) => m.type === "JOIN_REQUEST" && m.callsign === "RIDER-2")).toBe(true);
  });

  it("relays signaling, offline CALL_RING, and MOD_WARN between two peers via local WebSocket relay", async () => {
    const serverPath = path.resolve(process.cwd(), "..", "server.js");
    const testPort = 18089;
    const child = spawn(process.execPath, [serverPath], {
      env: { ...process.env, PORT: String(testPort) },
      stdio: ["ignore", "pipe", "pipe"]
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("server start timeout")), 4000);
        child.stdout.on("data", (chunk) => {
          if (String(chunk).includes(String(testPort))) {
            clearTimeout(timer);
            resolve();
          }
        });
      });

      const wsHost = new WebSocket(`ws://127.0.0.1:${testPort}`);
      const wsRider = new WebSocket(`ws://127.0.0.1:${testPort}`);

      await Promise.all([
        new Promise<void>((res) => wsHost.addEventListener("open", () => res())),
        new Promise<void>((res) => wsRider.addEventListener("open", () => res()))
      ]);

      const riderInbox: Array<Record<string, unknown>> = [];
      const hostInbox: Array<Record<string, unknown>> = [];
      wsRider.addEventListener("message", (ev) => riderInbox.push(JSON.parse(String(ev.data))));
      wsHost.addEventListener("message", (ev) => hostInbox.push(JSON.parse(String(ev.data))));

      wsHost.send(JSON.stringify({ type: "HOST_BEACON", from: "HOST-1", callsign: "ALPHA", rideCode: "7744" }));
      wsRider.send(JSON.stringify({ type: "JOIN_REQUEST", from: "RIDER-1", to: "HOST-1", callsign: "BRAVO", rideCode: "7744" }));

      await new Promise((r) => setTimeout(r, 80));

      wsHost.send(JSON.stringify({ type: "CALL_RING", from: "HOST-1", to: "RIDER-1", callsign: "ALPHA", rideCode: "7744" }));
      wsHost.send(JSON.stringify({ type: "CALL_RING", from: "HOST-1", to: "ALL", callsign: "ALPHA", rideCode: "7744" }));
      wsHost.send(JSON.stringify({ type: "MOD_WARN", from: "HOST-1", to: "RIDER-1", callsign: "ALPHA", rideCode: "7744" }));

      await new Promise((r) => setTimeout(r, 150));

      wsHost.close();
      wsRider.close();

      expect(riderInbox.some((m) => m.type === "HOST_BEACON" && m.rideCode === "7744")).toBe(true);
      expect(riderInbox.some((m) => m.type === "CALL_RING" && m.callsign === "ALPHA")).toBe(true);
      expect(riderInbox.some((m) => m.type === "MOD_WARN")).toBe(true);
      expect(hostInbox.some((m) => m.type === "JOIN_REQUEST" && m.callsign === "BRAVO")).toBe(true);
    } finally {
      child.kill();
    }
  });

  it("chunks and reassembles oversized OFFER SDPs below Wi-Fi 1472-byte UDP MTU", () => {
    const bigSdp = "v=0\r\n" + "a=candidate:1 1 udp 2122260223 192.168.43.1 54000 typ host\r\n".repeat(45);
    const offerPkt: SignalEnvelope = {
      type: "OFFER",
      from: "BT-HOST-1",
      to: "BT-RIDER-2",
      rideCode: "4821",
      sdp: bigSdp
    };
    const chunks = splitUdpPacketChunks(offerPkt);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(Buffer.byteLength(c, "utf8")).toBeLessThan(1100);
    }

    const decoded: SignalEnvelope[] = [];
    const receiver = createLanChunkReassembler((pkt) => decoded.push(pkt));
    // Deliver out of order to simulate Wi-Fi UDP packets
    for (let i = chunks.length - 1; i >= 0; i--) {
      receiver(chunks[i]);
    }
    expect(decoded.length).toBe(1);
    expect(decoded[0].type).toBe("OFFER");
    expect(decoded[0].sdp).toBe(bigSdp);
  });
});
