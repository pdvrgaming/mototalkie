declare global {
  interface Window {
    QRCode?: {
      new (
        el: HTMLElement,
        opts: {
          text: string;
          width: number;
          height: number;
          colorDark: string;
          colorLight: string;
          correctLevel: number;
        }
      ): unknown;
      CorrectLevel: { L: number; M: number; Q: number; H: number };
    };
    jsQR?: (
      data: Uint8ClampedArray,
      width: number,
      height: number,
      opts?: { inversionAttempts?: string }
    ) => { data?: string } | null;
    BarcodeDetector?: {
      new (opts: { formats: string[] }): {
        detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
      };
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

export function tuneSdpForOpusVoice(sdp: string): string {
  const lines = sdp.split("\r\n");
  let opusPt: string | null = null;
  let mAudioIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("m=audio ")) mAudioIdx = i;
    if (lines[i].startsWith("a=rtpmap:") && lines[i].toLowerCase().includes("opus/48000")) {
      opusPt = lines[i].slice(9).split(" ")[0];
    }
  }
  if (!opusPt) return sdp;
  if (mAudioIdx !== -1) {
    const parts = lines[mAudioIdx].split(" ");
    lines[mAudioIdx] = [
      ...parts.slice(0, 3),
      opusPt,
      ...parts.slice(3).filter((p) => p !== opusPt)
    ].join(" ");
  }
  const fmtpPrefix = `a=fmtp:${opusPt} `;
  const idx = lines.findIndex((l) => l.startsWith(fmtpPrefix));
  const tunedParams = "minptime=10;useinbandfec=1;usedtx=0;maxaveragebitrate=32000";
  if (idx !== -1) lines[idx] = `${fmtpPrefix}${tunedParams}`;
  else {
    const rtpIdx = lines.findIndex((l) => l.startsWith(`a=rtpmap:${opusPt} `));
    if (rtpIdx !== -1) lines.splice(rtpIdx + 1, 0, `${fmtpPrefix}${tunedParams}`);
  }
  return lines.join("\r\n");
}

export function compactSdpForQr(sdp: string): string {
  const lines = sdp.split("\r\n");
  let opusPt: string | null = null;
  for (const l of lines) {
    if (l.startsWith("a=rtpmap:") && l.toLowerCase().includes("opus/48000")) {
      opusPt = l.slice(9).split(" ")[0];
      break;
    }
  }
  if (!opusPt) return sdp;

  const rawCands = lines.filter((l) => l.startsWith("a=candidate:"));
  const ipv4UdpHosts = rawCands.filter((c) => {
    const p = c.split(" ");
    return p.length >= 8 && p[2].toLowerCase() === "udp" && p[7] === "host" && !p[4].includes(":");
  });
  ipv4UdpHosts.sort((a, b) => {
    const score = (line: string) => {
      const ip = line.split(" ")[4] || "";
      if (ip.startsWith("192.168.")) return 3;
      if (ip.startsWith("10.")) return 2;
      if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 2;
      return 0;
    };
    return score(b) - score(a);
  });
  const keptCands = new Set((ipv4UdpHosts.length ? ipv4UdpHosts : rawCands).slice(0, 4));

  const out: string[] = [];
  for (const l of lines) {
    if (l.startsWith("m=audio ")) {
      const p = l.split(" ");
      out.push([p[0], p[1], p[2], opusPt].join(" "));
      continue;
    }
    if (l.startsWith("a=rtpmap:") || l.startsWith("a=fmtp:") || l.startsWith("a=rtcp-fb:")) {
      if (l.split(":")[1].split(" ")[0] !== opusPt) continue;
    }
    if (l.startsWith("a=candidate:") && !keptCands.has(l)) continue;
    if (l.startsWith("a=extmap:")) continue;
    out.push(l);
  }
  return out.join("\r\n");
}

export async function encodeSdpToken(
  desc: RTCSessionDescriptionInit,
  meta: Record<string, unknown> = {}
): Promise<string> {
  const compacted = { type: desc.type, sdp: compactSdpForQr(desc.sdp || ""), ...meta };
  const json = JSON.stringify(compacted);
  if (typeof CompressionStream !== "undefined") {
    try {
      const bytes = new TextEncoder().encode(json);
      const cs = new CompressionStream("gzip");
      const writer = cs.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      const arr = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
      return "BTZ1:" + btoa(bin);
    } catch {}
  }
  return json;
}

export async function decodeSdpToken(
  raw: string
): Promise<{ type: RTCSdpType; sdp: string; peerId?: string; callsign?: string; rideCode?: string }> {
  const text = raw.trim();
  if (text.startsWith("BTZ1:") && typeof DecompressionStream !== "undefined") {
    const bin = atob(text.slice(5));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const ds = new DecompressionStream("gzip");
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    return JSON.parse(await new Response(ds.readable).text());
  }
  return JSON.parse(text);
}

export function renderQrInto(
  container: HTMLElement | null,
  text: string,
  size = 148,
  lowEC = false
): boolean {
  if (!container) return false;
  container.innerHTML = "";
  if (typeof window !== "undefined" && window.QRCode) {
    try {
      new window.QRCode(container, {
        text,
        width: size,
        height: size,
        colorDark: "#090b0e",
        colorLight: "#ffffff",
        correctLevel: lowEC ? window.QRCode.CorrectLevel.L : window.QRCode.CorrectLevel.M
      });
      return true;
    } catch {}
  }
  const fallback = document.createElement("div");
  fallback.className = "mono";
  fallback.style.cssText =
    "color:#090b0e;font-weight:800;font-size:12px;padding:12px;text-align:center;";
  fallback.textContent = "USE MANUAL KEY";
  container.appendChild(fallback);
  return false;
}
