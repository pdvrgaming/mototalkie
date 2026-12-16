import React, { useEffect, useRef, useState } from "react";

interface QrScannerViewProps {
  active: boolean;
  promptText: string;
  onDecoded: (raw: string) => void;
  onStop: () => void;
  onError: (msg: string) => void;
}

export const QrScannerView: React.FC<QrScannerViewProps> = ({
  active,
  promptText,
  onDecoded,
  onStop,
  onError
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [scanLabel, setScanLabel] = useState(promptText);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const cleanup = () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError("CAMERA NEEDS HTTPS OR NATIVE PERMISSION — USE KEY FALLBACK");
        onStop();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        setScanLabel("SCANNING CAMERA...");
        await videoEl.play();

        let detector: InstanceType<NonNullable<Window["BarcodeDetector"]>> | null = null;
        if (window.BarcodeDetector) {
          try {
            const formats =
              typeof window.BarcodeDetector.getSupportedFormats === "function"
                ? await window.BarcodeDetector.getSupportedFormats()
                : ["qr_code"];
            if (formats.includes("qr_code")) {
              detector = new window.BarcodeDetector({ formats: ["qr_code"] });
            }
          } catch {
            detector = null;
          }
        }

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        let frameCount = 0;
        let handled = false;

        const finish = (rawVal: string) => {
          if (handled || cancelled) return;
          handled = true;
          cleanup();
          onDecoded(rawVal);
        };

        const tick = async () => {
          if (cancelled || handled || !videoRef.current) return;
          const v = videoRef.current;
          if (v.readyState >= 2 && v.videoWidth > 0) {
            frameCount++;
            let triedNative = false;
            if (detector && frameCount % 2 === 0) {
              try {
                triedNative = true;
                const codes = await detector.detect(v);
                if (codes?.length && codes[0].rawValue) return finish(codes[0].rawValue);
              } catch {
                detector = null;
              }
            }
            if ((!triedNative || !detector) && window.jsQR && ctx) {
              try {
                const maxDim = 720;
                const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
                const w = Math.max(240, Math.round(v.videoWidth * scale));
                const h = Math.max(240, Math.round(v.videoHeight * scale));
                canvas.width = w;
                canvas.height = h;
                ctx.drawImage(v, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const code = window.jsQR(img.data, img.width, img.height, {
                  inversionAttempts: "attemptBoth"
                });
                if (code?.data) return finish(code.data);
              } catch {}
            }
          }
          if (!cancelled && !handled) {
            rafId = requestAnimationFrame(tick);
          }
        };

        rafId = requestAnimationFrame(tick);
      } catch {
        onError("CAMERA DENIED — USE KEY FALLBACK");
        onStop();
      }
    })();

    return cleanup;
  }, [active, onDecoded, onError, onStop]);

  if (!active) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <video ref={videoRef} className="scanner-video" autoPlay playsInline muted />
      <div className="mono" style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-text)", textAlign: "center" }}>
        {scanLabel}
      </div>
      <button type="button" className="mini-btn mono" onClick={onStop}>
        STOP CAMERA
      </button>
    </div>
  );
};
