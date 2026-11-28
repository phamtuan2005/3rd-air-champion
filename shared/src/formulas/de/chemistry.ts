import type { SheetTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
// German schools write K_S and pK_S for the acid constant and K_W for water,
// E for absorbance (Extinktion) and ΔE for the cell voltage, so those entries
// override the LaTeX.
const tex = String.raw;

export const CHEMISTRY_DE: SheetTranslation = {
  "atoms-bonding": {
    name: "Atombau und Bindung",
    description: "Aufbau der Atome, Elektronenschalen, Isotope und Bindungsart.",
    formulas: {
      "Mass number": { name: "Massenzahl", symbols: tex`$Z$ Protonen (Ordnungszahl), $N$ Neutronen` },
      "Isotope notation": {
        name: "Schreibweise für Isotope",
        note: tex`Zum Beispiel sind $\ce{^{12}_{6}C}$ und $\ce{^{14}_{6}C}$ Isotope des Kohlenstoffs.`,
      },
      Ions: { name: "Ionenladung", latex: tex`\text{Ladung} = \text{Protonen} - \text{Elektronen}` },
      "Maximum electrons in shell n": { name: "Höchstzahl der Elektronen in Schale n" },
      "Relative atomic mass from isotopes": {
        name: "Mittlere Atommasse aus Isotopen",
        symbols: tex`$x_i$ Häufigkeit des Isotops $i$ als Anteil, $m_i$ seine relative Isotopenmasse`,
      },
      "Formal charge": {
        name: "Formalladung",
        latex: tex`\text{FL} = V - L - \tfrac{1}{2}B`,
        symbols: tex`$V$ Valenzelektronen des freien Atoms, $L$ Elektronen in freien Elektronenpaaren, $B$ Bindungselektronen`,
      },
      "Bond character from electronegativity": {
        name: "Bindungsart aus der Elektronegativität",
        note: "Faustregel auf der Pauling-Skala: unter 0,5 unpolare Atombindung, 0,5 bis 1,7 polare Atombindung, über 1,7 überwiegend Ionenbindung. Die Grenzen sind eine Konvention, nicht scharf.",
      },
    },
  },
  amounts: {
    name: "Stoffmenge und Stöchiometrie",
    description: "Mol, molare Masse, Konzentration, Umsatzberechnungen und Ausbeute.",
    formulas: {
      "Amount from mass": {
        name: "Stoffmenge aus der Masse",
        symbols: tex`$n$ Stoffmenge (mol), $m$ Masse (g), $M$ molare Masse (g/mol)`,
      },
      "Amount from number of particles": { name: "Stoffmenge aus der Teilchenzahl" },
      Concentration: { name: "Stoffmengenkonzentration", symbols: tex`$c$ in mol/L, $V$ in Litern` },
      "Mass concentration": { name: "Massenkonzentration", symbols: tex`in g/L; $\beta = c \cdot M$` },
      "Molar volume of a gas": {
        name: "Molares Volumen eines Gases",
        symbols: tex`$V_\text{m} = 22{,}4$ L/mol bei 0 °C und 101,3 kPa; $24{,}5$ L/mol bei 25 °C und 101,3 kPa`,
      },
      "Reacting ratios": {
        name: "Stoffmengenverhältnis",
        symbols: tex`$\nu$ Koeffizient in der ausgeglichenen Reaktionsgleichung`,
        note: "Die Reaktionsgleichung verknüpft Stoffmengen, nie Massen. Rechne zuerst in Mol um.",
      },
      Dilution: { name: "Verdünnen" },
      "Mass fraction": { name: "Massenanteil", latex: tex`w(\mathrm{X}) = \frac{m(\mathrm{X})}{m_\text{gesamt}}` },
      "Mass fraction of an element in a compound": {
        name: "Massenanteil eines Elements in einer Verbindung",
        symbols: tex`$N_\mathrm{E}$ Anzahl der Atome des Elements in der Formel`,
      },
      "Percentage yield": {
        name: "Ausbeute",
        latex: tex`\text{Ausbeute} = \frac{\text{tatsächliche Stoffmenge}}{\text{theoretische Stoffmenge}} \cdot 100\,\%`,
      },
      "Atom economy": {
        name: "Atomökonomie",
        latex: tex`\text{Atomökonomie} = \frac{\nu \cdot M(\text{Zielprodukt})}{\sum \nu_i \cdot M(\text{Edukt}_i)} \cdot 100\,\%`,
      },
    },
  },
  gases: {
    name: "Gase",
    description: "Die Zustandsgleichung idealer Gase und Gasgemische.",
    formulas: {
      "Ideal gas law": {
        name: "Zustandsgleichung idealer Gase",
        note: tex`Durchgehend SI-Einheiten: $p$ in Pa, $V$ in m³, $T$ in K. Mit $p$ in bar und $V$ in L gilt $R = 0{,}08314\ \text{L bar mol}^{-1}\text{K}^{-1}$.`,
      },
      "Combined gas law": { name: "Allgemeine Gasgleichung" },
      "Density of a gas": { name: "Dichte eines Gases" },
      "Dalton's law of partial pressures": {
        name: "Partialdrücke (Dalton)",
        latex: tex`p_\text{gesamt} = p_1 + p_2 + \ldots \qquad p_i = x_i\,p_\text{gesamt}`,
        symbols: tex`$x_i$ Stoffmengenanteil des Gases $i$`,
      },
      "Graham's law of effusion": { name: "Effusion (Graham)" },
    },
  },
  energetics: {
    name: "Energetik und Thermodynamik",
    description: "Reaktionsenthalpien, Satz von Hess, Bindungsenthalpien, Entropie und freie Enthalpie.",
    formulas: {
      "Heat measured in calorimetry": { name: "Wärme aus der Kalorimetrie", symbols: tex`Für Wasser ist $c = 4{,}18$ J/(g·K)` },
      "Enthalpy change from calorimetry": {
        name: "Reaktionsenthalpie aus der Kalorimetrie",
        note: "Das Minuszeichen: Erwärmt sich die Lösung, hat die Reaktion Wärme abgegeben und ΔH ist negativ.",
      },
      "Hess's law with enthalpies of formation": {
        name: "Satz von Hess mit Bildungsenthalpien",
        latex: tex`\Delta_\text{r}H^\circ = \sum \nu\,\Delta_\text{f}H^\circ(\text{Produkte}) - \sum \nu\,\Delta_\text{f}H^\circ(\text{Edukte})`,
        note: tex`$\Delta_\text{f}H^\circ$ eines Elements in seinem Standardzustand ist null.`,
      },
      "Hess's law with enthalpies of combustion": {
        name: "Satz von Hess mit Verbrennungsenthalpien",
        latex: tex`\Delta_\text{r}H^\circ = \sum \nu\,\Delta_\text{c}H^\circ(\text{Edukte}) - \sum \nu\,\Delta_\text{c}H^\circ(\text{Produkte})`,
        note: "Edukte minus Produkte: umgekehrt wie bei den Bildungsenthalpien.",
      },
      "Enthalpy change from bond enthalpies": {
        name: "Reaktionsenthalpie aus Bindungsenthalpien",
        // "gespaltene Bindungen" in full ran past the edge of a phone screen even
        // at the smallest size a formula is shrunk to; the name says "Bindungs-".
        latex: tex`\Delta_\text{r}H \approx \sum E(\text{gespalten}) - \sum E(\text{gebildet})`,
        note: "Verwendet mittlere Bindungsenthalpien für Gase, das Ergebnis ist also nur ein Näherungswert.",
      },
      "Entropy change of a reaction": {
        name: "Reaktionsentropie",
        latex: tex`\Delta_\text{r}S^\circ = \sum \nu\,S^\circ(\text{Produkte}) - \sum \nu\,S^\circ(\text{Edukte})`,
      },
      "Entropy change of the surroundings": { name: "Entropieänderung der Umgebung", latex: tex`\Delta S_\text{Umg} = -\frac{\Delta H}{T}` },
      "Gibbs energy": {
        name: "Gibbs-Helmholtz-Gleichung",
        note: "Eine Reaktion läuft freiwillig ab, wenn ΔG < 0 ist. Die Entropie steht meist in J/(K·mol), die Enthalpie in kJ/mol: vor dem Subtrahieren umrechnen.",
      },
      "Gibbs energy and the equilibrium constant": { name: "Freie Enthalpie und Gleichgewichtskonstante" },
    },
  },
  kinetics: {
    name: "Reaktionsgeschwindigkeit (Kinetik)",
    description: "Reaktionsgeschwindigkeit, Geschwindigkeitsgesetze, Halbwertszeit und Einfluss der Temperatur. [X] ist die Konzentration von X, auch c(X) geschrieben.",
    formulas: {
      "Rate of reaction": {
        name: "Reaktionsgeschwindigkeit",
        symbols: tex`$\mathrm{A}$ ein Edukt, $\mathrm{P}$ ein Produkt, $\nu$ ihre Koeffizienten`,
      },
      "Rate law": {
        name: "Geschwindigkeitsgesetz",
        symbols: tex`$k$ Geschwindigkeitskonstante, Gesamtordnung $m + n$`,
        note: "Die Reaktionsordnungen werden experimentell bestimmt, nicht aus den Koeffizienten der Gleichung.",
      },
      "Zero order": { name: "Reaktion nullter Ordnung" },
      "First order": {
        name: "Reaktion erster Ordnung",
        note: "Die Halbwertszeit einer Reaktion erster Ordnung hängt nicht von der Konzentration ab.",
      },
      "Second order": { name: "Reaktion zweiter Ordnung", note: tex`Für $v = k[\mathrm{A}]^2$.` },
      "Arrhenius equation": {
        name: "Arrhenius-Gleichung",
        symbols: tex`$A$ präexponentieller Faktor, $E_\text{a}$ Aktivierungsenergie (J/mol)`,
      },
      "Rate constants at two temperatures": {
        name: "Geschwindigkeitskonstanten bei zwei Temperaturen",
        note: "RGT-Regel als Faustregel: Viele Reaktionen laufen bei 10 K höherer Temperatur zwei- bis viermal so schnell.",
      },
    },
  },
  equilibrium: {
    name: "Chemisches Gleichgewicht",
    description: "Gleichgewichtskonstanten, Reaktionsquotient und Löslichkeit.",
    formulas: {
      "Law of mass action": {
        name: "Massenwirkungsgesetz",
        note: "Nur Gleichgewichtskonzentrationen. Feststoffe und reine Flüssigkeiten (auch Wasser als Lösemittel) werden weggelassen.",
      },
      "Equilibrium constant with pressures": {
        name: "Gleichgewichtskonstante mit Partialdrücken",
        symbols: tex`$\Delta n$ Stoffmenge der gasförmigen Produkte minus die der gasförmigen Edukte; $R = 0{,}08314$ L·bar/(mol·K), wenn $K_p$ in bar und $K_c$ in mol/L angegeben ist`,
      },
      "Reaction quotient": {
        name: "Reaktionsquotient",
        latex: tex`Q < K \Rightarrow \text{Hinreaktion} \qquad Q > K \Rightarrow \text{Rückreaktion} \qquad Q = K \Rightarrow \text{Gleichgewicht}`,
        symbols: tex`$Q$ ist wie $K$ aufgebaut, verwendet aber die momentanen Konzentrationen`,
      },
      "Changing the equation": {
        name: "Umformen der Reaktionsgleichung",
        latex: tex`K_\text{umgekehrt} = \frac{1}{K} \qquad K_{\text{mal } n} = K^n`,
        note: "Die Gleichung rückwärts schreiben kehrt K um; alle Koeffizienten verdoppeln quadriert K.",
      },
      "Solubility product": {
        name: "Löslichkeitsprodukt",
        latex: tex`\ce{A_{x}B_{y}(s) <=> x A^{y+}(aq) + y B^{x-}(aq)} \qquad K_\text{L} = [\mathrm{A}^{y+}]^x\,[\mathrm{B}^{x-}]^y`,
        note: "Ein Niederschlag bildet sich, wenn das Ionenprodukt das Löslichkeitsprodukt übersteigt.",
      },
      "Solubility of a 1:1 and a 1:2 salt": {
        name: "Löslichkeit eines 1:1- und eines 1:2-Salzes",
        latex: tex`\ce{AB}: s = \sqrt{K_\text{L}} \qquad \ce{AB2}: s = \sqrt[3]{\frac{K_\text{L}}{4}}`,
      },
    },
  },
  "acids-bases": {
    name: "Säuren und Basen",
    description: "pH-Wert, Säure- und Basenkonstanten, Puffer und Titration. Werte für 25 °C.",
    formulas: {
      "Autoprotolysis of water": {
        name: "Autoprotolyse des Wassers",
        latex: tex`\ce{2H2O <=> H3O+ + OH-} \qquad K_\text{W} = [\ce{H3O+}][\ce{OH-}] = 1.0 \times 10^{-14}\ \text{mol}^2\,\text{L}^{-2}`,
      },
      "pH and pOH": { name: "pH- und pOH-Wert" },
      "Back from pH": { name: "Konzentration aus dem pH-Wert" },
      "Acid constant": {
        name: "Säurekonstante",
        latex: tex`\ce{HA + H2O <=> H3O+ + A-} \qquad K_\text{S} = \frac{[\ce{H3O+}][\ce{A-}]}{[\ce{HA}]} \qquad \text{p}K_\text{S} = -\lg K_\text{S}`,
        note: tex`Je kleiner der $\text{p}K_\text{S}$-Wert, desto stärker die Säure.`,
      },
      "Conjugate acid–base pair": {
        name: "Korrespondierendes Säure-Base-Paar",
        latex: tex`K_\text{S} \cdot K_\text{B} = K_\text{W} \qquad \text{p}K_\text{S} + \text{p}K_\text{B} = 14`,
      },
      "pH of a strong acid": {
        name: "pH-Wert einer starken Säure",
        note: "Für eine vollständig protolysierte einprotonige Säure, ab etwa 10⁻⁶ mol/L.",
      },
      "pH of a weak acid": {
        name: "pH-Wert einer schwachen Säure",
        latex: tex`\text{pH} = \tfrac{1}{2}\left(\text{p}K_\text{S} - \lg c_0\right)`,
        note: "Näherung: gilt, wenn nur ein kleiner Teil der Säure protolysiert (weniger als etwa 5 %).",
      },
      "pH of a weak base": {
        name: "pH-Wert einer schwachen Base",
        latex: tex`\text{pOH} = \tfrac{1}{2}\left(\text{p}K_\text{B} - \lg c_0\right) \qquad \text{pH} = 14 - \text{pOH}`,
      },
      "Buffer (Henderson–Hasselbalch)": {
        name: "Puffer (Henderson-Hasselbalch)",
        latex: tex`\text{pH} = \text{p}K_\text{S} + \lg\frac{[\ce{A-}]}{[\ce{HA}]}`,
        note: tex`Am Halbäquivalenzpunkt einer Titration ist $[\ce{A-}] = [\ce{HA}]$, also $\text{pH} = \text{p}K_\text{S}$.`,
      },
      "Titration at the equivalence point": {
        name: "Titration am Äquivalenzpunkt",
        latex: tex`z_\text{S}\,c_\text{S}\,V_\text{S} = z_\text{B}\,c_\text{B}\,V_\text{B}`,
        symbols: tex`$z$ abgegebene oder aufgenommene Protonen pro Formeleinheit, z. B. $z = 2$ für $\ce{H2SO4}$`,
      },
    },
  },
  redox: {
    name: "Redoxreaktionen und Elektrochemie",
    description: "Teilgleichungen, Zellspannung, Nernst-Gleichung und Elektrolyse.",
    formulas: {
      "Oxidation (loss of electrons)": { name: "Oxidation (Elektronenabgabe)" },
      "Reduction (gain of electrons)": { name: "Reduktion (Elektronenaufnahme)" },
      "Standard cell potential": {
        name: "Standard-Zellspannung",
        latex: tex`\Delta E^\circ = E^\circ_\text{Kathode} - E^\circ_\text{Anode}`,
        note: "Kathode: Reduktion. Anode: Oxidation. Die Standardpotentiale aus der Tabelle unverändert einsetzen, ohne Vorzeichen umzudrehen.",
      },
      "Nernst equation": { name: "Nernst-Gleichung", symbols: tex`$z$ übertragene Elektronen in der Teilgleichung` },
      "Nernst equation at 25 °C": {
        name: "Nernst-Gleichung bei 25 °C",
        note: "Feststoffe und Wasser fehlen im Quotienten, wie in einer Gleichgewichtskonstante.",
      },
      "Hydrogen electrode": { name: "Wasserstoffelektrode", note: "Bei 25 °C und einem Wasserstoffdruck von 1 bar." },
      "Concentration cell": { name: "Konzentrationszelle" },
      "Cell potential and Gibbs energy": { name: "Zellspannung und freie Enthalpie", latex: tex`\Delta G^\circ = -zF\,\Delta E^\circ` },
      Charge: { name: "Ladung" },
      "Faraday's law of electrolysis": { name: "Faradaysche Gesetze", symbols: tex`$F = 96\,485$ C/mol, $t$ in Sekunden` },
    },
  },
  organic: {
    name: "Organische Chemie",
    description: "Allgemeine Summenformeln der homologen Reihen und die wichtigsten Reaktionen.",
    formulas: {
      Alkanes: { name: "Alkane" },
      "Alkenes and cycloalkanes": { name: "Alkene und Cycloalkane" },
      Alkynes: { name: "Alkine" },
      Alcohols: { name: "Alkohole (Alkanole)" },
      "Carboxylic acids": { name: "Carbonsäuren", note: tex`$n = 0$ ergibt Methansäure, $\ce{HCOOH}$.` },
      "Degree of unsaturation": {
        name: "Doppelbindungsäquivalente",
        latex: tex`\text{DBÄ} = \frac{2C + 2 + N - H - X}{2}`,
        symbols: tex`$C$, $H$, $N$, $X$ Anzahl der Kohlenstoff-, Wasserstoff-, Stickstoff- und Halogenatome. Sauerstoff zählt nicht.`,
        note: "Jeder Ring und jede Doppelbindung zählt 1, eine Dreifachbindung 2.",
      },
      "Complete combustion of an alkane": { name: "Vollständige Verbrennung eines Alkans" },
      "Addition to an alkene": {
        name: "Addition an ein Alken",
        note: "Die Entfärbung von Bromwasser ist der Nachweis für C=C-Doppelbindungen.",
      },
      "Substitution in an alkane": { name: "Radikalische Substitution an einem Alkan", latex: tex`\ce{CH4 + Cl2 ->[Licht] CH3Cl + HCl}` },
      Esterification: {
        name: "Veresterung",
        note: "Säurekatalysiert und umkehrbar: Entzieht man Wasser, verschiebt sich das Gleichgewicht zum Ester.",
      },
      "Oxidation of a primary alcohol": {
        name: "Oxidation eines primären Alkohols",
        latex: tex`\text{primärer Alkohol} \rightarrow \text{Aldehyd} \rightarrow \text{Carbonsäure}`,
        note: "Sekundäre Alkohole werden zu Ketonen oxidiert; tertiäre lassen sich kaum oxidieren.",
      },
    },
  },
  analysis: {
    name: "Analytik und Spektroskopie",
    description: "Photometrie, Chromatographie und die Energie des Lichts.",
    formulas: {
      "Beer–Lambert law": {
        name: "Lambert-Beer-Gesetz",
        latex: tex`E = \lg\frac{I_0}{I} = \varepsilon\,c\,d`,
        symbols: tex`$E$ Extinktion, $\varepsilon$ molarer Extinktionskoeffizient (L/(mol·cm)), $c$ Konzentration (mol/L), $d$ Schichtdicke (cm)`,
        note: "Nur für verdünnte Lösungen linear.",
      },
      "Retention factor": {
        name: "Retentionsfaktor",
        latex: tex`R_\text{f} = \frac{\text{Laufstrecke der Substanz}}{\text{Laufstrecke der Fließmittelfront}}`,
        note: "Beide ab der Startlinie gemessen. Der Wert liegt immer zwischen 0 und 1.",
      },
      "Energy of light": { name: "Energie des Lichts" },
      Wavenumber: { name: "Wellenzahl", symbols: tex`Meist in cm⁻¹, wie in IR-Spektren` },
    },
  },
  constants: {
    name: "Konstanten",
    description: "Gerundete Werte, genug für Schule und erstes Studienjahr.",
    formulas: {
      "Avogadro constant": { name: "Avogadro-Konstante" },
      "Molar gas constant": { name: "Universelle Gaskonstante" },
      "Faraday constant": { name: "Faraday-Konstante" },
      "Elementary charge": { name: "Elementarladung" },
      "Planck constant": { name: "Plancksches Wirkungsquantum" },
      "Speed of light": { name: "Lichtgeschwindigkeit" },
      "Ionic product of water at 25 °C": {
        name: "Ionenprodukt des Wassers bei 25 °C",
        latex: tex`K_\text{W} = 1.0 \times 10^{-14}\ \text{mol}^2\,\text{L}^{-2}`,
      },
      "Molar volume of a gas": { name: "Molares Volumen eines Gases", note: "Beide bei 101,3 kPa." },
      "Specific heat capacity of water": { name: "Spezifische Wärmekapazität von Wasser" },
      "Atomic mass unit": { name: "Atomare Masseneinheit" },
    },
  },
};
