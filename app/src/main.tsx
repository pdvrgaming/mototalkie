import React from "react";
import ReactDOM from "react-dom/client";
import "./styles/mototalkie.css";
import { App } from "./App";
import { detectPlatform } from "./native/platformBridge";

if (
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  detectPlatform() === "web" &&
  (window.location.protocol === "https:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
