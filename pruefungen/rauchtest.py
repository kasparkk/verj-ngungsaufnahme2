"""Rauchtest: oeffnet jeden Bereich und die wichtigsten Fenster in einem
echten (kopflosen) Chrome und meldet jede Seite, die abstuerzt.

Warum: Der Hoehenmesser lieferte eine leere Seite, obwohl Build und
Rechenpruefungen gruen waren - geoeffnet hatte ihn kein Test. Dieser
Test tippt sich einmal durch die App wie ein Mensch.

Aufruf (nach `npm run build`):  python3 pruefungen/rauchtest.py
Braucht: pip install playwright && playwright install chromium
Neigungssensor wird simuliert (Android-Verhalten: liefert ohne Nachfrage).
"""
import asyncio
import subprocess
import sys
import time

from playwright.async_api import async_playwright

PORT = 4199
SENSOR = """
setInterval(() => { const e = new Event('deviceorientation'); e.beta = 60; e.gamma = 0;
  e.alpha = 0; window.dispatchEvent(e); }, 50);
"""

SCHRITTE = [
    ("Zählen", ["Zählen"]),
    ("Bäume WZP + Höhenmesser", ["Bäume", "Kiefer", "@zählen", "Nötig für Vorrat", "📐 messen", "#close"]),
    ("Bäume Einzelbäume + Höhenmesser", ["Bäume", "Einzelbäume", "📐 Höhe messen", "#close"]),
    ("Monitoring Kopf", ["Monitoring", "📍 Handy", "✎ Messstab", "📶 Bluetooth",
                         "Referenzbaum zur Punktverortung"]),
    ("Monitoring Pflanzen/Auswertung", ["Monitoring", "Pflanzen", "Auswertung"]),
    ("Daten", ["Daten", "Auswählen", "Fertig"]),
    ("Einstellungen", ["⚙", "Bluetooth-Gerät testen"]),
    ("Anleitung", ["?"]),
]


async def schritt(pg, ziel):
    if ziel == "#close":
        await pg.keyboard.press("Escape")
        return
    if ziel.startswith("@"):
        await pg.locator("button", has_text=ziel[1:]).last.click()
        return
    el = pg.get_by_text(ziel, exact=False).first
    await el.scroll_into_view_if_needed(timeout=3000)
    await el.click(timeout=3000)


async def main():
    server = subprocess.Popen(["npx", "vite", "preview", "--port", str(PORT)],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
    fehler = 0
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for name, ziele in SCHRITTE:
                pg = await b.new_page(viewport={"width": 360, "height": 800})
                await pg.add_init_script(SENSOR)
                abstuerze = []
                pg.on("pageerror", lambda e: abstuerze.append(str(e)))
                await pg.goto(f"http://localhost:{PORT}/")
                await pg.wait_for_timeout(800)
                problem = None
                for z in ziele:
                    try:
                        await schritt(pg, z)
                        await pg.wait_for_timeout(400)
                    except Exception as e:  # Knopf nicht gefunden o. ae.
                        problem = f"'{z}' nicht bedienbar ({type(e).__name__})"
                        break
                leer = len((await pg.inner_text("body")).strip()) < 20
                if abstuerze or leer or problem:
                    fehler += 1
                    print(f"✗ {name}: {problem or ''} {'LEERE SEITE ' if leer else ''}{abstuerze[:1]}")
                else:
                    print(f"✓ {name}")
                await pg.close()
            await b.close()
    finally:
        server.terminate()
    print(f"\nRAUCHTEST: {len(SCHRITTE) - fehler} in Ordnung, {fehler} Fehler")
    sys.exit(1 if fehler else 0)


asyncio.run(main())
