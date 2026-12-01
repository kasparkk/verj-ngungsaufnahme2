/* Prueft die Anleitung - ohne Browser.

   1. Deutsch und Englisch haben je Arbeitsbereich gleich viele Abschnitte
      und Punkte - sonst fehlt in einer Sprache etwas.
   2. Jeder Knopfname in „…“ (deutsch) steht so auch in der App, jeder
      in “…” (englisch) steht so im Woerterbuch. Benennt jemand einen
      Knopf um, faellt die veraltete Anleitung hier auf.

   Aufruf:  node pruefungen/anleitung.mjs
*/
import { readFileSync, readdirSync, statSync } from "node:fs";
import { ANLEITUNG } from "../src/anleitung.js";
import { WOERTER } from "../src/woerterbuch.js";

/* Was nicht in der App steht: Menuepunkte des Browsers und die Beschriftung
   der kleinen Knoepfe in der Zaehlbox. */
const AUSSERHALB = new Set([
  "App installieren", "Zum Home-Bildschirm", "Install app", "Add to Home Screen",
  "+5", "−", "✎",
]);

const QUELLE = new URL("../src", import.meta.url).pathname;
const dateien = [];
(function sammeln(ordner) {
  for (const name of readdirSync(ordner)) {
    const pfad = `${ordner}/${name}`;
    if (statSync(pfad).isDirectory()) sammeln(pfad);
    else if (/\.jsx?$/.test(name) && !name.startsWith("anleitung")) dateien.push(pfad);
  }
})(QUELLE);
const quelltext = dateien.map((d) => readFileSync(d, "utf8")).join("\n");
const englisch = Object.values(WOERTER).map(String);

const fehler = [];
for (const [seite, sprachen] of Object.entries(ANLEITUNG)) {
  const { de, en } = sprachen;
  if (de.length !== en.length) fehler.push(`${seite}: ${de.length} deutsche, ${en.length} englische Abschnitte`);
  de.forEach((a, i) => {
    if (en[i] && a.punkte.length !== en[i].punkte.length)
      fehler.push(`${seite}, Abschnitt ${i + 1}: Punktzahl DE ${a.punkte.length} / EN ${en[i].punkte.length}`);
    for (const p of a.punkte)
      for (const [, knopf] of p.matchAll(/„([^“]+)“/g))
        if (!AUSSERHALB.has(knopf) && !quelltext.includes(knopf)) fehler.push(`${seite}: „${knopf}“ gibt es in der App nicht`);
  });
  for (const a of en)
    for (const p of a.punkte)
      for (const [, knopf] of p.matchAll(/“([^”]+)”/g))
        if (!AUSSERHALB.has(knopf) && !englisch.some((w) => w.includes(knopf)))
          fehler.push(`${seite}: “${knopf}” steht nicht im Woerterbuch`);
}

if (fehler.length) {
  fehler.forEach((f) => console.log("   ✗ ", f));
  console.log("\nERGEBNIS: Anleitung passt nicht zur App");
  process.exit(1);
}
console.log("   ✓  Anleitung: Sprachen gleich aufgebaut, alle Knopfnamen gibt es");
