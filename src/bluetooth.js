/* Bluetooth-Geraetetest: verbindet sich mit einem beliebigen Geraet
   (Bluetooth Low Energy) und schreibt auf, was es anbietet und was es
   schickt. Zweck: herausfinden, wie der Haglöf Vertex (oder ein GNSS-Stab)
   seine Messwerte sendet - Haglöf veroeffentlicht das Format nicht. Wer
   im Feld eine Messung ausloest, bekommt einen Bericht, aus dem sich der
   Empfang danach richtig bauen laesst.

   Grenze von Web Bluetooth: Der Browser zeigt nur Dienste, deren Kennung
   die Seite vorher nennt. Darum steht unten eine Liste der ueblichen
   "serielle Schnittstelle ueber BLE"-Dienste, die Messgeraete meist nutzen.
   Taucht im Bericht kein Datendienst auf, nutzt das Geraet einen eigenen -
   dann hilft die kostenlose App "nRF Connect", seine Kennung abzulesen. */

import { neuerLeser } from "./geraet.js";

export const DIENSTE = [
  "device_information",
  "battery_service",
  "6e400001-b5a3-f393-e0a9-e50e24dcca9e", // Nordic UART
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // Microchip/ISSC Transparent UART
  "0000ffe0-0000-1000-8000-00805f9b34fb", // HM-10 / TI serial
  "0000fff0-0000-1000-8000-00805f9b34fb", // diverse chinesische Module
  "0000fefb-0000-1000-8000-00805f9b34fb", // Telit/Stollmann Terminal I/O
  "2456e1b9-26e2-8f83-e744-f34f01e9d701", // u-blox SPS (GNSS-Empfaenger)
  "0000180f-0000-1000-8000-00805f9b34fb",
];

export const bluetoothMoeglich = () =>
  typeof navigator !== "undefined" && !!navigator.bluetooth;

const hex = (dv) =>
  Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
const text = (dv) =>
  Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength))
    .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "."))
    .join("");
const zeit = () => new Date().toLocaleTimeString("de-DE");

/* Startet den Test. log(zeile) wird fuer jede neue Berichtszeile gerufen.
   Rueckgabe: Promise auf trennen(). Muss aus einem Tipp heraus starten,
   sonst laesst der Browser die Geraeteauswahl nicht zu. */
export async function starteTest(log) {
  const geraet = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: DIENSTE,
  });
  log(`${zeit()} Gerät: ${geraet.name || "(ohne Namen)"} · id ${geraet.id}`);
  geraet.addEventListener("gattserverdisconnected", () => log(`${zeit()} Verbindung getrennt`));
  const server = await geraet.gatt.connect();
  log(`${zeit()} verbunden`);

  let dienste = [];
  try {
    dienste = await server.getPrimaryServices();
  } catch {
    log("Keiner der bekannten Dienste vorhanden → mit nRF Connect die Kennung ablesen.");
  }
  let horcht = 0;
  for (const d of dienste) {
    log(`Dienst ${d.uuid}`);
    let merkmale = [];
    try {
      merkmale = await d.getCharacteristics();
    } catch {
      continue;
    }
    for (const m of merkmale) {
      const p = m.properties;
      const art = ["read", "write", "writeWithoutResponse", "notify", "indicate"].filter((k) => p[k]);
      log(`  Merkmal ${m.uuid} [${art.join(", ")}]`);
      if (p.read) {
        try {
          const v = await m.readValue();
          log(`    Wert: "${text(v)}"  (${hex(v)})`);
        } catch {
          log("    Wert: nicht lesbar");
        }
      }
      if (p.notify || p.indicate) {
        try {
          await m.startNotifications();
          horcht++;
          const lies = neuerLeser();
          const dek = new TextDecoder();
          m.addEventListener("characteristicvaluechanged", (e) => {
            const v = e.target.value;
            log(`${zeit()} ← ${m.uuid.slice(0, 8)}: "${text(v)}"  (${hex(v)})`);
            for (const w of lies(dek.decode(v))) log(`   ✓ erkannt: ${JSON.stringify(w)}`);
          });
        } catch {
          log("    Abonnieren fehlgeschlagen");
        }
      }
    }
  }
  log(
    horcht
      ? `${zeit()} Hört auf ${horcht} Kanal/Kanäle. Jetzt am Gerät messen bzw. senden.`
      : `${zeit()} Kein Datenkanal gefunden → mit nRF Connect die Kennung ablesen.`,
  );
  return () => geraet.gatt.connected && geraet.gatt.disconnect();
}
