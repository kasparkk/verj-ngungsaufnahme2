import { useState, useRef, useEffect } from "react";
import { farben } from "../konfiguration.js";
import { useT } from "../sprache.js";
import { bluetoothMoeglich, starteTest } from "../bluetooth.js";

/* Geraetetest in den Einstellungen: verbinden, am Geraet messen, Bericht
   teilen. Der Bericht geht an Claude, der daraus den Empfang baut.
   Das Protokollfenster hat eine feste Hoehe, damit nichts springt, wenn
   Zeilen dazukommen. */
export default function BluetoothTest() {
  const t = useT();
  const [offen, setOffen] = useState(false);
  const [zeilen, setZeilen] = useState([]);
  const [verbunden, setVerbunden] = useState(false);
  const [meldung, setMeldung] = useState("");
  const trennen = useRef(null);
  const fenster = useRef(null);

  useEffect(() => () => trennen.current?.(), []);
  useEffect(() => {
    if (fenster.current) fenster.current.scrollTop = fenster.current.scrollHeight;
  }, [zeilen]);

  const log = (z) => setZeilen((a) => [...a, z]);

  const verbinden = async () => {
    if (verbunden) {
      trennen.current?.();
      trennen.current = null;
      setVerbunden(false);
      return;
    }
    setMeldung("");
    try {
      trennen.current = await starteTest(log);
      setVerbunden(true);
    } catch (e) {
      if (e?.name !== "NotFoundError") log(`Fehler: ${e?.name || ""} ${e?.message || e}`);
    }
  };

  const teilen = async () => {
    const bericht = [`Bluetooth-Test ${new Date().toISOString()}`, navigator.userAgent, ...zeilen].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "Bluetooth-Test", text: bericht });
      else {
        await navigator.clipboard.writeText(bericht);
        setMeldung(t("Bericht kopiert."));
      }
    } catch {
      /* Teilen abgebrochen - nichts zu tun. */
    }
  };

  const knopf = {
    background: "transparent",
    border: `1px solid ${farben.line}`,
    color: farben.text,
    borderRadius: 10,
    padding: "10px 16px",
    fontSize: 13,
    cursor: "pointer",
  };

  if (!offen)
    return (
      <div style={{ paddingTop: 6 }}>
        <button onClick={() => setOffen(true)} style={knopf}>
          {t("Bluetooth-Gerät testen (Vertex, GNSS) …")}
        </button>
      </div>
    );

  return (
    <div style={{ paddingTop: 6 }}>
      <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.4, marginBottom: 8 }}>
        {bluetoothMoeglich()
          ? t("Gerät einschalten und Bluetooth am Gerät aktivieren, verbinden, dann am Gerät messen. Den Bericht anschließend teilen.")
          : t("Dieser Browser kann kein Bluetooth. Nötig ist Chrome auf Android.")}
      </div>
      <div
        ref={fenster}
        style={{
          height: 160, overflowY: "auto", border: `1px solid ${farben.line}`, borderRadius: 10,
          padding: 8, fontFamily: "monospace", fontSize: 10, lineHeight: 1.45,
          color: farben.text, whiteSpace: "pre-wrap", wordBreak: "break-all",
        }}
      >
        {zeilen.length ? zeilen.join("\n") : "…"}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
        <button onClick={verbinden} disabled={!bluetoothMoeglich()} style={knopf}>
          {verbunden ? t("Trennen") : t("Verbinden")}
        </button>
        <button onClick={teilen} disabled={!zeilen.length} style={knopf}>
          {t("Bericht teilen")}
        </button>
        <span style={{ fontSize: 11, color: farben.muted, minWidth: 0 }}>{meldung}</span>
      </div>
    </div>
  );
}
