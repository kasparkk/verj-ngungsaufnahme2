/* Die Anleitung, je Arbeitsbereich und Sprache.

   Eigene Datei statt Woerterbuch: Das sind ganze Absaetze, keine
   Oberflaechentexte - einzeln uebersetzt wuerde das Woerterbuch
   unlesbar. Deshalb steht jede Sprache hier vollstaendig nebeneinander;
   pruefungen/anleitung.mjs prueft, dass beide gleich aufgebaut sind.

   Knopfnamen in „…“ muessen so heissen wie in der App. */

export const ANLEITUNG = {
  verjuengung: {
    de: [
      {
        titel: "Vor dem Zählen",
        punkte: [
          "Beim ersten Öffnen deine Person wählen: „Anonym (A–Z)“ mit einem Buchstaben oder „Mit Namen“, gemerkte Namen stehen zum Antippen da. Ohne Person wird nichts mit der Datenbank abgeglichen.",
          "Abteilung (Name oder Nummer) und die Fläche des Probekreises in m² eintragen, dann „Fertig“. Danach steht alles als eine Zeile oben, „ändern“ öffnet es wieder.",
          "Datum prüfen: Steht das Blatt nicht auf heute, erscheint ein gelber Hinweis. Zählst du für heute, „Auf heute umstellen“ antippen. Trägst du bewusst einen anderen Tag nach, den Tag darunter mit Ja bestätigen – dann bleibt nur eine schmale Zeile.",
        ],
      },
      {
        titel: "Zählen",
        punkte: [
          "Ein neues Blatt fragt zuerst, was du zählst: Baumarten oder auch anderes, etwa Sträucher. Angeboten wird zum Antippen, was du zuletzt gezählt hast, alles andere trägst du dort ein. Auch unter „+ Art“ steht das zuletzt Gezählte bereit. Jede Art hat dann zwei Felder: verbissen und unverbissen. Irgendwo auf das Feld tippen zählt eine Pflanze dazu, auch mit Handschuh.",
          "„Verbiss mit erfassen“ über den Baumarten: Jedes neue Blatt startet ohne, zum Mitzählen anhaken. Ist es aus, gibt es ein Zählfeld je Art. Umschalten geht nur, solange auf dem Blatt noch nichts gezählt ist.",
          "Unten im Feld: „+5“ zählt fünf auf einmal, „−“ zieht eine ab, „✎“ öffnet ein Zahlenfeld zum Eintippen.",
          "Fehlt etwas: unten „+ Art“ antippen und eintragen. Entfernen geht erst, wenn es überall auf 0 steht.",
          "Das kurze Ticken beim Zählen lässt sich unter ⚙ ausschalten.",
        ],
      },
      {
        titel: "Probekreise und Standort",
        punkte: [
          "„Neuer Kreis“ legt den nächsten Probekreis an. Mit ‹ und › blätterst du zwischen den Kreisen.",
          "Im Kreis „📍 Standort erfassen“ antippen. Die Koordinate wird zum Kreis gespeichert, kopieren lässt sie sich unter „Mehr“.",
          "Unter „Mehr“: „Übersicht anzeigen“ zeigt alle Kreise als Tabelle, „Standorte anzeigen“ zeigt sie auf einer Lageskizze, auch ohne Netz.",
        ],
      },
      {
        titel: "Abgleich und Ergebnis",
        punkte: [
          "Sobald eine Person gewählt ist, gleicht die App jede Zahl von selbst mit der Datenbank ab. Ohne Netz bleibt alles auf dem Handy und wird nachgetragen. Den Stand zeigt die Leiste ganz unten.",
          "Unter „Mehr“: „Ergebnis aller Personen ansehen“ zeigt Pflanzen je Hektar und Verbiss, für alle zusammen oder nur eine Person.",
          "Ebenfalls unter „Mehr“: „Excel“ speichert die Aufnahme als Datei, „CSV“ kopiert sie zum Einfügen, „Geodaten“ speichert die Standorte für ein Kartenprogramm.",
          "Neues Handy oder Blatt verloren: Bei leerem Blatt holt „Zählung aus der Datenbank holen“ unter „Mehr“ die Zählung zurück.",
        ],
      },
      {
        titel: "Offline und als App",
        punkte: [
          "Die App einmal mit Netz öffnen, danach startet sie auch ohne Empfang.",
          "Android: Menü (drei Punkte) > „App installieren“. iPhone: Teilen-Symbol > „Zum Home-Bildschirm“.",
          "Auf dem iPhone unbedingt installieren: Sonst kann Safari die gespeicherten Zahlen nach einigen Tagen ohne Nutzung löschen.",
          "Bereiche, die du nicht brauchst, unter ⚙ ausblenden. Ihre Daten bleiben erhalten.",
        ],
      },
    ],
    en: [
      {
        titel: "Before counting",
        punkte: [
          "When you first open it, choose your person: “Anonymous (A–Z)” with a letter or “With name”, saved names are offered to tap. Without a person, nothing is synced with the database.",
          "Enter the compartment (name or number) and the sample plot area in m², then “Done”. After that it all shows as one line at the top, “change” opens it again.",
          "Check the date: if the sheet is not set to today, a yellow notice appears. If you are counting for today, tap “Switch to today”. If you are deliberately entering another day, confirm the day with Yes below – then only a thin line remains.",
        ],
      },
      {
        titel: "Counting",
        punkte: [
          "A new sheet first asks what you are counting: tree species or anything else, such as shrubs. What you counted last time is offered to tap, anything else you enter there. It is also offered under “+ Species”. Each type then has two fields: browsed and unbrowsed. Tapping anywhere on a field adds one plant, gloves work too.",
          "“Record browsing” above the species: every new sheet starts with it off, tick it to include browsing. When off, each species has one counter. You can only switch it while the sheet has no counts yet.",
          "At the bottom of the field: “+5” adds five at once, “−” removes one, “✎” opens a box to type the number.",
          "Missing something: tap “+ Species” at the bottom and enter it. You can only remove it once it is 0 everywhere.",
          "The short tick when counting can be switched off under ⚙.",
        ],
      },
      {
        titel: "Sample plots and location",
        punkte: [
          "“New plot” adds the next sample plot. Use ‹ and › to move between plots.",
          "Tap “📍 Record location” in the plot. The coordinate is saved with the plot, you can copy it under “More”.",
          "Under “More”: “Show overview” lists all plots as a table, “Show locations” shows them on a sketch map, also offline.",
        ],
      },
      {
        titel: "Sync and results",
        punkte: [
          "Once a person is chosen, the app syncs every number with the database by itself. Without signal everything stays on the phone and is sent later. The bar at the very bottom shows the status.",
          "Under “More”: “View the result for everyone” shows plants per hectare and browsing, for everyone together or one person.",
          "Also under “More”: “Excel” saves the survey as a file, “CSV” copies it for pasting, “Geodata” saves the locations for a mapping program.",
          "New phone or lost sheet: on an empty sheet, “Fetch the count from the database” under “More” brings the count back.",
        ],
      },
      {
        titel: "Offline and as an app",
        punkte: [
          "Open the app once with signal, after that it also starts without reception.",
          "Android: menu (three dots) > “Install app”. iPhone: share icon > “Add to Home Screen”.",
          "On iPhone, always install it: otherwise Safari may delete the saved counts after a few days without use.",
          "Hide areas you don't need under ⚙. Their data is kept.",
        ],
      },
    ],
  },

  baum: {
    de: [
      {
        titel: "Bestand und Verfahren",
        punkte: [
          "Ort bzw. Bestand und das Alter eintragen. Ein neuer Name fragt, ob eine neue Aufnahme beginnt oder nur umbenannt wird.",
          "Oben das Verfahren wählen: „Winkelzählprobe“ oder „Einzelbäume“.",
          "„📍 Standort erfassen“ speichert, wo gemessen wurde. Dann „Fertig“: Alles steht als eine Zeile oben, „ändern“ öffnet es wieder.",
        ],
      },
      {
        titel: "Winkelzählprobe",
        punkte: [
          "Baumarten wählen (die vom letzten Mal sind vorgewählt, eigene lassen sich eintragen), Zählfaktor einstellen, dann je Baumart die Bäume zählen, die mitzählen.",
          "Unsicher bei einem Baum: „Grenzstamm“ neben dem Zählfaktor. BHD und Entfernung eintragen (oder mit AR messen), die App sagt „zählt mit“ oder „zählt nicht“.",
          "Für den Vorrat mindestens eine Höhe messen: unter der Baumart die Zeile mit Höhen und BHD aufklappen.",
          "Unten stehen Grundfläche, Vorrat und Stämme je Hektar. Darunter „FÜR DIE ERTRAGSTAFEL“: je Baumart eine Zeile mit Alter, Mittelhöhe und Grundfläche, ⧉ kopiert sie, „Rechner ›“ führt zur Landesforst. Die CO₂-Zeile ist ein Richtwert aus dem Vorrat, mit Ästen und Wurzeln (Thünen-Institut); in jungen Beständen eher zu niedrig.",
        ],
      },
      {
        titel: "Einzelbäume",
        punkte: [
          "Rechts neben den Flächen steht die Größe der aktiven Fläche, ✎ ändert sie. Ohne Größe wird nicht auf Hektar hochgerechnet. „+“ neben den Flächen legt eine weitere an.",
          "Baumart antippen (die Reihe lässt sich seitlich wischen, „+ eigene“ für weitere), BHD in cm und Höhe in m eintragen, dann „+ Baum aufnehmen“.",
          "Das Ergebnis zeigt Vorrat, Grundfläche und Stämme je Hektar, je Fläche und für alle Flächen zusammen. Die CO₂-Zeile ist ein Richtwert aus dem Vorrat, mit Ästen und Wurzeln (Thünen-Institut); in jungen Beständen eher zu niedrig.",
        ],
      },
      {
        titel: "Höhe messen",
        punkte: [
          "„📐 Höhe messen“ öffnet den Sucher. Neigungssensor freigeben, wenn gefragt.",
          "Fadenkreuz auf die Spitze, „Spitze“ antippen. Dann auf den Stammfuß, „Fuß“ antippen.",
          "Die waagerechte Entfernung zum Baum eintragen. Ohne Maßband schätzt die App sie aus der Handyhöhe, das gilt aber nur auf ebenem Boden.",
          "„Übernehmen“ trägt die Höhe ein.",
        ],
      },
      {
        titel: "Formzahlen und Export",
        punkte: [
          "Unter „Mehr“: „Formzahlen anpassen“ ändert die Formzahl je Baumart, bei Bedarf nach Höhe gestaffelt. Dort lässt sich auch der Standort kopieren.",
          "Unter „Mehr“: „Excel“ speichert die Aufnahme, „Geodaten“ den Standort mit den Ergebnissen.",
        ],
      },
    ],
    en: [
      {
        titel: "Stand and method",
        punkte: [
          "Enter the site or stand and the age. A new name asks whether to start a new survey or only rename it.",
          "Choose the method at the top: “Angle count sampling” or “Individual trees”.",
          "“📍 Record location” saves where you measured. Then “Done”: it all shows as one line at the top, “change” opens it again.",
        ],
      },
      {
        titel: "Angle count sampling",
        punkte: [
          "Choose the species (last time's are preselected, you can add your own), set the basal area factor, then count the trees that are in for each species.",
          "Unsure about a tree: “Borderline tree” next to the basal area factor. Enter DBH and distance (or measure with AR), the app says “counts” or “does not count”.",
          "For volume, measure at least one height: open the row with heights and DBH under the species.",
          "Below are basal area, volume and stems per hectare. Below that, “FOR THE YIELD TABLE”: one row per species with age, mean height and basal area, ⧉ copies it, “Calculator ›” goes to the state forestry site. The CO₂ line is an estimate from the volume, including branches and roots (Thünen Institute); in young stands it tends to be too low.",
        ],
      },
      {
        titel: "Individual trees",
        punkte: [
          "The size of the active plot is shown to the right of the plots, ✎ changes it. Without a size nothing is scaled to hectares. “+” next to the plots adds another one.",
          "Tap the species (swipe the row sideways, “+ own” for more), enter DBH in cm and height in m, then “+ Record this tree”.",
          "The result shows volume, basal area and stems per hectare, per plot and for all plots together. The CO₂ line is an estimate from the volume, including branches and roots (Thünen Institute); in young stands it tends to be too low.",
        ],
      },
      {
        titel: "Measuring height",
        punkte: [
          "“📐 Measure the height” opens the viewfinder. Allow the tilt sensor if asked.",
          "Aim the crosshair at the top, tap “Top”. Then at the stem base, tap “Base”.",
          "Enter the horizontal distance to the tree. Without a tape, the app estimates it from the phone height, but only on level ground.",
          "“Use value” enters the height.",
        ],
      },
      {
        titel: "Form factors and export",
        punkte: [
          "Under “More”: “Adjust form factors” changes the form factor per species, staggered by height if needed. You can also copy the location there.",
          "Under “More”: “Excel” saves the survey, “Geodata” the location with the results.",
        ],
      },
    ],
  },

  monitoring: {
    de: [
      {
        titel: "Aufbau",
        punkte: [
          "Drei Reiter: „Kopf“ für die Angaben zum Punkt, „Pflanzen“ für die Aufnahme, „Auswertung“ für das Ergebnis.",
          "Unter „Mehr“: „Sollpunkte aus dem Geoprogramm laden“ (GeoJSON, CSV, GPX oder KML). Mit „+“ neben den Punkten geht es auch von Hand.",
          "Oben stehen die Punkte in einer Zeile, abgeschlossene mit ✓, darunter wie viele fertig sind. Am Reiter „Pflanzen“ steht gleich die Zahl.",
        ],
      },
      {
        titel: "Kopf (A bis D)",
        punkte: [
          "Die Abschnitte A bis D klappen per Tipp auf und zeigen zugeklappt, wie viele Angaben noch offen sind. A: Name, Gebiet, Probekreis-Radius. Zum Sollpunkt führt „➤ Entfernung und Richtung zum Sollpunkt“. Bei der Ist-Position oben die Quelle wählen: „📍 Handy“ mittelt bis zu 30 Sekunden (erneutes Tippen übernimmt sofort), „✎ Messstab“ zum Eintippen von Rechts- und Hochwert (UTM 33N), „📶 Bluetooth“ übernimmt die Position direkt vom Messstab. Beim Referenzbaum holt „📶 Abstand vom Vertex übernehmen“ die nächste Vertex-Messung.",
          "Liegt der Punkt woanders als geplant: „Punkt als verlegt vermerken“. Einen Referenzbaum mit BHD, Winkel und Abstand eintragen.",
          "B: Ziel-Profil und Verbissziele. C: Bestandesbeschreibung, daraus ergibt sich „Verjüngungsfreundlich“.",
          "D: Zielbaumarten. Nur aktive Baumarten stehen bei der Pflanzenaufnahme zur Wahl.",
        ],
      },
      {
        titel: "Pflanzen",
        punkte: [
          "„+ Pflanze aufnehmen“: Baumart, Höhenklasse und Merkmale (z. B. verbissen) wählen, dann speichern.",
          "Eine Pflanze antippen, um sie zu ändern oder zu löschen.",
          "Ist alles vollständig: „Punkt abschließen“.",
        ],
      },
      {
        titel: "Auswertung und Export",
        punkte: [
          "Die Auswertung zeigt Pflanzen je Hektar und den Verbiss je Zielbaumartengruppe, mit Ampel: VZ1 tolerierbar, VZ2 kritisch, VZ3 nicht akzeptabel.",
          "Unter „Mehr“: „Excel“, „CSV“ und „Geodaten“ speichern die Aufnahme, dort lässt sich auch ein Punkt löschen.",
          "Alles bleibt auf dem Handy gespeichert, auch ohne Netz.",
        ],
      },
    ],
    en: [
      {
        titel: "Layout",
        punkte: [
          "Three tabs: “General” for the point details, “Plants” for recording, “Summary” for the result.",
          "Under “More”: “Load target points from your GIS” (GeoJSON, CSV, GPX or KML). “+” next to the points also works by hand.",
          "The points are shown in one row at the top, completed ones with ✓, and below how many are done. The “Plants” tab shows the count.",
        ],
      },
      {
        titel: "General (A to D)",
        punkte: [
          "Sections A to D open with a tap and, when closed, show how many entries are still open. A: name, area, sample plot radius. “➤ Distance and bearing to the target point” guides you there. For the actual position, pick the source at the top: “📍 Phone” averages for up to 30 seconds (tapping again takes it right away), “✎ GNSS pole” to type in easting and northing (UTM 33N), “📶 Bluetooth” takes the position straight from the pole. For the reference tree, “📶 Take distance from the Vertex” fills in the next Vertex measurement.",
          "If the point lies elsewhere than planned: “Note the point as relocated”. Enter a reference tree with DBH, angle and distance.",
          "B: target profile and browsing targets. C: stand description, which gives “Favourable for regeneration”.",
          "D: target tree species. Only active species can be chosen when recording plants.",
        ],
      },
      {
        titel: "Plants",
        punkte: [
          "“+ Record plant”: choose species, height class and features (e.g. browsed), then save.",
          "Tap a plant to change or delete it.",
          "When everything is complete: “Complete the point”.",
        ],
      },
      {
        titel: "Summary and export",
        punkte: [
          "The summary shows plants per hectare and browsing per target species group, with a traffic light: VZ1 tolerable, VZ2 critical, VZ3 not acceptable.",
          "Under “More”: “Excel”, “CSV” and “Geodata” save the survey, and you can delete a point there.",
          "Everything stays saved on the phone, even without signal.",
        ],
      },
    ],
  },
  daten: {
    de: [
      {
        titel: "Alle Aufnahmen",
        punkte: [
          "Hier steht alles, was auf diesem Handy aufgenommen ist: Zählblätter, Baummessungen und Monitoring-Punkte, nach Tag sortiert. Oben lässt sich nach Bereich filtern.",
          "Ein Tipp öffnet den Eintrag in seinem Bereich. Ein Zählblatt von einem anderen Tag geht direkt auf, ohne gelbe Rückfrage. Eine ältere Baummessung wird wieder zur laufenden, die bisherige kommt dafür in die Liste.",
          "„⤓ Alles sichern (Datei)“ speichert alle Aufnahmen als eine Datei, z. B. vor einem Handywechsel. Mit „Auswählen“ lassen sich Einträge ankreuzen und löschen, nur auf diesem Handy, die Datenbank bleibt unberührt.",
        ],
      },
    ],
    en: [
      {
        titel: "All recordings",
        punkte: [
          "Everything recorded on this phone is listed here: counting sheets, tree measurements and monitoring points, sorted by day. Filter by area at the top.",
          "A tap opens the entry in its area. A counting sheet from another day opens directly, without the yellow question. An older tree measurement becomes the current one again, and the current one moves into the list.",
          "“⤓ Back up everything (file)” saves all recordings as one file, e.g. before switching phones. With “Select” you can tick entries and delete them, only on this phone, the database stays untouched.",
        ],
      },
    ],
  },
};
