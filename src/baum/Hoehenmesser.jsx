import { useState, useEffect, useRef } from "react";
import { farben } from "../konfiguration.js";
import {
  baumHoehe,
  neigungAusBeta,
  geglaettet,
  unruhe,
  entfernungAusNeigung,
  NEIGUNG_GRENZE_M,
} from "./hoehe.js";
import {
  handyhoeheLaden,
  handyhoeheSpeichern,
  STANDARD_HANDYHOEHE,
} from "./handyhoehe.js";
import HoeheSkizze from "./HoeheSkizze.jsx";
import ArEntfernung, { arMoeglich } from "./ArEntfernung.jsx";
import { useT, zahlOrt } from "../sprache.js";
import { stups, FESTGEHALTEN, FERTIG } from "../stups.js";
import Markiert from "../komponenten/Markiert.jsx";
// Als starteKamera: "kamera" heisst unten schon der Zustand (unbekannt|laeuft|nein)
// - mit gleichem Namen ueberdeckte er die Funktion, der Hoehenmesser stuerzte ab.
import { kamera as starteKamera } from "../werkzeuge/kamera.js";

/* Hoehenmessung mit dem Neigungssensor des Handys.

   Das Handy senkrecht halten und ueber die Oberkante peilen - erst den
   Stammfuss, dann die Spitze. Aus beiden Winkeln und der waagerechten
   Entfernung ergibt sich die Hoehe (die Rechnung steht in hoehe.js).

   Warum zwei Winkel: So fallen Augenhoehe und Hangneigung von selbst
   heraus. Niemand muss seine Koerpergroesse eintragen, und am Hang stimmt
   es auch.

   Warum die Entfernung von Hand: Ein Browser kann sie nicht messen. Dafuer
   braeuchte es einen Entfernungsmesser oder die Kamera mit Tiefendaten -
   beides steht einer Web-App nicht zur Verfuegung. Abschreiten oder mit
   dem Band messen bleibt also noetig, und das ist auch die groesste
   Fehlerquelle: Die Hoehe haengt linear an der Entfernung.

   Ohne Sensor - am Rechner, oder wenn das Geraet nichts liefert - lassen
   sich die Winkel eintippen. Dann ist es ein Rechner statt eines
   Messgeraets, aber es bleibt benutzbar. */
export default function Hoehenmesser({ offen, onSchliessen, onUebernehmen, uebernehmenText, titelZusatz }) {
  const t = useT();
  /* Leer, nicht "20".
     Die Entfernung ging vorher als Vorgabe ins Feld - eine Zahl, die aussah
     wie ein Vorschlag, aber gerechnet wurde. Wer sie stehenliess, bekam die
     Hoehe eines 20-m-Abstands, ohne Hinweis. Die Hoehe haengt linear daran,
     also war das der teuerste stille Fehler im Messer. Jetzt bleibt die
     Hoehe "-", bis eine Entfernung dasteht; innerhalb der Sitzung bleibt
     die eingetippte erhalten. */
  const [entfernung, setEntfernung] = useState("");
  /* Handyhoehe fuer die Schaetzung aus der Neigung. Gehoert zur Person,
     nicht zur Messung - deshalb aus dem eigenen Speicher. */
  const [handyhoehe, setHandyhoehe] = useState(STANDARD_HANDYHOEHE);
  const [winkel, setWinkel] = useState(null);   // geglaettete Neigung
  const [zittern, setZittern] = useState(null); // Spanne der letzten Werte
  /* Die letzten Rohwerte. Als Ref, nicht als Zustand: Der Sensor feuert
     bis zu sechzigmal je Sekunde - jedes Mal neu zu zeichnen waere
     Verschwendung, gezeichnet wird nur der geglaettete Wert. */
  const rohwerte = useRef([]);
  /* AR nur anbieten, wenn das Geraet es wirklich kann. Auf dem iPhone
     gibt es kein WebXR - dort soll kein Knopf stehen, der nichts tut. */
  const [arKann, setArKann] = useState(false);
  const [arOffen, setArOffen] = useState(false);
  /* Die Handyhoehe und die Begruendung liegen hinter einer Zeile: im
     Bestand braucht man beides einmal, nicht bei jedem Baum. */
  const [schaetzungDetails, setSchaetzungDetails] = useState(false);
  /* Die Schaetzung aus der Neigung erscheint erst, wenn man sie haben
     will - vorher stand ungefragt eine Zahl da, die man fuer eine Messung
     halten konnte. */
  const [schaetzenAn, setSchaetzenAn] = useState(false);
  /* Ein Knopf fuer die Entfernung: mit AR, wenn das Handy es kann; wird
     AR ohne Ergebnis geschlossen (zu dunkel, kein Boden erkannt) oder gibt
     es kein AR, laeuft stattdessen die grobe Schaetzung aus der Neigung. */
  const entfernungMessen = () => (arKann ? setArOffen(true) : setSchaetzenAn(true));
  const [unten, setUnten] = useState(null);
  const [oben, setOben] = useState(null);
  const [sensor, setSensor] = useState("unbekannt"); // unbekannt|laeuft|nein|gesperrt
  const [sensorAbgelehnt, setSensorAbgelehnt] = useState(false);
  const [vonHand, setVonHand] = useState(false);
  const [untenText, setUntenText] = useState("");
  const [obenText, setObenText] = useState("");
  const kamAn = useRef(false);
  // Die Anleitung steht zugeklappt; wer sie braucht, tippt sie auf.
  const [anleitungOffen, setAnleitungOffen] = useState(false);
  const [kamera, setKamera] = useState("unbekannt"); // unbekannt|laeuft|nein
  /* Hochzaehlen heisst: Sucher noch einmal starten. Als Zahl, nicht als
     Schalter - so laesst er sich beliebig oft anstossen. */
  const [kameraVersuch, setKameraVersuch] = useState(0);
  const videoRef = useRef(null);

  /* Der Sensor liefert auf Android etwa 60 Werte je Sekunde. Jeder davon
     hat bisher den ganzen Messer neu gezeichnet - mitsamt Sucherbild,
     Schaetzung und Knoepfen. Nachgemessen waren das 103 Aktualisierungen
     in 1,5 s; auf einem Mittelklassegeraet ist genau das das "kinda
     freezes" aus dem Feldtest.

     Gesammelt wird weiter jeder Wert - der Median lebt davon. Auf den
     Bildschirm kommt er seltener.

     Zuerst zehnmal je Sekunde, auf Wunsch aus dem Feldtest jetzt etwa
     sechzehnmal ("increase the sensor frequency a little bit but not as
     much as when it was bugging"). Das ist immer noch ein Viertel der
     Ereignisse, die hereinkommen - gemessen 20 Aktualisierungen in 1,2 s
     statt 103. */
  const ANZEIGE_MS = 60;
  const letzteAnzeige = useRef(0);

  /* Diagnose (voruebergehend): zeigt im Kopf, was wirklich ankommt -
     damit wir auf dem echten Handy sehen statt raten. */
  const diag = useRef({ n: 0, beta: null, antwort: "–", o: 0, m: 0, g: 0, gFehler: "" });

  const lesen = (e) => {
    diag.current.n += 1;
    diag.current.beta = e.beta;
    if (e.beta == null) return;
    if (!kamAn.current) {
      kamAn.current = true;
      setSensor("laeuft");
    }
    const roh = neigungAusBeta(e.beta);
    if (roh == null) return;

    const jetzt = Date.now();
    // Nur das kurze Fenster behalten - der Rest wird nie wieder gebraucht.
    rohwerte.current = [...rohwerte.current, { zeit: jetzt, wert: roh }].filter(
      (w) => jetzt - w.zeit <= 800,
    );
    if (jetzt - letzteAnzeige.current < ANZEIGE_MS) return;
    letzteAnzeige.current = jetzt;
    setWinkel(geglaettet(rohwerte.current, jetzt));
    setZittern(unruhe(rohwerte.current, jetzt));
  };

  /* Ein gleichbleibender Lauscher, der immer das aktuelle "lesen" ruft.
     Noetig, weil Chrome einen Lauscher, der VOR der Freigabe angehaengt
     wurde, nach der Freigabe nicht unbedingt beliefert - man muss ihn
     neu anhaengen. Mit wechselnden Funktionen liesse er sich danach nicht
     mehr sauber abhaengen. */
  const lesenRef = useRef(lesen);
  lesenRef.current = lesen;
  const lauscher = useRef((e) => lesenRef.current(e)).current;

  /* Ersatzquellen. Auf manchen Handys gibt Chrome die Freigabe ("granted"),
     liefert aber trotzdem keine deviceorientation-Ereignisse. Dann rechnen
     wir die Neigung selbst aus der Schwerkraft: erst aus devicemotion
     (accelerationIncludingGravity), sonst aus der Generic-Sensor-API
     (GravitySensor/Accelerometer). Formel wie in der APK: beta = atan2(gy, gz).
     Echte Orientierungsereignisse haben immer Vorrang. */
  const letzteEchte = useRef(0);
  const ausSchwerkraft = (gx, gy, gz, quelle) => {
    if (gx == null || gy == null || gz == null) return;
    if (Date.now() - letzteEchte.current < 500) return;
    diag.current[quelle] += 1;
    lesenRef.current({ beta: (Math.atan2(gy, gz) * 180) / Math.PI });
  };
  const echt = useRef((e) => {
    if (e.beta != null) {
      letzteEchte.current = Date.now();
      diag.current.o += 1;
    }
    lesenRef.current(e);
  }).current;
  const bewegung = useRef((e) => {
    const a = e.accelerationIncludingGravity;
    if (a) ausSchwerkraft(a.x, a.y, a.z, "m");
  }).current;
  /* Beide starten: GravitySensor ist "virtuell" (braucht Gyroskop) und
     kann stumm bleiben; Accelerometer ist echte Hardware. Der rohe Wert
     wird geglaettet. Wer liefert, zaehlt (G). */
  const genericRef = useRef([]);
  const glatt = useRef(null);
  const genericStarten = () => {
    if (genericRef.current.length) return;
    const fehler = [];
    for (const [name, roh] of [["GravitySensor", false], ["Accelerometer", true]]) {
      const Klasse = window[name];
      if (!Klasse) {
        fehler.push(`${name}: fehlt`);
        continue;
      }
      try {
        const sens = new Klasse({ frequency: 30 });
        sens.addEventListener("reading", () => {
          if (!roh) return ausSchwerkraft(sens.x, sens.y, sens.z, "g");
          const g = glatt.current ?? [sens.x, sens.y, sens.z];
          const a = 0.2;
          glatt.current = [g[0] + a * (sens.x - g[0]), g[1] + a * (sens.y - g[1]), g[2] + a * (sens.z - g[2])];
          ausSchwerkraft(...glatt.current, "g");
        });
        sens.addEventListener("error", (ev) => {
          diag.current.gFehler += ` ${name}: ${ev?.error?.name || "Fehler"}`;
        });
        sens.start();
        genericRef.current.push(sens);
      } catch (err) {
        fehler.push(`${name}: ${err?.name || "Fehler"}`);
      }
    }
    diag.current.gFehler = fehler.join(", ");
  };
  const genericStoppen = () => {
    for (const sens of genericRef.current) {
      try {
        sens.stop();
      } catch {
        /* egal */
      }
    }
    genericRef.current = [];
    glatt.current = null;
  };

  /* Beim Festhalten zaehlt der frischeste Wert, nicht der zuletzt
     gezeichnete: Die Anzeige hinkt um bis zu einen Zehntelmoment nach,
     die Rohwerte nicht. */
  const winkelJetzt = () => geglaettet(rohwerte.current, Date.now()) ?? winkel;

  /* Winkel und Hoehe stehen VOR allen Haken - zwei von ihnen haengen
     davon ab, ob die Messung schon steht, und was in einer
     Abhaengigkeitsliste steht, wird beim Zeichnen gelesen, nicht erst
     danach. (Erst andersherum versucht: Die Seite warf "Cannot access
     before initialization" und blieb weiss.) */
  const vonTastatur = vonHand || sensor === "nein" || sensorAbgelehnt;
  const u = vonTastatur ? Number(untenText.replace(",", ".")) : unten;
  const o = vonTastatur ? Number(obenText.replace(",", ".")) : oben;
  const hoehe = baumHoehe(String(entfernung).replace(",", "."), u, o);
  const eintippen = vonHand || sensor === "nein" || sensorAbgelehnt;

  /* Steht die Hoehe, ist das Peilen vorbei: Sucher und Neigungsanzeige
     haben nichts mehr zu sagen und nehmen den Platz weg, an dem das
     Ergebnis und "Übernehmen" stehen. Solange eine Entfernung fehlt oder
     die Spitze unter dem Fuss liegt, bleibt der Sucher - dann muss man
     ja noch einmal peilen. */
  const messungSteht = hoehe != null;

  useEffect(() => {
    if (!offen) return;
    setHandyhoehe(handyhoeheLaden());
  }, [offen]);

  useEffect(() => {
    if (!offen) return;
    let gilt = true;
    arMoeglich().then((kann) => gilt && setArKann(kann));
    return () => {
      gilt = false;
    };
  }, [offen]);

  useEffect(() => {
    if (!offen) return;
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
      setSensor("nein");
      return;
    }
    /* Seit Chrome 152 gibt es requestPermission() auch auf Android (vorher
       nur iPhone). Darum nicht mehr: "Funktion da = gesperrt". Sondern:
       erst einfach lauschen - Android liefert meist ohne Nachfrage. Nur
       wenn nichts kommt UND es eine Nachfrage gibt, den Freigabe-Knopf
       zeigen; ohne Nachfrage-Moeglichkeit ehrlich auf Eintippen. */
    kamAn.current = false;
    setSensor("unbekannt");
    window.addEventListener("deviceorientation", echt, true);
    window.addEventListener("devicemotion", bewegung, true);
    genericStarten();
    const frist = setTimeout(() => {
      if (kamAn.current) return;
      setSensor(typeof DeviceOrientationEvent.requestPermission === "function" ? "gesperrt" : "nein");
    }, 1500);
    return () => {
      window.removeEventListener("deviceorientation", echt, true);
      window.removeEventListener("devicemotion", bewegung, true);
      genericStoppen();
      clearTimeout(frist);
    };
  }, [offen]);

  /* Die Rueckkamera als Sucher.

     Nicht Zierde, sondern noetig: Die Neigung, die der Sensor liefert, ist
     die der KAMERA-ACHSE - also senkrecht zum Bildschirm. Ohne Bild muss
     man sich diese Achse vorstellen, und die erste Fassung erklaerte dazu
     "ueber die Oberkante peilen", was 90 Grad daneben liegt. Mit einem
     Fadenkreuz im Sucher stimmt Anleitung und Rechnung ueberein: Worauf
     das Kreuz zeigt, dazu gehoert der angezeigte Winkel.

     Ohne Kamera - am Rechner, abgelehnte Freigabe - bleibt die Zahl allein
     stehen; gerechnet wird genauso. */
  useEffect(() => {
    /* Steht die Hoehe, laeuft die Kamera nicht weiter: Sie ist der
       groesste Stromfresser im Bestand, und zu sehen ist sie dann
       ohnehin nicht mehr. Wird einer der Winkel neu angepeilt, faellt
       messungSteht zurueck und der Sucher startet von selbst. */
    if (!offen || messungSteht) return;
    // Start, Groessenbitte, Ausschalten und Neustart nach dem Hintergrund
    // uebernimmt der Baustein "kamera". Der Strom MUSS beim Schliessen
    // angehalten werden, sonst laeuft die Kamera im Hintergrund weiter.
    const sucher = starteKamera(() => videoRef.current, { aenderung: setKamera });
    return () => sucher.stop();
  }, [offen, kameraVersuch, messungSteht]);

  /* Alles zuruecksetzen, was zu DIESEM Baum gehoert - beim Schliessen,
     und nur dann.

     Nicht nur Kosmetik: Blieben die Winkel stehen, koennte man beim
     naechsten Baum nur "Spitze" antippen und bekaeme eine Hoehe, die den
     Fuss vom vorigen Baum benutzt - ohne dass irgendetwas darauf
     hinweist. Die Entfernung bleibt dagegen stehen; sie ist gross
     sichtbar und oft dieselbe.

     Getrennt vom Kamera-Effekt: Der laeuft auch bei jedem neuen Versuch,
     und ein neuer Kameraversuch darf keine festgehaltenen Winkel
     loeschen. */
  useEffect(() => {
    if (offen) return;
    setKamera("unbekannt");
    setSchaetzenAn(false);
    kamAn.current = false;
    setSensorAbgelehnt(false);
    rohwerte.current = [];
    letzteAnzeige.current = 0;
    setWinkel(null);
    setZittern(null);
    setUnten(null);
    setOben(null);
    setUntenText("");
    setObenText("");
  }, [offen]);

  const erlaubnisHolen = async () => {
    let antwort = "denied";
    try {
      antwort = await DeviceOrientationEvent.requestPermission();
      diag.current.antwort = antwort;
    } catch {
      antwort = "denied";
    }
    if (antwort !== "granted") {
      /* Abgelehnt - meist weil Chrome den Sensor fuer die Seite blockiert.
         Dann hilft nur die Einstellung in Chrome; das sagen wir auch. */
      setSensorAbgelehnt(true);
      setSensor("nein");
      return;
    }
    // Nach der Freigabe neu anhaengen - sonst kommt bei Chrome nichts an.
    try {
      if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function")
        diag.current.antwort += "/" + (await DeviceMotionEvent.requestPermission());
    } catch {
      /* egal */
    }
    window.removeEventListener("deviceorientation", echt, true);
    window.addEventListener("deviceorientation", echt, true);
    window.removeEventListener("devicemotion", bewegung, true);
    window.addEventListener("devicemotion", bewegung, true);
    genericStoppen();
    genericStarten();
    setSensorAbgelehnt(false);
    setSensor("unbekannt");
    /* Kommt danach trotzdem nichts, NICHT still auf Eintippen umstellen,
       sondern sagen, was los ist (Knopf bleibt fuer einen neuen Versuch). */
    setTimeout(() => {
      if (!kamAn.current) {
        setSensorAbgelehnt(true);
        setSensor("gesperrt");
      }
    }, 2500);
  };

  /* Zwei Stuepse, sobald die Hoehe zum ersten Mal dasteht - egal, was
     zuletzt gefehlt hat: der zweite Winkel oder die Entfernung. Als
     Wirkung eines Zustands, nicht im Knopf, sonst muesste jeder Weg
     dorthin es einzeln melden. */
  const hatteHoehe = useRef(false);
  useEffect(() => {
    if (!offen) {
      hatteHoehe.current = false;
      return;
    }
    const jetztDa = hoehe != null;
    if (jetztDa && !hatteHoehe.current) stups(FERTIG);
    hatteHoehe.current = jetztDa;
  }, [offen, hoehe]);

  if (!offen) return null;

  /* Welcher Schritt ist gerade dran.

     Zwei gleich aussehende Knoepfe zwingen dazu, sich die Reihenfolge zu
     merken, und sagen nicht, warum unten nichts steht. Im Bestand, mit
     kalten Haenden, ist das genau die Stelle, an der man zweimal dasselbe
     festhaelt. Deshalb fuehrt die App jetzt: Sie sagt, was dran ist, und
     hebt den Knopf hervor, der gemeint ist. */
  const hatEntfernung = Number(String(entfernung).replace(",", ".")) > 0;
  /* Erst die Spitze, dann der Stammfuss. Rechnerisch ist die
     Reihenfolge gleichgueltig - h = d · (tan oben − tan unten) kennt
     keine Reihenfolge -, so herum gewuenscht: Man sucht die Spitze
     ohnehin zuerst, weil sie die schwierige von beiden ist; der Fuss
     steht danach noch da, wo er war. */
  const schritt = o == null ? "spitze" : u == null ? "fuss" : "fertig";

  /* Vorschlag fuer die Entfernung aus dem Fusswinkel.

     Gerechnet wird mit dem festgehaltenen Fusswinkel, und solange es den
     noch nicht gibt, mit dem, der gerade anliegt: Wer das Fadenkreuz auf
     den Stammfuss haelt, sieht die Entfernung schon, bevor er etwas
     antippt. Nach oben gehaltenes Handy ergibt keine Entfernung zum
     Boden - dann bleibt der Platz leer, aber er bleibt. */
  const peilWinkel = u != null ? u : winkel != null && winkel < 0 ? winkel : null;
  const schaetzungFest = u != null;
  const schaetzung = schaetzenAn ? entfernungAusNeigung(handyhoehe.replace(",", "."), peilWinkel) : null;
  const nk1 = (x) =>
    Number(x).toLocaleString(zahlOrt(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nk2 = (x) =>
    Number(x).toLocaleString(zahlOrt(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const feld = {
    background: "transparent",
    border: "none",
    borderBottom: `1px solid ${farben.line}`,
    color: farben.text,
    /* Hoeher als noetig fuer die Schrift: Ein Feld, das nur so hoch ist
       wie seine Zeile, trifft man mit Handschuhen nicht zuverlaessig. */
    padding: "9px 0",
    fontSize: 20,
    fontWeight: 700,
    width: "100%",
    outline: "none",
  };
  const knopf = (aktiv) => ({
    flex: 1,
    background: aktiv ? farben.surfaceHi : "transparent",
    border: `1px solid ${aktiv ? farben.unverb : farben.line}`,
    color: farben.text,
    borderRadius: 12,
    padding: "14px 0",
    fontSize: 14,
    cursor: "pointer",
  });

  /* Gefuellt heisst "jetzt tippen", umrandet heisst "steht schon" - dieselbe
     Sprache wie beim "+5" in den Zaehlboxen. */
  const peilKnopf = (dran) => ({
    flex: 1,
    background: dran ? farben.unverb : "transparent",
    border: `1px solid ${dran ? farben.unverb : farben.line}`,
    color: dran ? farben.bg : farben.text,
    borderRadius: 12,
    padding: "14px 0",
    fontSize: 14,
    fontWeight: dran ? 700 : 400,
    cursor: "pointer",
  });

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: farben.bg,
        overflowY: "auto",
        padding: "16px 14px 32px",
        zIndex: 30,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: farben.text }}>
          {t("Höhe messen")}
          {titelZusatz ? (
            <span style={{ color: farben.muted, fontWeight: 400 }}>{` · ${titelZusatz}`}</span>
          ) : null}
        </div>
        <button
          onClick={onSchliessen}
          aria-label={t("Schließen")}
          style={{
            background: "transparent",
            border: "none",
            color: farben.muted,
            fontSize: 22,
            /* Der einzige Weg aus dem Messer heraus - 30 x 28 px waren
               dafuer zu wenig. Der Innenabstand steht rechts auf 0,
               damit das Kreuz am Rand bleibt, wo es hingehoert. */
            width: 48,
            height: 48,
            padding: 0,
            lineHeight: 1,
            cursor: "pointer",
          }}
        >
          ✕
        </button>
      </div>

      {/* Eine Zeile bleibt immer sichtbar. Die ausfuehrliche Anleitung ist
          zugeklappt - ganz ohne Hinweis dazustehen waere aber der falsche
          Tausch, wenn jemand den Messer zum ersten Mal oeffnet. */}
      <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.5, margin: "8px 0 2px" }}>
        {t("Fadenkreuz auf die Spitze richten und antippen, dann auf den Stammfuß.")}
      </div>

      <button
        onClick={() => setAnleitungOffen((o) => !o)}
        style={{
          width: "100%",
          textAlign: "left",
          background: "transparent",
          border: "none",
          color: farben.muted,
          fontSize: 13,
          padding: "12px 0",
          cursor: "pointer",
        }}
      >
        {anleitungOffen ? "▾" : "▸"} {t("So geht’s")}
      </button>

      {anleitungOffen && (
        <div
          style={{
            background: farben.surface,
            borderRadius: 14,
            padding: "12px 12px 14px",
            marginBottom: 14,
          }}
        >
          <HoeheSkizze />
          <ol
            style={{
              margin: "10px 0 0",
              paddingLeft: 18,
              fontSize: 12,
              color: farben.text,
              lineHeight: 1.6,
            }}
          >
            <li>
              {t(
                "So weit vom Baum weg, dass du die Spitze gut siehst – etwa eine Baumlänge. Die Strecke abschreiten oder messen.",
              )}
            </li>
            <li>
              <Markiert
                text={t(
                  "Entfernung unten eintragen. *Waagerecht gemeint:* am Hang ist die abgeschrittene Strecke länger als die waagerechte.",
                )}
              />
            </li>
            <li>
              <Markiert text={t("Fadenkreuz auf die *Spitze* → „Spitze“ antippen.")} />
            </li>
            <li>
              <Markiert text={t("Fadenkreuz auf den *Stammfuß* → „Fuß“ antippen.")} />
            </li>
            <li>{t("Höhe steht da → „Übernehmen“, dann mit + in die Liste.")}</li>
          </ol>
          <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.5, marginTop: 10 }}>
            {t(
              "Warum zwei Winkel: So fallen Augenhöhe und Hangneigung von selbst heraus – du musst weder deine Körpergröße eintragen noch am Hang nachrechnen.",
            )}
            <br />
            <br />
            <Markiert
              text={t(
                "*Bei kleinen Bäumen* – bis etwa {grenze} m Entfernung – schätzt die App auf Wunsch (Knopf „messen“, ohne AR) die Entfernung aus der Neigung, sobald das Fadenkreuz auf dem Stammfuß liegt. Dafür muss die Handyhöhe stimmen – einmal messen, 10 cm daneben sind 6 % Fehler – und der Boden zwischen dir und dem Stammfuß waagerecht sein; am Hang ist diese Rechnung nicht ungenau, sondern falsch. Weiter weg peilt man zu flach: dort macht ein Grad Sensorfehler aus 25 m alles zwischen 20 und 34 m, und die App bietet deshalb gar keine Zahl mehr an.",
                { grenze: NEIGUNG_GRENZE_M },
              )}
            />
            <br />
            <br />
            <Markiert
              text={t(
                "*Zur Probe:* denselben Baum aus zwei verschiedenen Entfernungen messen. Kommt zweimal dasselbe heraus, stimmt die Entfernung. Weichen die Werte ab, lag es daran und nicht am Sensor.",
              )}
            />
            <br />
            <br />
            {t(
              "Häufigster Fehler im Bestand: ein Seitenast wird für die Spitze gehalten. Bei Laubholz mit breiter Krone lieber einen Schritt zur Seite gehen und noch einmal schauen.",
            )}
            <br />
            <br />
            {t(
              "Die Entfernung muss waagerecht sein – am Hang ist die abgeschrittene Strecke länger als die waagerechte. Die Höhe hängt linear daran: zehn Prozent zu weit geschätzt heißt zehn Prozent zu hoch gemessen. Das ist der größte Fehler, nicht der Sensor.",
            )}
          </div>
        </div>
      )}

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
          {t("1 · ENTFERNUNG ZUM BAUM (waagerecht) m")}
        </div>
        <input
          style={feld}
          value={entfernung}
          onChange={(e) => setEntfernung(e.target.value)}
          inputMode="decimal"
          placeholder={t("hier Entfernung eintragen")}
          aria-label={t("Entfernung")}
        />

      </div>

      {sensor === "gesperrt" && (
        <button
          onClick={erlaubnisHolen}
          style={{ ...knopf(false), width: "100%", marginBottom: 16 }}
        >
          {t("Neigungssensor freigeben")}
        </button>
      )}
      {sensorAbgelehnt && (
        <div style={{ fontSize: 12, color: farben.warn, lineHeight: 1.5, marginBottom: 16 }}>
          {t("Chrome hat den Neigungssensor blockiert. Freigeben: auf das Schloss links neben der Adresse tippen → Berechtigungen → Bewegungssensoren → Zulassen, dann die Seite neu laden. Bis dahin Winkel eintippen.")}
        </div>
      )}

      {eintippen ? (
        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
              {t("SPITZE Grad")}
            </div>
            <input
              style={feld}
              value={obenText}
              onChange={(e) => setObenText(e.target.value)}
              inputMode="decimal"
              placeholder={t("Winkel in Grad")}
              aria-label={t("Winkel zur Spitze")}
            />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
              {t("FUSS Grad")}
            </div>
            <input
              style={feld}
              value={untenText}
              onChange={(e) => setUntenText(e.target.value)}
              inputMode="decimal"
              placeholder={t("Winkel in Grad")}
              aria-label={t("Winkel zum Fuß")}
            />
          </div>
        </div>
      ) : (
        <>
          {!messungSteht && (
          <div
            style={{
              position: "relative",
              background: farben.surface,
              borderRadius: 14,
              overflow: "hidden",
              marginBottom: 12,
              /* Der Sucher nimmt sich, was uebrig bleibt - nicht mehr.

                 Vorher war er 3:4 hoch, auf 390 px Breite also 483 px.
                 Damit endeten die Peilknoepfe bei 797 px: auf einem
                 Handy mit sichtbarer Adressleiste (etwa 735 px Fenster)
                 lagen sie unter dem Rand, und man musste zum Antippen
                 erst scrollen - gemeldet aus dem Feldtest.

                 40vh laesst auf jedem Geraet Platz fuer Schrittzeile,
                 Knoepfe und Ergebnis; 90vw haelt ihn auch auf einem
                 langen Bildschirm in vernuenftigen Grenzen. Auch schon,
                 waehrend die Kamera startet: Sonst waechst der Kasten
                 eine Sekunde nach dem Oeffnen und schiebt alles darunter
                 weg. */
              height: kamera === "nein" ? undefined : "min(40vh, 90vw)",
              maxWidth: "100%",
            }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label={t("Sucher")}
              style={{
                display: kamera === "laeuft" ? "block" : "none",
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />

            {/* Fadenkreuz in der Mitte - dort zeigt die Kameraachse hin,
                und genau dazu gehoert der Winkel darunter. */}
            {kamera === "laeuft" && (
              <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: 0,
                    right: 0,
                    height: 1,
                    background: farben.unverb,
                    opacity: 0.9,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "42%",
                    bottom: "42%",
                    width: 1,
                    background: farben.unverb,
                    opacity: 0.9,
                  }}
                />
              </div>
            )}

            <div
              style={{
                position: kamera === "laeuft" ? "absolute" : "static",
                left: 0,
                right: 0,
                bottom: 0,
                textAlign: "center",
                padding: "10px 0",
                background: kamera === "laeuft" ? "rgba(18,22,15,0.72)" : "transparent",
              }}
            >
              <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
                {t("NEIGUNG")}
              </div>
              <div style={{ fontSize: 40, fontWeight: 800, color: farben.text, lineHeight: 1.1 }}>
                {winkel == null ? "–" : `${nk1(winkel)}°`}
              </div>
              {/* Sagt, wann sich das Antippen lohnt. Ohne das taeuscht die
                  geglaettete Zahl Ruhe vor, die gar nicht da ist. */}
              {zittern != null && (
                <div
                  style={{
                    fontSize: 11,
                    marginTop: 2,
                    color: zittern <= 1 ? farben.unverb : farben.verb,
                  }}
                >
                  {zittern <= 1
                    ? t("ruhig")
                    : t("wackelt ±{grad}° – ruhiger halten", {
                        grad: nk1(zittern / 2),
                      })}
                </div>
              )}
            </div>
          </div>
          )}

          {/* Kein Sucher: Das darf nicht stumm bleiben. Gemessen wird auch
              ohne Bild - aber wer die Kamera erwartet, soll wissen, woran
              er ist, und es noch einmal versuchen koennen. Nach einer
              abgelehnten Freigabe reicht dafuer oft ein zweiter Anlauf. */}
          {kamera === "nein" && !messungSteht && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.5, marginBottom: 8 }}>
                {t("Kein Sucherbild. Gemessen wird trotzdem – der Winkel gehört zur Richtung der Rückkamera.")}
              </div>
              <button
                onClick={() => setKameraVersuch((n) => n + 1)}
                style={{
                  width: "100%",
                  background: "transparent",
                  border: `1px solid ${farben.line}`,
                  color: farben.text,
                  borderRadius: 10,
                  padding: "11px 0",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {t("Sucher erneut starten")}
              </button>
            </div>
          )}

          {/* Was jetzt dran ist - direkt ueber den Knoepfen, dort schaut
              man ohnehin hin, wenn man vom Fadenkreuz herunterblickt. */}
          <div
            style={{
              textAlign: "center",
              fontSize: 13,
              fontWeight: 700,
              marginBottom: 8,
              lineHeight: 1.4,
              color:
                schritt === "fertig" && hoehe != null
                  ? farben.unverb
                  : schritt === "fertig"
                    ? farben.verb
                    : farben.text,
            }}
          >
            {schritt === "spitze"
              ? t("2 · Spitze anpeilen")
              : schritt === "fuss"
                ? t("3 · Stammfuß anpeilen")
                : hoehe != null
                  ? t("✓ Fertig – zum Ändern einen der beiden antippen")
                  : hatEntfernung
                    ? t("Die Spitze liegt unter dem Fuß – einen der beiden neu anpeilen")
                    : t("Jetzt fehlt nur noch die Entfernung oben")}
          </div>

          {/* Die Spitze steht links, weil sie zuerst drankommt - links
              liest man zuerst, und der hervorgehobene Knopf soll der
              sein, der gemeint ist. */}
          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <button
              onClick={() => {
                /* Steht die Messung, ist der Sucher weg - dann kann ein
                   Antippen nicht "festhalten" heissen, sondern nur "den
                   hier noch einmal". Der Sucher kommt damit zurueck. */
                if (messungSteht) {
                  setOben(null);
                  return;
                }
                const w = winkelJetzt();
                setOben(w);
                if (w != null) stups(FESTGEHALTEN);
              }}
              aria-label={t("Spitze festhalten")}
              style={peilKnopf(schritt === "spitze")}
            >
              {t("Spitze")}
              <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>
                {oben == null ? t("anpeilen") : `✓ ${nk1(oben)}°`}
              </div>
            </button>
            <button
              onClick={() => {
                if (messungSteht) {
                  setUnten(null);
                  return;
                }
                const w = winkelJetzt();
                setUnten(w);
                if (w != null) stups(FESTGEHALTEN);
              }}
              aria-label={t("Fuß festhalten")}
              style={peilKnopf(schritt === "fuss")}
            >
              {t("Fuß")}
              <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>
                {unten == null ? t("anpeilen") : `✓ ${nk1(unten)}°`}
              </div>
            </button>
          </div>
        </>
      )}

      {/* Entfernung aus der Neigung - so schmal wie moeglich.

          Sie rechnet von selbst mit, solange nichts im Entfernungsfeld
          steht: eine Zeile, der Wert, ein Knopf. Die Handyhoehe und die
          Begruendung dazu liegen dahinter - beides braucht man einmal am
          Tag, nicht bei jedem Baum.

          Die Zeile hat eine feste Hoehe. Der Wert aendert sich staendig,
          waehrend man das Handy bewegt; duerfte die Zeile dabei wachsen
          und schrumpfen, ruckte alles darunter mit. */}
      {!hatEntfernung && (
        <div style={{ marginBottom: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minHeight: 44,
              background: farben.surface,
              borderRadius: 12,
              padding: "0 10px 0 12px",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              {schaetzung?.brauchbar ? (
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <div style={{ fontSize: 19, fontWeight: 800, color: farben.text }}>
                    {t("≈ {m} m", { m: nk1(schaetzung.d) })}
                  </div>
                  <div style={{ fontSize: 11, color: farben.muted }}>
                    {schaetzung.max == null
                      ? t("mindestens {m} m", { m: nk1(schaetzung.min) })
                      : t("{von} – {bis} m", {
                          von: nk1(schaetzung.min),
                          bis: nk1(schaetzung.max),
                        })}
                    {!schaetzungFest && t(" · läuft mit")}
                  </div>
                </div>
              ) : schaetzung ? (
                <div style={{ fontSize: 11, color: farben.verb, lineHeight: 1.4, padding: "6px 0" }}>
                  {t("Zu flach für eine Schätzung")}
                  {schaetzung.max == null
                    ? t(" – nach oben ist alles offen.")
                    : t(": {von} bis {bis} m.", {
                        von: nk1(schaetzung.min),
                        bis: nk1(schaetzung.max),
                      })}{" "}
                  {t("Über {grenze} m hilft nur schreiten oder messen.", {
                    grenze: NEIGUNG_GRENZE_M,
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.4, padding: "6px 0" }}>
                  {schaetzenAn ? t("Grobe Schätzung: Fadenkreuz auf den Stammfuß halten.") : (arKann ? t("Kein Maßband? Mit AR messen (genau), sonst grob aus der Neigung geschätzt.") : t("Kein Maßband? Grob aus Neigung und Handyhöhe schätzen, nur auf ebenem Boden."))}
                </div>
              )}
            </div>
            {/* Steht immer da, nur gesperrt, wenn es nichts zu
                uebernehmen gibt: ein Knopf, der kommt und geht,
                verschiebt die Zeile. */}
            {!schaetzenAn ? (
              <button
                onClick={entfernungMessen}
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: `1px solid ${farben.line}`,
                  color: farben.text,
                  borderRadius: 9,
                  padding: "9px 11px",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {t("messen")}
              </button>
            ) : (
            <button
              onClick={() => schaetzung?.brauchbar && setEntfernung(nk1(schaetzung.d))}
              disabled={!schaetzung?.brauchbar}
              /* Nicht "Als Entfernung übernehmen": Dieser Name enthielte
                 das Wort Entfernung und waere damit von dem Feld
                 darueber nicht mehr zu unterscheiden - weder fuer eine
                 Vorlesehilfe noch in den Pruefungen. */
              aria-label={t("Schätzung übernehmen")}
              style={{
                flexShrink: 0,
                background: "transparent",
                border: `1px solid ${schaetzung?.brauchbar ? farben.line : "transparent"}`,
                color: schaetzung?.brauchbar ? farben.text : farben.surfaceHi,
                borderRadius: 9,
                padding: "9px 11px",
                fontSize: 12,
                cursor: schaetzung?.brauchbar ? "pointer" : "default",
              }}
            >
              {t("übernehmen")}
            </button>
            )}
          </div>

          {/* Eine Zeile, die beides tut: Sie nennt die Handyhoehe, mit
              der gerechnet wird, und sie sagt, worauf die Rechnung
              steht. Antippen oeffnet beides zum Aendern und Nachlesen. */}
          <button
            onClick={() => setSchaetzungDetails((o) => !o)}
            style={{
              width: "100%",
              background: "transparent",
              border: "none",
              color: farben.muted,
              fontSize: 11,
              textAlign: "left",
              /* Gross genug, um sie zu treffen: 19 px waren es vorher, und
               das ist kein Ziel, sondern eine Zeile. */
            padding: "12px 2px 10px",
              cursor: "pointer",
            }}
          >
            {t("Handyhöhe {m} m · setzt waagerechten Boden voraus", { m: handyhoehe })}
          </button>

          {schaetzungDetails && (
            <div
              style={{
                background: farben.surface,
                borderRadius: 12,
                padding: "10px 12px",
                marginTop: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
                <div style={{ width: 92 }}>
                  <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
                    {t("HANDYHÖHE m")}
                  </div>
                  <input
                    style={{ ...feld, fontSize: 16 }}
                    value={handyhoehe}
                    onChange={(e) => {
                      setHandyhoehe(e.target.value);
                      handyhoeheSpeichern(e.target.value);
                    }}
                    inputMode="decimal"
                    placeholder={t("Höhe in m")}
                    aria-label={t("Handyhöhe über dem Boden")}
                  />
                </div>
                <div style={{ flex: 1, fontSize: 11, color: farben.muted, lineHeight: 1.4 }}>
                  {t("über dem Boden, beim Peilen – 10 cm daneben sind 6 % Fehler.")}
                </div>
              </div>
              <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.5, marginTop: 8 }}>
                <Markiert
                  text={t("Setzt *waagerechten Boden* voraus – am Hang ist sie falsch, nicht ungenau.")}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <div
        style={{
          textAlign: "center",
          border: `1px solid ${hoehe == null ? farben.line : farben.unverb}`,
          borderRadius: 14,
          padding: "16px 0",
          marginBottom: 12,
        }}
      >
        <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("BAUMHÖHE")}</div>
        <div
          style={{
            fontSize: 44,
            fontWeight: 800,
            color: hoehe == null ? farben.muted : farben.unverb,
            lineHeight: 1.1,
          }}
        >
          {hoehe == null ? "–" : `${nk2(hoehe)} m`}
        </div>
        {hoehe != null && (
          <div style={{ fontSize: 11, color: farben.muted, marginTop: 4 }}>
            {t("±{m} m bei 5 % Fehler in der Entfernung", {
              m: nk1(hoehe * 0.05),
            })}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <button
          onClick={() => {
            setUnten(null);
            setOben(null);
            setUntenText("");
            setObenText("");
          }}
          style={{ ...knopf(false), flex: 1 }}
        >
          {t("Zurücksetzen")}
        </button>
        <button
          /* Auf den Zentimeter, nicht auf 0,1 m: Bei Verjuengung um 0,5 m
             machte das Runden aus 0,46 m 0,5 m - fast 10 % zu hoch. */
          onClick={() => hoehe != null && onUebernehmen(Math.round(hoehe * 100) / 100)}
          disabled={hoehe == null}
          style={{
            ...knopf(false),
            flex: 2,
            background: hoehe == null ? "transparent" : farben.unverb,
            color: hoehe == null ? farben.muted : farben.bg,
            border: `1px solid ${hoehe == null ? farben.line : farben.unverb}`,
            fontWeight: 700,
            cursor: hoehe == null ? "default" : "pointer",
          }}
        >
          {/* Wo der Wert gleich dort landet, wo er hingehoert, sagt der
              Knopf das auch - sonst sucht man anschliessend nach dem
              zweiten Schritt, den es nicht mehr gibt. */}
          {uebernehmenText ?? t("Übernehmen")}
        </button>
      </div>

      {!eintippen && (
        <button
          onClick={() => setVonHand(true)}
          style={{
            width: "100%",
            background: "transparent",
            border: "none",
            color: farben.muted,
            fontSize: 11,
            marginTop: 14,
            cursor: "pointer",
          }}
        >
          {t("Winkel lieber eintippen")}
        </button>
      )}

      {/* Der Hinweis zur Peilrichtung steht nur da, wo er gebraucht wird:
          beim Peilen ohne Kamerabild. Beim Eintippen von Winkeln hilft er
          nicht, und sechs Zeilen Text schieben die Knoepfe nach unten.
          Alles Uebrige steht in "So geht's" - aufgeklappt, wer es will. */}
      {kamera === "nein" && !eintippen && !messungSteht && (
        <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.5, marginTop: 16 }}>
          {t(
            "Ohne Kamerabild gilt: Der Winkel gehört zu der Richtung, in die die Rückkamera zeigt – also senkrecht zur Bildschirmfläche, nicht entlang der Oberkante.",
          )}
        </div>
      )}

      <ArEntfernung
        offen={arOffen}
        onSchliessen={() => {
          setArOffen(false);
          setSchaetzenAn(true);
        }}
        onUebernehmen={(meter) => {
          setEntfernung(String(meter));
          setArOffen(false);
        }}
      />
    </div>
  );
}
