/* Gespeichertes CO2 aus dem Vorrat.

   Faktor = t CO2 je Festmeter Derbholz, ganzer Baum samt Aesten und Wurzeln.
   Abgeleitet aus den Kohlenstoff-Ertragstafeln (Thuenen Working Paper 239,
   2024): dort steht je Alter Vorrat neben t CO2/ha. Gemittelt ueber
   60 bis 120 Jahre. Juengere Bestaende speichern je Festmeter mehr, die Zahl
   ist dort also eher zu niedrig.

   Fuer Arten ohne eigene Tafel gilt der Faktor der naechsten Tafelart, mit
   der Raumdichte umgerechnet (Knigge & Schulz 1966): Laerche ueber Kiefer,
   Ahorn/Esche und Birke/Erle/Linde/Pappel ueber Buche. Tanne wie Fichte. */
const CO2_JE_FM = {
  Fichte: 0.87,
  Kiefer: 1.0,
  Tanne: 0.87,
  Douglasie: 0.96,
  Lärche: 1.13,
  Buche: 1.4,
  Eiche: 1.4,
  Birke: 1.15,
  Erle: 1.15,
  Esche: 1.38,
  Ahorn: 1.38,
  Linde: 1.15,
  Pappel: 1.15,
};

// 50 % der Trockenmasse sind Kohlenstoff, 1 t C entspricht 3,664 t CO2.
const CO2_JE_T_BIOMASSE = 0.5 * 3.664;

/* posten: [{ art, fm }]. Selbst eingetragene Arten haben keinen Faktor; sie
   werden nicht geraten, sondern in `ohneFaktor` genannt. */
export function kohlenstoff(posten) {
  let co2 = 0;
  const ohneFaktor = new Set();
  for (const { art, fm } of posten) {
    if (!(fm > 0)) continue;
    if (CO2_JE_FM[art]) co2 += fm * CO2_JE_FM[art];
    else ohneFaktor.add(art);
  }
  return { co2, biomasse: co2 / CO2_JE_T_BIOMASSE, ohneFaktor: [...ohneFaktor] };
}
