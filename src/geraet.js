/* Messgeraete per Bluetooth (Haglöf Vertex, GNSS-Stab).

   Haglöf veroeffentlicht kein einheitliches Format, die Handbuecher nennen
   aber mehrere. Statt eines zu raten, laufen alle eingehenden Zeilen durch
   eine Kette von Lesern; der erste, der etwas erkennt, gewinnt:

     1. $PHGF,HVV,...  Vertex (Laser) Geo, NMEA: Horizontaldistanz, Azimut,
                       Neigung, Schraegdistanz, Hoehe
     2. $PHGF,TREE,... Haglöf-Baumdaten (Kluppe/Vertex)
     3. Fuenf-Zeilen-Block aus reinen Zahlen (Vertex Geo2 per BLE):
                       Zeile 4 = Distanz zum Transponder in cm (bzw. ft x 10),
                       Zeile 5 = Winkel in gon x 10
     4. $..GGA         NMEA-Position eines GNSS-Empfaengers
     5. Rueckfall      eine einzelne Kommazahl in der Zeile -> Distanz in m

   Ergebnisse: { typ: "distanz", m, gon? } oder
               { typ: "position", breite, laenge, genauigkeit, fix } */

import { DIENSTE } from "./bluetooth.js";

const zahl = (s) => {
  const n = parseFloat(String(s ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const inMeter = (wert, einheit) => (wert == null ? null : einheit === "F" ? wert * 0.3048 : wert);
const ohnePruefsumme = (z) => z.replace(/\*[0-9A-Fa-f]{0,2}\s*$/, "");

export function lesePhgf(zeile) {
  if (!zeile.startsWith("$PHGF,")) return null;
  const f = ohnePruefsumme(zeile).split(",");
  if (f[1] === "HVV") {
    const hd = inMeter(zahl(f[2]), f[3]);
    const az = zahl(f[4]);
    const sd = inMeter(zahl(f[8]), f[9]);
    const m = hd ?? sd;
    if (m == null) return null;
    return { typ: "distanz", m, ...(az != null && f[5] === "D" ? { gon: (az * 400) / 360 } : {}) };
  }
  return null; // TREE u. a. tragen keine Distanz zum Referenzbaum
}

export function leseGga(zeile) {
  const f = ohnePruefsumme(zeile).split(",");
  if (!/^\$..GGA$/.test(f[0])) return null;
  const fix = parseInt(f[6], 10);
  if (!fix) return null; // 0 = keine Position
  const grad = (s, stellen) => {
    if (!s) return null;
    const g = parseInt(s.slice(0, stellen), 10);
    const min = parseFloat(s.slice(stellen));
    return Number.isFinite(g) && Number.isFinite(min) ? g + min / 60 : null;
  };
  let breite = grad(f[2], 2);
  let laenge = grad(f[4], 3);
  if (breite == null || laenge == null) return null;
  if (f[3] === "S") breite = -breite;
  if (f[5] === "W") laenge = -laenge;
  /* GGA enthaelt keine Genauigkeit in Metern, nur die Art des Fixes und
     den HDOP. Grobe, eher vorsichtige Werte je Fix-Art. */
  const hdop = zahl(f[8]) ?? 2;
  const genauigkeit = { 4: 0.03, 5: 0.5, 2: 1.5 }[fix] ?? Math.max(2, hdop * 4);
  return { typ: "position", breite, laenge, genauigkeit, fix };
}

export function leseEinzelzahl(zeile) {
  const t = zeile.trim();
  if (!/^[^$]*$/.test(t)) return null;
  const treffer = t.match(/-?\d+(?:[.,]\d+)?/g);
  if (!treffer || treffer.length !== 1 || !/[.,]/.test(treffer[0])) return null;
  const m = zahl(treffer[0]);
  return m != null && m > 0 && m < 100 ? { typ: "distanz", m } : null;
}

/* Liest einen Datenstrom Zeile fuer Zeile. Merkt sich reine Zahlenzeilen,
   um den Fuenf-Zeilen-Block zu erkennen. */
export function neuerLeser() {
  let rest = "";
  let block = [];
  const zeileLesen = (roh) => {
    const z = roh.trim();
    if (!z) return null;
    if (/^\d{1,6}$/.test(z)) {
      block.push(parseInt(z, 10));
      if (block.length === 5) {
        const [, , , cm, gonX10] = block;
        block = [];
        if (cm > 0) return { typ: "distanz", m: cm / 100, ...(gonX10 > 0 ? { neigungGon: gonX10 / 10 } : {}) };
      }
      return null;
    }
    block = [];
    return lesePhgf(z) ?? leseGga(z) ?? leseEinzelzahl(z);
  };
  return (text) => {
    rest += text;
    const teile = rest.split(/\r?\n|\r/);
    rest = teile.pop();
    const out = teile.map(zeileLesen).filter(Boolean);
    // Manche Geraete schicken eine Zeile ohne Zeilenende, dafuer je Paket.
    if (rest.length > 0 && /\*[0-9A-Fa-f]{2}$/.test(rest)) {
      const r = zeileLesen(rest);
      rest = "";
      if (r) out.push(r);
    }
    return out;
  };
}

/* Eine Verbindung fuer die ganze App: wer einmal verbunden ist, muss beim
   naechsten Punkt nicht neu waehlen. */
const hoerer = new Set();
let geraet = null;
const dekoder = new TextDecoder();
// Nach erneutem Verbinden liefert Chrome dieselben Merkmal-Objekte - nicht doppelt horchen.
const abonniert = new WeakSet();

export const geraetName = () => (geraet?.gatt?.connected ? geraet.name || "Gerät" : null);
export const aufGeraetHoeren = (f) => {
  hoerer.add(f);
  return () => hoerer.delete(f);
};

export async function verbinde() {
  if (geraet?.gatt?.connected) return geraet.name || "Gerät";
  if (!navigator.bluetooth) throw Object.assign(new Error("kein-bluetooth"), { grund: "kein-bluetooth" });
  const neu = geraet ?? (await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: DIENSTE }));
  geraet = neu;
  const server = await neu.gatt.connect();
  let kanaele = 0;
  let dienste = [];
  try {
    dienste = await server.getPrimaryServices();
  } catch {
    /* keiner der bekannten Dienste */
  }
  for (const d of dienste) {
    let merkmale = [];
    try {
      merkmale = await d.getCharacteristics();
    } catch {
      continue;
    }
    for (const m of merkmale) {
      if (!m.properties.notify && !m.properties.indicate) continue;
      try {
        const lies = neuerLeser();
        await m.startNotifications();
        kanaele++;
        if (abonniert.has(m)) continue;
        abonniert.add(m);
        m.addEventListener("characteristicvaluechanged", (e) => {
          for (const wert of lies(dekoder.decode(e.target.value))) hoerer.forEach((f) => f(wert));
        });
      } catch {
        /* naechster Kanal */
      }
    }
  }
  if (!kanaele) {
    neu.gatt.disconnect();
    geraet = null;
    throw Object.assign(new Error("kein-kanal"), { grund: "kein-kanal" });
  }
  return neu.name || "Gerät";
}
