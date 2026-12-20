import { useEffect, useState } from "react";
import { useT } from "../sprache.js";

/* Hinweis "als App installieren".

   Installiert startet die App ohne Browserleiste und, wichtiger, das iPhone
   loescht ihre Daten nicht: Safari raeumt den Speicher von Seiten, die einige
   Tage nicht benutzt wurden. Erscheint nur, wenn der Browser installieren
   kann (Android-Chrome) oder es ein iPhone/iPad ist, und nach dem X nie
   wieder. In der Android-APK und in der installierten App bleibt er weg.
   Er schwebt ueber dem Inhalt, damit beim Erscheinen nichts springt. */

const WEG = "app:install-hinweis-weg";
let gemerkterPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  gemerkterPrompt = e;
  window.dispatchEvent(new Event("app:installierbar"));
});

const istInstalliert = () =>
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const istApple = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export default function InstallHinweis() {
  const t = useT();
  const [prompt, setPrompt] = useState(gemerkterPrompt);
  const [weg, setWeg] = useState(() => {
    try {
      return localStorage.getItem(WEG) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const neu = () => setPrompt(gemerkterPrompt);
    window.addEventListener("app:installierbar", neu);
    return () => window.removeEventListener("app:installierbar", neu);
  }, []);

  if (weg || istInstalliert() || (!prompt && !istApple())) return null;

  const schliessen = () => {
    try {
      localStorage.setItem(WEG, "1");
    } catch {
      /* dann kommt er beim naechsten Start wieder - harmlos */
    }
    setWeg(true);
  };
  const installieren = async () => {
    prompt.prompt();
    await prompt.userChoice;
    gemerkterPrompt = null;
    schliessen();
  };

  const knopf = {
    minHeight: 44,
    padding: "0 14px",
    border: "none",
    borderRadius: 10,
    background: "#ffffff",
    color: "#1f2937",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
  };

  return (
    <div
      className="no-print"
      role="status"
      style={{
        position: "fixed",
        left: "50%",
        bottom: "max(12px, env(safe-area-inset-bottom))",
        transform: "translateX(-50%)",
        width: "min(540px, calc(100vw - 24px))",
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 6px 8px 14px",
        borderRadius: 14,
        background: "#1f2937",
        color: "#ffffff",
        fontSize: 14,
        lineHeight: 1.35,
        boxShadow: "0 6px 20px rgba(0,0,0,.25)",
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        {prompt
          ? t("Als App installieren? Startet dann ohne Browserleiste.")
          : t("Teilen-Symbol > „Zum Home-Bildschirm“: dann löscht das iPhone die Daten nicht.")}
      </span>
      {prompt && (
        <button onClick={installieren} style={knopf}>
          {t("Installieren")}
        </button>
      )}
      <button
        onClick={schliessen}
        aria-label={t("Hinweis schließen")}
        style={{ ...knopf, background: "transparent", color: "#ffffff", minWidth: 44, padding: 0, fontSize: 18 }}
      >
        ✕
      </button>
    </div>
  );
}
