import type { PracticeTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
const tex = String.raw;
const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n\n");

// The German chemistry set, keyed by problem id. Numbers are written the German
// way by hand, and every answer has to give the same values as the English —
// practice.test.ts compares them.
//
// Symbols follow the German formula sheet: K_S and pK_S for the acid constant,
// K_B for the base constant, K_W for water, K_L for the solubility product,
// E and d in the Lambert–Beer law, ΔE° for the cell voltage, FL for formal
// charge and DBÄ for the degree of unsaturation.
export const CHEMISTRY_PRACTICE_DE: PracticeTranslation = {
  "atoms-bonding": {
    "atoms-bonding-1": {
      problem: tex`Wie viele Protonen, Neutronen und Elektronen hat das Chlorid-Ion $\ce{^{37}_{17}Cl-}$?`,
      hint: "Die untere Zahl sind die Protonen, die obere Protonen plus Neutronen. Das Minus ist ein zusätzliches Elektron.",
      answer: tex`$17$ Protonen, $20$ Neutronen, $18$ Elektronen`,
      solution: steps(
        tex`Die Ordnungszahl ist $17$, also gibt es $17$ Protonen.`,
        tex`Neutronen: Massenzahl minus Protonen, $37 - 17 = 20$.`,
        tex`Ein neutrales Atom hätte $17$ Elektronen. Die Ladung $-1$ heißt eins mehr: $18$ Elektronen.`,
      ),
    },
    "atoms-bonding-2": {
      problem: tex`Wie viele Elektronen passen höchstens in die dritte Schale? Wie viele Elektronen hat ein Magnesium-Ion $\ce{Mg^2+}$ (Magnesium hat die Ordnungszahl $12$)?`,
      hint: "Die Schale fasst 2n². Ein positives Ion hat Elektronen abgegeben.",
      answer: tex`$18$ Elektronen in der dritten Schale; $\ce{Mg^2+}$ hat $10$ Elektronen`,
      solution: steps(
        tex`Schalenkapazität: $2n^2 = 2\cdot 3^2 = 18$.`,
        tex`Ein Magnesiumatom hat $12$ Elektronen. Die Ladung $2+$ heißt, es hat $2$ davon abgegeben.`,
        tex`Also hat $\ce{Mg^2+}$ $12 - 2 = 10$ Elektronen, so viele wie Neon.`,
      ),
    },
    "atoms-bonding-3": {
      problem: tex`Natürliches Chlor besteht zu 75,77 % aus Chlor-35 (Isotopenmasse $34{,}969$) und zu 24,23 % aus Chlor-37 (Isotopenmasse $36{,}966$). Bestimme die relative Atommasse von Chlor.`,
      hint: "Ein gewichteter Mittelwert: Prozente in Anteile umrechnen und jeweils mit der Masse multiplizieren.",
      answer: tex`$A_\text{r} = 35{,}45$`,
      solution: steps(
        tex`Als Anteile: $0{,}7577$ und $0{,}2423$.`,
        tex`Gewichteter Mittelwert: $A_\text{r} = 0{,}7577\cdot 34{,}969 + 0{,}2423\cdot 36{,}966$.`,
        tex`Also $A_\text{r} = 26{,}496 + 8{,}957 = 35{,}45$.`,
        tex`Plausibel? Liegt zwischen $35$ und $37$, viel näher an $35$ – weil das meiste Chlor Chlor-35 ist.`,
      ),
    },
    "atoms-bonding-4": {
      problem: tex`Entscheide mit den Elektronegativitäten nach Pauling – H $2{,}20$, Na $0{,}93$, Cl $3{,}16$ –, welche Bindungsart in Chlorwasserstoff und in Natriumchlorid vorliegt.`,
      hint: "Bilde jeweils die Differenz und vergleich mit den groben Grenzen aus der Formelsammlung.",
      answer: tex`HCl: $\Delta\text{EN} = 0{,}96$, polare Atombindung; NaCl: $\Delta\text{EN} = 2{,}23$, überwiegend Ionenbindung`,
      solution: steps(
        tex`Chlorwasserstoff: $\Delta\text{EN} = 3{,}16 - 2{,}20 = 0{,}96$.`,
        tex`Das liegt zwischen $0{,}5$ und $1{,}7$: eine polare Atombindung, Chlor trägt die negative Teilladung.`,
        tex`Natriumchlorid: $\Delta\text{EN} = 3{,}16 - 0{,}93 = 2{,}23$.`,
        tex`Das liegt über $1{,}7$: überwiegend Ionenbindung, $\ce{Na+}$ und $\ce{Cl-}$.`,
      ),
    },
    "atoms-bonding-5": {
      problem: tex`Im Kohlenstoffmonoxid sind die Atome durch eine Dreifachbindung verbunden, und Kohlenstoff und Sauerstoff haben je ein freies Elektronenpaar. Bestimme die Formalladung jedes Atoms. Warum ist es überraschend, welches Atom negativ wird?`,
      hint: "Zähl für jedes Atom: Valenzelektronen, Elektronen in freien Paaren und die Hälfte der Bindungselektronen. Eine Dreifachbindung sind sechs Bindungselektronen.",
      answer: tex`Kohlenstoff $-1$, Sauerstoff $+1$ – die negative Ladung sitzt am weniger elektronegativen Atom`,
      solution: steps(
        tex`Formalladung: $\text{FL} = V - L - \tfrac{1}{2}B$. Jedes Atom hat $L = 2$ (ein freies Paar) und $B = 6$ (die Dreifachbindung).`,
        tex`Kohlenstoff hat $V = 4$: $\text{FL} = 4 - 2 - 3 = -1$.`,
        tex`Sauerstoff hat $V = 6$: $\text{FL} = 6 - 2 - 3 = +1$.`,
        tex`Probe: Die Ladungen ergeben zusammen $0$, wie es bei einem neutralen Molekül sein muss.`,
        tex`Sauerstoff ist elektronegativer, da würdest du das Minus erwarten. Formalladungen sind Buchhaltung aus der Lewis-Formel, nicht die echte Ladungsverteilung – und hier zeigen sie in die andere Richtung.`,
      ),
    },
    "atoms-bonding-6": {
      problem: tex`Bor hat zwei Isotope, Bor-10 (Isotopenmasse $10{,}013$) und Bor-11 (Isotopenmasse $11{,}009$), und die relative Atommasse $10{,}81$. Bestimme den prozentualen Anteil jedes Isotops.`,
      hint: "Dieselbe Formel für den gewichteten Mittelwert, nur rückwärts. Nenn einen Anteil x, der andere ist dann 1 − x.",
      answer: tex`20,0 % Bor-10 und 80,0 % Bor-11`,
      solution: steps(
        tex`Sei $x$ der Anteil von Bor-10, dann ist Bor-11 gleich $1 - x$.`,
        tex`Gewichteter Mittelwert: $10{,}013\,x + 11{,}009\,(1 - x) = 10{,}81$.`,
        tex`Ausmultiplizieren: $11{,}009 - 0{,}996\,x = 10{,}81$, also $0{,}996\,x = 0{,}199$ und $x = 0{,}200$.`,
        tex`Also 20,0 % Bor-10 und 80,0 % Bor-11.`,
        tex`Probe: $0{,}200\cdot 10{,}013 + 0{,}800\cdot 11{,}009 = 2{,}003 + 8{,}807 = 10{,}81$.`,
      ),
    },
  },
  amounts: {
    "amounts-1": {
      problem: tex`Wie viel Mol und wie viele Moleküle sind in $9{,}0$ g Wasser? $M(\ce{H2O}) = 18{,}0$ g/mol, $N_\text{A} = 6{,}022\cdot 10^{23}$ pro mol.`,
      hint: "Masse durch molare Masse gibt die Stoffmenge. Stoffmenge mal Avogadro-Konstante gibt die Teilchen.",
      answer: tex`$0{,}50$ mol, $3{,}01\cdot 10^{23}$ Moleküle`,
      solution: steps(
        tex`Stoffmenge: $n = \dfrac{m}{M} = \dfrac{9{,}0}{18{,}0} = 0{,}50$ mol.`,
        tex`Moleküle: $N = n\cdot N_\text{A} = 0{,}50\cdot 6{,}022\cdot 10^{23} = 3{,}01\cdot 10^{23}$.`,
      ),
    },
    "amounts-2": {
      problem: tex`$5{,}85$ g Natriumchlorid werden zu $250$ mL Lösung gelöst. Bestimme die Konzentration. $M(\ce{NaCl}) = 58{,}5$ g/mol.`,
      hint: "Erst die Stoffmenge, und das Volumen in Litern.",
      answer: tex`$0{,}400$ mol/L`,
      solution: steps(
        tex`Stoffmenge: $n = \dfrac{5{,}85}{58{,}5} = 0{,}100$ mol.`,
        tex`Volumen: $250$ mL $= 0{,}250$ L.`,
        tex`Konzentration: $c = \dfrac{n}{V} = \dfrac{0{,}100}{0{,}250} = 0{,}400$ mol/L.`,
      ),
    },
    "amounts-3": {
      problem: tex`Du brauchst $250$ mL Salzsäure mit $0{,}15$ mol/L, die Vorratsflasche hat $2{,}0$ mol/L. Wie viel Stammlösung misst du ab, und was machst du damit?`,
      hint: "Beim Verdünnen ändert sich die Stoffmenge nicht, nur das Volumen, auf das sie verteilt ist.",
      answer: tex`$18{,}75$ mL Stammlösung, mit Wasser auf $250$ mL aufgefüllt`,
      solution: steps(
        tex`Die Stoffmenge bleibt beim Verdünnen gleich: $c_1V_1 = c_2V_2$.`,
        tex`Also $V_1 = \dfrac{c_2V_2}{c_1} = \dfrac{0{,}15\cdot 250}{2{,}0} = 18{,}75$ mL.`,
        tex`Miss $18{,}75$ mL Stammlösung in einen $250$ mL-Messkolben ab und füll bis zur Marke mit Wasser auf – nicht „$250$ mL Wasser dazugeben“, das wäre zu viel.`,
      ),
    },
    "amounts-4": {
      problem: tex`Propan verbrennt vollständig: $\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$. Welche Masse Kohlenstoffdioxid entsteht aus $10{,}0$ g Propan? $M(\ce{C3H8}) = 44{,}0$ g/mol, $M(\ce{CO2}) = 44{,}0$ g/mol.`,
      hint: "Masse in Stoffmenge, dann das Verhältnis aus der Gleichung, dann zurück in Masse. Nie direkt von Masse zu Masse.",
      answer: tex`$30{,}0$ g`,
      solution: steps(
        tex`Stoffmenge Propan: $n = \dfrac{10{,}0}{44{,}0} = 0{,}2273$ mol.`,
        tex`Die Gleichung gibt $3$ mol $\ce{CO2}$ pro mol Propan: $n(\ce{CO2}) = 3\cdot 0{,}2273 = 0{,}6818$ mol.`,
        tex`Masse: $m = 0{,}6818\cdot 44{,}0 = 30{,}0$ g.`,
        tex`Es kommt mehr Masse raus, als Propan reinging: der Rest stammt aus dem Sauerstoff.`,
      ),
    },
    "amounts-5": {
      problem: tex`$5{,}00$ g Magnesium kommen in $150$ mL Salzsäure mit $1{,}00$ mol/L: $\ce{Mg + 2HCl -> MgCl2 + H2}$. Welches Volumen Wasserstoff entsteht bei $25$ °C, und welche Masse Magnesium bleibt übrig? $M(\ce{Mg}) = 24{,}3$ g/mol, molares Volumen $24{,}5$ L/mol.`,
      hint: "Finde heraus, welcher Stoff zuerst aufgebraucht ist. Alles, was entsteht, hängt an diesem – nicht an dem, der im Überschuss ist.",
      answer: tex`$1{,}84$ L Wasserstoff; $3{,}18$ g Magnesium bleiben übrig`,
      solution: steps(
        tex`Stoffmengen: $n(\ce{Mg}) = \dfrac{5{,}00}{24{,}3} = 0{,}206$ mol und $n(\ce{HCl}) = 1{,}00\cdot 0{,}150 = 0{,}150$ mol.`,
        tex`Für das ganze Magnesium bräuchte es $2\cdot 0{,}206 = 0{,}412$ mol Säure, da sind aber nur $0{,}150$ mol. Die Säure ist zuerst aufgebraucht.`,
        tex`Wasserstoff aus der Säure: $n(\ce{H2}) = \dfrac{0{,}150}{2} = 0{,}0750$ mol, also $V = 0{,}0750\cdot 24{,}5 = 1{,}84$ L.`,
        tex`Verbrauchtes Magnesium: ebenfalls $0{,}0750$ mol, das sind $0{,}0750\cdot 24{,}3 = 1{,}82$ g.`,
        tex`Übrig: $5{,}00 - 1{,}82 = 3{,}18$ g.`,
      ),
    },
    "amounts-6": {
      problem: tex`Eine Verbindung besteht zu 40,0 % aus Kohlenstoff, zu 6,7 % aus Wasserstoff und zu 53,3 % aus Sauerstoff (Massenanteile), ihre molare Masse ist $180$ g/mol. Bestimme Verhältnisformel und Molekülformel. $A_\text{r}$: C $12{,}0$, H $1{,}0$, O $16{,}0$.`,
      hint: "Tu so, als hättest du 100 g – dann werden die Prozente zu Gramm. Rechne sie in Stoffmengen um und such das einfachste ganzzahlige Verhältnis.",
      answer: tex`$\ce{C6H12O6}$, mit der Verhältnisformel $\ce{CH2O}$`,
      solution: steps(
        tex`In $100$ g: $40{,}0$ g C, $6{,}7$ g H und $53{,}3$ g O.`,
        tex`Stoffmengen: C $\dfrac{40{,}0}{12{,}0} = 3{,}33$, H $\dfrac{6{,}7}{1{,}0} = 6{,}7$, O $\dfrac{53{,}3}{16{,}0} = 3{,}33$.`,
        tex`Durch die kleinste teilen, $3{,}33$: C $1$, H $2{,}0$, O $1$. Die Verhältnisformel ist $\ce{CH2O}$.`,
        tex`Ihre Masse ist $12{,}0 + 2{,}0 + 16{,}0 = 30{,}0$ g/mol, und $\dfrac{180}{30{,}0} = 6$.`,
        tex`Die Molekülformel sind also sechs solche Einheiten: $\ce{C6H12O6}$ – zum Beispiel Glucose.`,
      ),
    },
  },
  gases: {
    "gases-1": {
      problem: tex`Welches Volumen nehmen $0{,}40$ mol eines Gases bei $25$ °C und $101{,}3$ kPa ein? Das molare Volumen beträgt unter diesen Bedingungen $24{,}5$ L/mol.`,
      hint: "Stoffmenge mal molares Volumen. Welches Gas es ist, spielt keine Rolle.",
      answer: tex`$9{,}80$ L`,
      solution: steps(
        tex`Aus $n = \dfrac{V}{V_\text{m}}$: $V = n\cdot V_\text{m}$.`,
        tex`Also $V = 0{,}40\cdot 24{,}5 = 9{,}80$ L.`,
      ),
    },
    "gases-2": {
      problem: tex`Luft besteht zu 21 % (Stoffmengenanteil) aus Sauerstoff. Wie groß ist der Partialdruck des Sauerstoffs bei einem Luftdruck von $101{,}3$ kPa?`,
      hint: "Partialdruck ist Stoffmengenanteil mal Gesamtdruck.",
      answer: tex`$21{,}3$ kPa`,
      solution: steps(
        tex`Stoffmengenanteil: $x = 0{,}21$.`,
        tex`Gesetz von Dalton: $p = x\cdot p_\text{gesamt} = 0{,}21\cdot 101{,}3 = 21{,}3$ kPa.`,
      ),
    },
    "gases-3": {
      problem: tex`$2{,}0$ g Helium sind in einem $5{,}0$ L-Behälter bei $300$ K. Bestimme den Druck. $M(\ce{He}) = 4{,}0$ g/mol, $R = 8{,}314$ J/(mol K).`,
      hint: "Mit R in J/(mol K) braucht die Gasgleichung SI-Einheiten: das Volumen in m³, und der Druck kommt in Pascal raus.",
      answer: tex`$249$ kPa`,
      solution: steps(
        tex`Stoffmenge: $n = \dfrac{2{,}0}{4{,}0} = 0{,}50$ mol.`,
        tex`Volumen in m³: $5{,}0$ L $= 0{,}0050$ m³.`,
        tex`Gasgleichung: $p = \dfrac{nRT}{V} = \dfrac{0{,}50\cdot 8{,}314\cdot 300}{0{,}0050} = 249\,420$ Pa.`,
        tex`Das sind $249$ kPa, ungefähr das Zweieinhalbfache des Luftdrucks.`,
      ),
    },
    "gases-4": {
      problem: tex`Ein Gas hat bei $0$ °C und $101{,}3$ kPa die Dichte $1{,}96$ g/L; das molare Volumen ist dort $22{,}4$ L/mol. Bestimme seine molare Masse und überleg, was es sein könnte.`,
      hint: "Ein Mol jedes Gases nimmt hier 22,4 L ein. Wie viel wiegen so viele Liter von diesem Gas?",
      answer: tex`$43{,}9$ g/mol – Kohlenstoffdioxid ($44{,}0$ g/mol) passt`,
      solution: steps(
        tex`Ein Mol füllt $22{,}4$ L, und jeder Liter wiegt $1{,}96$ g.`,
        tex`Ein Mol wiegt also $M = 1{,}96\cdot 22{,}4 = 43{,}9$ g/mol.`,
        tex`Kohlenstoffdioxid hat $M = 12{,}0 + 2\cdot 16{,}0 = 44{,}0$ g/mol, das passt. (Propan mit $44{,}1$ g/mol auch – an der Dichte allein kannst du die beiden nicht unterscheiden.)`,
      ),
    },
    "gases-5": {
      problem: tex`In einem $10{,}0$ L-Gefäß bei $300$ K sind $4{,}0$ g Helium und $16{,}0$ g Sauerstoff. Bestimme den Gesamtdruck und die Partialdrücke. $M(\ce{He}) = 4{,}0$ g/mol, $M(\ce{O2}) = 32{,}0$ g/mol, $R = 8{,}314$ J/(mol K).`,
      hint: "Der Druck hängt an der Zahl der Teilchen, nicht an ihrer Masse. Bestimm die Stoffmengen, dann die Stoffmengenanteile.",
      answer: tex`Gesamt $374$ kPa; Helium $249$ kPa, Sauerstoff $125$ kPa`,
      solution: steps(
        tex`Stoffmengen: Helium $\dfrac{4{,}0}{4{,}0} = 1{,}0$ mol, Sauerstoff $\dfrac{16{,}0}{32{,}0} = 0{,}50$ mol, zusammen $1{,}5$ mol.`,
        tex`Gesamtdruck: $p = \dfrac{1{,}5\cdot 8{,}314\cdot 300}{0{,}0100} = 374\,130$ Pa, also $374$ kPa.`,
        tex`Stoffmengenanteile: Helium $\dfrac{1{,}0}{1{,}5} = \dfrac{2}{3}$, Sauerstoff $\dfrac{1}{3}$.`,
        tex`Partialdrücke: Helium $\tfrac{2}{3}\cdot 374 = 249$ kPa, Sauerstoff $\tfrac{1}{3}\cdot 374 = 125$ kPa.`,
        tex`Die vierfache Masse Sauerstoff gibt nur halb so viel Druck wie das Helium: weniger, dafür schwerere Teilchen.`,
      ),
    },
    "gases-6": {
      problem: tex`Ein unbekannter gasförmiger Kohlenwasserstoff braucht $1{,}87$-mal so lange wie Methan, um durch dasselbe kleine Loch zu effundieren. Bestimme seine molare Masse und schlag eine Formel vor. $M(\ce{CH4}) = 16{,}0$ g/mol.`,
      hint: "Das Gesetz von Graham handelt von Raten. Länger brauchen heißt langsamer effundieren – das Zeitverhältnis ist also das umgedrehte Ratenverhältnis.",
      answer: tex`$56{,}0$ g/mol, das passt zu $\ce{C4H8}$`,
      solution: steps(
        tex`Raten sind umgekehrt proportional zu den Zeiten: $\dfrac{r_\text{Methan}}{r_\text{X}} = 1{,}87$.`,
        tex`Graham: $\dfrac{r_\text{Methan}}{r_\text{X}} = \sqrt{\dfrac{M_\text{X}}{M_\text{Methan}}}$, also $1{,}87^2 = \dfrac{M_\text{X}}{16{,}0}$.`,
        tex`Also $M_\text{X} = 16{,}0\cdot 3{,}497 = 56{,}0$ g/mol.`,
        tex`Ein Kohlenwasserstoff mit $M = 56$: vier Kohlenstoffe machen $48$, bleiben $8$ für Wasserstoff, also $\ce{C4H8}$ – ein Buten oder Cyclobutan, nach $\ce{C_nH_{2n}}$.`,
      ),
    },
  },
  energetics: {
    "energetics-1": {
      problem: tex`Eine Reaktion erwärmt $50$ g Wasser um $6{,}0$ K. Wie viel Wärme hat das Wasser aufgenommen? $c = 4{,}18$ J/(g K).`,
      hint: "Masse hier in Gramm, weil c pro Gramm angegeben ist.",
      answer: tex`$1254$ J`,
      solution: steps(
        tex`Kalorimetrie: $q = mc\,\Delta T$.`,
        tex`Zahlen einsetzen: $q = 50\cdot 4{,}18\cdot 6{,}0 = 1254$ J.`,
      ),
    },
    "energetics-2": {
      problem: tex`Schätz die Reaktionsenthalpie für $\ce{H2 + Cl2 -> 2HCl}$ aus Bindungsenthalpien ab: H–H $436$ kJ/mol, Cl–Cl $243$ kJ/mol, H–Cl $432$ kJ/mol.`,
      hint: "Gespaltene Bindungen kosten Energie, gebildete setzen sie frei. Es entstehen zwei H–Cl-Bindungen.",
      answer: tex`$\Delta H = -185$ kJ/mol`,
      solution: steps(
        tex`Gespalten: eine H–H- und eine Cl–Cl-Bindung, $436 + 243 = 679$ kJ.`,
        tex`Gebildet: zwei H–Cl-Bindungen, $2\cdot 432 = 864$ kJ.`,
        tex`$\Delta H = 679 - 864 = -185$ kJ/mol. Negativ: exotherm.`,
      ),
    },
    "energetics-3": {
      problem: tex`Bestimme mit Bildungsenthalpien die Verbrennungsenthalpie von Methan, $\ce{CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)}$. $\Delta_\text{f}H^\circ$ in kJ/mol: $\ce{CH4}$ $-74{,}8$, $\ce{CO2}$ $-393{,}5$, $\ce{H2O(l)}$ $-285{,}8$.`,
      hint: "Produkte minus Edukte, jeweils mal Koeffizient. Sauerstoff ist ein Element im Standardzustand.",
      answer: tex`$\Delta_\text{r}H^\circ = -890{,}3$ kJ/mol`,
      solution: steps(
        tex`Produkte: $-393{,}5 + 2\cdot(-285{,}8) = -965{,}1$ kJ.`,
        tex`Edukte: $-74{,}8 + 2\cdot 0 = -74{,}8$ kJ, weil $\ce{O2}$ ein Element ist.`,
        tex`$\Delta_\text{r}H^\circ = -965{,}1 - (-74{,}8) = -890{,}3$ kJ/mol.`,
      ),
    },
    "energetics-4": {
      problem: tex`$50$ mL Salzsäure mit $1{,}0$ mol/L werden mit $50$ mL Natronlauge mit $1{,}0$ mol/L gemischt, die Temperatur steigt um $6{,}8$ K. Nimm die Lösung als $100$ g Wasser mit $c = 4{,}18$ J/(g K) und bestimme die Neutralisationsenthalpie.`,
      hint: "Erst die Wärme, dann durch die Stoffmenge des entstandenen Wassers teilen. Achtung aufs Vorzeichen: die Lösung wurde wärmer.",
      answer: tex`$\Delta H = -56{,}8$ kJ/mol`,
      solution: steps(
        tex`Von der Lösung aufgenommene Wärme: $q = 100\cdot 4{,}18\cdot 6{,}8 = 2842$ J.`,
        tex`Stoffmenge Säure und Lauge: je $1{,}0\cdot 0{,}050 = 0{,}050$ mol, es entstehen also $0{,}050$ mol Wasser.`,
        tex`Pro Mol: $\dfrac{2842}{0{,}050} = 56\,840$ J/mol.`,
        tex`Die Lösung wurde wärmer, die Reaktion hat also Wärme abgegeben: $\Delta H = -56{,}8$ kJ/mol.`,
      ),
    },
    "energetics-5": {
      problem: tex`Für $\ce{CaCO3(s) -> CaO(s) + CO2(g)}$ gilt $\Delta H = +178$ kJ/mol und $\Delta S = +161$ J/(mol K). Läuft die Reaktion bei $298$ K freiwillig ab? Ab welcher Temperatur läuft sie freiwillig?`,
      hint: "ΔS erst in kJ umrechnen, dann subtrahieren. Der Umschlagpunkt ist dort, wo ΔG genau null ist.",
      answer: tex`Nein: $\Delta G = +130$ kJ/mol bei $298$ K; freiwillig oberhalb von $1106$ K`,
      solution: steps(
        tex`Umrechnen: $\Delta S = 0{,}161$ kJ/(mol K).`,
        tex`Bei $298$ K: $\Delta G = 178 - 298\cdot 0{,}161 = 178 - 48{,}0 = +130$ kJ/mol. Positiv, also nicht freiwillig.`,
        tex`$\Delta H$ und $\Delta S$ sind beide positiv, der Term $-T\Delta S$ gewinnt also, sobald es heiß genug ist.`,
        tex`Umschlagpunkt, $\Delta G = 0$: $T = \dfrac{\Delta H}{\Delta S} = \dfrac{178}{0{,}161} = 1106$ K.`,
        tex`Das sind rund $832$ °C – deshalb sind Kalkbrennöfen so heiß.`,
      ),
    },
    "energetics-6": {
      problem: tex`Bestimme für das Haber-Bosch-Verfahren, $\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$, die Reaktionsenthalpie $\Delta_\text{r}H^\circ$, die Reaktionsentropie $\Delta_\text{r}S^\circ$, $\Delta G^\circ$ bei $298$ K und die Gleichgewichtskonstante $K$. Daten: $\Delta_\text{f}H^\circ(\ce{NH3}) = -45{,}9$ kJ/mol; $S^\circ$ in J/(mol K): $\ce{N2}$ $191{,}6$, $\ce{H2}$ $130{,}7$, $\ce{NH3}$ $192{,}8$. $R = 8{,}314$ J/(mol K).`,
      hint: "Drei Schritte, die aufeinander aufbauen: Hess für ΔH, dasselbe Produkte-minus-Edukte für ΔS, dann Gibbs-Helmholtz, dann K. Pass bei kJ und J auf.",
      answer: tex`$\Delta H = -91{,}8$ kJ/mol, $\Delta S = -198{,}1$ J/(mol K), $\Delta G = -32{,}8$ kJ/mol, $K = 5{,}6\cdot 10^{5}$`,
      solution: steps(
        tex`Enthalpie: Elemente sind null, also $\Delta_\text{r}H^\circ = 2\cdot(-45{,}9) = -91{,}8$ kJ/mol.`,
        tex`Entropie: $\Delta_\text{r}S^\circ = 2\cdot 192{,}8 - (191{,}6 + 3\cdot 130{,}7) = 385{,}6 - 583{,}7 = -198{,}1$ J/(mol K). Aus vier Mol Gas werden zwei, also sinkt sie.`,
        tex`Freie Enthalpie: $\Delta G^\circ = -91{,}8 - 298\cdot(-0{,}1981) = -91{,}8 + 59{,}0 = -32{,}8$ kJ/mol.`,
        tex`Aus $\Delta G^\circ = -RT\ln K$: $\ln K = \dfrac{32\,800}{8{,}314\cdot 298} = 13{,}24$.`,
        tex`Also $K = e^{13{,}24} = 5{,}6\cdot 10^{5}$ – bei Raumtemperatur liegt das Gleichgewicht weit auf der Ammoniakseite. Die Reaktion ist aber langsam, deshalb arbeitet die Industrie heißer und mit Katalysator.`,
      ),
    },
  },
  kinetics: {
    "kinetics-1": {
      problem: tex`In einer Reaktion $\ce{A -> P}$ fällt die Konzentration von A in $60$ s von $0{,}80$ mol/L auf $0{,}50$ mol/L. Bestimme die mittlere Reaktionsgeschwindigkeit.`,
      hint: "Konzentrationsänderung durch Zeit. Eine Geschwindigkeit ist positiv, das Minus davor gleicht aus, dass A weniger wird.",
      answer: tex`$5{,}0\cdot 10^{-3}$ mol/(L s)`,
      solution: steps(
        tex`Änderung: $\Delta[\mathrm{A}] = 0{,}50 - 0{,}80 = -0{,}30$ mol/L.`,
        tex`Geschwindigkeit: $v = -\dfrac{\Delta[\mathrm{A}]}{\Delta t} = \dfrac{0{,}30}{60} = 5{,}0\cdot 10^{-3}$ mol/(L s).`,
      ),
    },
    "kinetics-2": {
      problem: tex`Eine Reaktion erster Ordnung hat die Geschwindigkeitskonstante $0{,}0231$ pro Minute. Bestimme ihre Halbwertszeit.`,
      hint: "Erste Ordnung: die Halbwertszeit hängt nur von k ab.",
      answer: tex`$30{,}0$ min`,
      solution: steps(
        tex`Halbwertszeit erster Ordnung: $t_{1/2} = \dfrac{\ln 2}{k}$.`,
        tex`Also $t_{1/2} = \dfrac{0{,}6931}{0{,}0231} = 30{,}0$ min.`,
      ),
    },
    "kinetics-3": {
      problem: tex`Für $\ce{A + B -> P}$ wurden diese Anfangsgeschwindigkeiten gemessen: $[\mathrm{A}] = 0{,}10$, $[\mathrm{B}] = 0{,}10$ gibt $2{,}0\cdot 10^{-4}$; $[\mathrm{A}] = 0{,}20$, $[\mathrm{B}] = 0{,}10$ gibt $4{,}0\cdot 10^{-4}$; $[\mathrm{A}] = 0{,}10$, $[\mathrm{B}] = 0{,}20$ gibt $8{,}0\cdot 10^{-4}$ (Konzentrationen in mol/L, Geschwindigkeiten in mol/(L s)). Bestimme das Geschwindigkeitsgesetz und die Geschwindigkeitskonstante.`,
      hint: "Vergleich zwei Versuche, in denen sich nur eine Konzentration ändert. Verdoppeln und die Geschwindigkeit vervierfacht sich heißt: Ordnung 2.",
      answer: tex`$v = k[\mathrm{A}][\mathrm{B}]^2$, insgesamt dritter Ordnung, $k = 0{,}20$ L²/(mol² s)`,
      solution: steps(
        tex`Versuch 1 und 2: $[\mathrm{A}]$ verdoppelt sich, die Geschwindigkeit auch. Erste Ordnung bezüglich A.`,
        tex`Versuch 1 und 3: $[\mathrm{B}]$ verdoppelt sich, die Geschwindigkeit steigt auf das $4 = 2^2$-Fache. Zweite Ordnung bezüglich B.`,
        tex`Geschwindigkeitsgesetz: $v = k[\mathrm{A}][\mathrm{B}]^2$, insgesamt dritter Ordnung. Die Koeffizienten in der Gleichung (beide 1) verraten das nicht.`,
        tex`Konstante aus Versuch 1: $k = \dfrac{2{,}0\cdot 10^{-4}}{0{,}10\cdot 0{,}10^2} = \dfrac{2{,}0\cdot 10^{-4}}{1{,}0\cdot 10^{-3}} = 0{,}20$ L²/(mol² s).`,
      ),
    },
    "kinetics-4": {
      problem: tex`Eine Reaktion erster Ordnung startet mit $[\mathrm{A}]_0 = 0{,}50$ mol/L und hat $k = 0{,}010$ pro Sekunde. Bestimme die Konzentration nach $100$ s und die Zeit, bis sie auf $0{,}10$ mol/L gefallen ist.`,
      hint: "Das Zeitgesetz erster Ordnung. Der zweite Teil ist dieselbe Gleichung, nach t aufgelöst.",
      answer: tex`$0{,}184$ mol/L nach $100$ s; $161$ s bis $0{,}10$ mol/L`,
      solution: steps(
        tex`Erste Ordnung: $[\mathrm{A}] = [\mathrm{A}]_0\,e^{-kt}$.`,
        tex`Nach $100$ s: $[\mathrm{A}] = 0{,}50\cdot e^{-1{,}0} = 0{,}50\cdot 0{,}3679 = 0{,}184$ mol/L.`,
        tex`Bis $0{,}10$: $\ln\dfrac{0{,}50}{0{,}10} = kt$, also $t = \dfrac{\ln 5}{0{,}010} = \dfrac{1{,}609}{0{,}010} = 161$ s.`,
      ),
    },
    "kinetics-5": {
      problem: tex`Eine Reaktion läuft bei $35$ °C doppelt so schnell wie bei $25$ °C. Bestimme ihre Aktivierungsenergie und sag dann voraus, wie viel mal schneller sie bei $45$ °C als bei $25$ °C läuft. $R = 8{,}314$ J/(mol K).`,
      hint: "Kelvin in die Arrhenius-Gleichung. Ea aus dem ersten Temperaturpaar, dann mit dem zweiten Paar weiterrechnen.",
      answer: tex`$E_\text{A} = 53{,}0$ kJ/mol; bei $45$ °C $3{,}83$-mal so schnell`,
      solution: steps(
        tex`Temperaturen: $298{,}15$ K, $308{,}15$ K und $318{,}15$ K.`,
        tex`Aus $\ln\dfrac{k_2}{k_1} = \dfrac{E_\text{A}}{R}\left(\dfrac{1}{T_1} - \dfrac{1}{T_2}\right)$: $\ln 2 = \dfrac{E_\text{A}}{8{,}314}\cdot 1{,}088\cdot 10^{-4}$.`,
        tex`Also $E_\text{A} = \dfrac{0{,}6931\cdot 8{,}314}{1{,}088\cdot 10^{-4}} = 52\,960$ J/mol, rund $53{,}0$ kJ/mol.`,
        tex`Von $25$ °C auf $45$ °C: $\dfrac{1}{298{,}15} - \dfrac{1}{318{,}15} = 2{,}108\cdot 10^{-4}$, also $\ln\dfrac{k_3}{k_1} = \dfrac{52\,960}{8{,}314}\cdot 2{,}108\cdot 10^{-4} = 1{,}343$.`,
        tex`Also $\dfrac{k_3}{k_1} = e^{1{,}343} = 3{,}83$ – etwas weniger als zweimal verdoppeln, weil jede weitere Erhöhung um $10$ K bei höherer Temperatur ein bisschen weniger ausmacht.`,
      ),
    },
    "kinetics-6": {
      problem: tex`Der Zerfall $\ce{2NO2 -> 2NO + O2}$ folgt dem Geschwindigkeitsgesetz $-\dfrac{\mathrm{d}[\ce{NO2}]}{\mathrm{d}t} = k[\ce{NO2}]^2$ – also der Geschwindigkeit, mit der $\ce{NO2}$ verbraucht wird – mit $k = 0{,}54$ L/(mol s). Wie lange dauert es ab $0{,}020$ mol/L, bis sich die Konzentration halbiert hat, und wie viel länger bis zur nächsten Halbierung? Was sagt dir das im Vergleich zu einer Reaktion erster Ordnung?`,
      hint: "Nimm für jede Halbierung das Zeitgesetz zweiter Ordnung. Achte darauf, was mit der Zeit passiert.",
      answer: tex`$92{,}6$ s bis zur ersten Halbierung, dann weitere $185$ s – die Halbwertszeit verdoppelt sich jedes Mal`,
      solution: steps(
        tex`Zweite Ordnung: $\dfrac{1}{[\mathrm{A}]} = \dfrac{1}{[\mathrm{A}]_0} + kt$.`,
        tex`Erste Halbierung auf $0{,}010$: $\dfrac{1}{0{,}010} - \dfrac{1}{0{,}020} = 100 - 50 = 50 = 0{,}54\,t$, also $t = 92{,}6$ s.`,
        tex`Zweite Halbierung auf $0{,}0050$: $\dfrac{1}{0{,}0050} - \dfrac{1}{0{,}010} = 200 - 100 = 100 = 0{,}54\,t$, also weitere $t = 185$ s.`,
        tex`Bei zweiter Ordnung ist die Halbwertszeit $\dfrac{1}{k[\mathrm{A}]_0}$ und wächst, wenn die Konzentration sinkt. Bei erster Ordnung bleibt sie die ganze Zeit gleich.`,
      ),
    },
  },
  equilibrium: {
    "equilibrium-1": {
      problem: tex`Im Gleichgewicht von $\ce{H2 + I2 <=> 2HI}$ sind die Konzentrationen $[\ce{H2}] = 0{,}10$, $[\ce{I2}] = 0{,}10$ und $[\ce{HI}] = 0{,}70$ mol/L. Bestimme $K_c$.`,
      hint: "Produkte durch Edukte, jeweils hoch den Koeffizienten.",
      answer: tex`$K_c = 49$`,
      solution: steps(
        tex`Massenwirkungsgesetz: $K_c = \dfrac{[\ce{HI}]^2}{[\ce{H2}][\ce{I2}]}$.`,
        tex`Zahlen einsetzen: $K_c = \dfrac{0{,}70^2}{0{,}10\cdot 0{,}10} = \dfrac{0{,}49}{0{,}010} = 49$.`,
        tex`Die Einheiten kürzen sich hier weg, weil auf beiden Seiten zwei Mol stehen.`,
      ),
    },
    "equilibrium-2": {
      problem: tex`$\ce{H2 + I2 <=> 2HI}$ hat $K_c = 49$. Wie groß ist $K_c$ für $\ce{2HI <=> H2 + I2}$ und für $\ce{1/2H2 + 1/2I2 <=> HI}$?`,
      hint: "Die Gleichung umdrehen dreht K auf den Kopf. Alle Koeffizienten halbieren heißt Wurzel ziehen.",
      answer: tex`$\dfrac{1}{49} = 0{,}0204$ umgedreht, und $7$ halbiert`,
      solution: steps(
        tex`Umgedreht: $K = \dfrac{1}{49} = 0{,}0204$.`,
        tex`Alle Koeffizienten halbieren heißt $K$ hoch $\tfrac{1}{2}$: $K = 49^{1/2} = 7$.`,
      ),
    },
    "equilibrium-3": {
      problem: tex`Für $\ce{H2 + I2 <=> 2HI}$ mit $K_c = 49$ enthält eine Mischung $[\ce{H2}] = 0{,}20$, $[\ce{I2}] = 0{,}20$ und $[\ce{HI}] = 1{,}0$ mol/L. Ist sie im Gleichgewicht? Wenn nicht, in welche Richtung läuft die Reaktion?`,
      hint: "Rechne Q genau wie K aus, nur mit diesen Konzentrationen, und vergleich.",
      answer: tex`Nein: $Q = 25$, also kleiner als $K = 49$ – die Hinreaktion läuft und bildet mehr HI`,
      solution: steps(
        tex`Reaktionsquotient: $Q = \dfrac{1{,}0^2}{0{,}20\cdot 0{,}20} = \dfrac{1{,}0}{0{,}040} = 25$.`,
        tex`$Q < K$: es sind zu wenig Produkte fürs Gleichgewicht da.`,
        tex`Also läuft die Hinreaktion und bildet HI, bis $Q$ bei $49$ ist.`,
      ),
    },
    "equilibrium-4": {
      problem: tex`Silberchlorid hat $K_\text{L} = 1{,}8\cdot 10^{-10}$ mol²/L². Wie viel davon löst sich in einem Liter Wasser, in Mol und in Gramm? $M(\ce{AgCl}) = 143{,}4$ g/mol.`,
      hint: "Jedes gelöste AgCl gibt ein Ag⁺ und ein Cl⁻. Nenn diese Menge s.",
      answer: tex`$1{,}34\cdot 10^{-5}$ mol/L, das sind $1{,}92\cdot 10^{-3}$ g/L`,
      solution: steps(
        tex`$\ce{AgCl(s) <=> Ag+(aq) + Cl-(aq)}$, also $[\ce{Ag+}] = [\ce{Cl-}] = s$.`,
        tex`$K_\text{L} = s^2$, also $s = \sqrt{1{,}8\cdot 10^{-10}} = 1{,}34\cdot 10^{-5}$ mol/L.`,
        tex`In Gramm: $1{,}34\cdot 10^{-5}\cdot 143{,}4 = 1{,}92\cdot 10^{-3}$ g/L – rund zwei Milligramm pro Liter.`,
      ),
    },
    "equilibrium-5": {
      problem: tex`$1{,}0$ mol Wasserstoff und $1{,}0$ mol Iod werden in einen $1{,}0$ L-Kolben eingeschlossen und stellen das Gleichgewicht $\ce{H2 + I2 <=> 2HI}$ mit $K_c = 49$ ein. Bestimme die Gleichgewichtskonzentrationen.`,
      hint: "Sagen wir, x mol/L H₂ reagieren. Schreib jede Gleichgewichtskonzentration mit x. Der Ausdruck ist ein Quadrat – zieh auf beiden Seiten die Wurzel.",
      answer: tex`$[\ce{HI}] = 1{,}56$ mol/L; $[\ce{H2}] = [\ce{I2}] = 0{,}222$ mol/L`,
      solution: steps(
        tex`Wenn $x$ mol/L $\ce{H2}$ reagieren, ist im Gleichgewicht $[\ce{H2}] = [\ce{I2}] = 1{,}0 - x$ und $[\ce{HI}] = 2x$.`,
        tex`Massenwirkungsgesetz: $\dfrac{(2x)^2}{(1{,}0 - x)^2} = 49$.`,
        tex`Beide Seiten sind Quadrate: $\dfrac{2x}{1{,}0 - x} = 7$, also $2x = 7 - 7x$ und $x = \dfrac{7}{9} = 0{,}778$.`,
        tex`Also $[\ce{HI}] = 1{,}56$ mol/L und $[\ce{H2}] = [\ce{I2}] = 0{,}222$ mol/L.`,
        tex`Probe: $\dfrac{1{,}556^2}{0{,}2222^2} = \dfrac{2{,}420}{0{,}04937} = 49$.`,
      ),
    },
    "equilibrium-6": {
      problem: tex`$10$ mL Silbernitratlösung mit $1{,}0\cdot 10^{-4}$ mol/L werden mit $10$ mL Natriumchloridlösung mit $1{,}0\cdot 10^{-4}$ mol/L gemischt. Fällt Silberchlorid aus? $K_\text{L}(\ce{AgCl}) = 1{,}8\cdot 10^{-10}$ mol²/L². Bis zu welcher Chloridkonzentration in der Mischung bliebe sie klar?`,
      hint: "Zwei gleiche Volumen mischen halbiert beide Konzentrationen – genau diesen Schritt vergisst man gern. Dann das Ionenprodukt mit KL vergleichen.",
      answer: tex`Ja: das Ionenprodukt ist $2{,}5\cdot 10^{-9}$, über $K_\text{L}$; klar bliebe sie nur unter $3{,}6\cdot 10^{-6}$ mol/L Chlorid`,
      solution: steps(
        tex`Beim Mischen verdoppelt sich das Volumen, in der Mischung ist also $[\ce{Ag+}] = [\ce{Cl-}] = 5{,}0\cdot 10^{-5}$ mol/L.`,
        tex`Ionenprodukt: $[\ce{Ag+}][\ce{Cl-}] = \left(5{,}0\cdot 10^{-5}\right)^2 = 2{,}5\cdot 10^{-9}$ mol²/L².`,
        tex`Das ist mehr als $K_\text{L} = 1{,}8\cdot 10^{-10}$, Silberchlorid fällt also aus.`,
        tex`Klar bleiben bei $[\ce{Ag+}] = 5{,}0\cdot 10^{-5}$: $[\ce{Cl-}] < \dfrac{1{,}8\cdot 10^{-10}}{5{,}0\cdot 10^{-5}} = 3{,}6\cdot 10^{-6}$ mol/L.`,
      ),
    },
  },
  "acids-bases": {
    "acids-bases-1": {
      problem: tex`Bestimme den pH-Wert von Salzsäure mit $0{,}010$ mol/L und die Hydroxid-Ionen-Konzentration darin.`,
      hint: "Eine starke Säure ist vollständig protolysiert, [H₃O⁺] ist also die Säurekonzentration. Dann pH + pOH = 14.",
      answer: tex`pH $2{,}00$; $[\ce{OH-}] = 1{,}0\cdot 10^{-12}$ mol/L`,
      solution: steps(
        tex`Starke Säure: $[\ce{H3O+}] = 0{,}010$ mol/L.`,
        tex`$\text{pH} = -\lg 0{,}010 = 2{,}00$.`,
        tex`$\text{pOH} = 14 - 2{,}00 = 12{,}00$, also $[\ce{OH-}] = 10^{-12}$ mol/L.`,
      ),
    },
    "acids-bases-2": {
      problem: tex`Eine Lösung hat den pH-Wert $3{,}50$. Bestimme ihre Oxonium-Ionen-Konzentration und ihren pOH-Wert.`,
      hint: "Logarithmus rückgängig machen: zehn hoch minus pH.",
      answer: tex`$[\ce{H3O+}] = 3{,}16\cdot 10^{-4}$ mol/L; pOH $10{,}50$`,
      solution: steps(
        tex`$[\ce{H3O+}] = 10^{-3{,}50} = 3{,}16\cdot 10^{-4}$ mol/L.`,
        tex`$\text{pOH} = 14 - 3{,}50 = 10{,}50$.`,
      ),
    },
    "acids-bases-3": {
      problem: tex`Bestimme den pH-Wert von Essigsäure (Ethansäure) mit $0{,}10$ mol/L, $\text{p}K_\text{S} = 4{,}76$.`,
      hint: "Eine schwache Säure: nimm die Näherung für schwache Säuren, nicht −lg der Konzentration.",
      answer: tex`pH $2{,}88$`,
      solution: steps(
        tex`Schwache Säure: $\text{pH} = \tfrac{1}{2}\left(\text{p}K_\text{S} - \lg c_0\right)$.`,
        tex`$\lg 0{,}10 = -1$, also $\text{pH} = \tfrac{1}{2}(4{,}76 + 1) = 2{,}88$.`,
        tex`Eine starke Säure gleicher Konzentration hätte pH $1$. Der Unterschied zeigt, wie wenig Essigsäure protolysiert.`,
      ),
    },
    "acids-bases-4": {
      problem: tex`$25{,}0$ mL Schwefelsäure werden von $18{,}6$ mL Natronlauge mit $0{,}100$ mol/L genau neutralisiert. Bestimme die Konzentration der Schwefelsäure.`,
      hint: "Jedes H₂SO₄ gibt zwei Protonen ab, braucht also doppelt so viel NaOH wie eine einprotonige Säure.",
      answer: tex`$0{,}0372$ mol/L`,
      solution: steps(
        tex`Am Äquivalenzpunkt: $z_\text{S}c_\text{S}V_\text{S} = z_\text{B}c_\text{B}V_\text{B}$, mit $z = 2$ für $\ce{H2SO4}$ und $z = 1$ für $\ce{NaOH}$.`,
        tex`Also $2\cdot c\cdot 25{,}0 = 1\cdot 0{,}100\cdot 18{,}6$.`,
        tex`$c = \dfrac{1{,}86}{50{,}0} = 0{,}0372$ mol/L.`,
        tex`Ohne die $2$ käme der doppelte Wert raus.`,
      ),
    },
    "acids-bases-5": {
      problem: tex`Ein Puffer enthält $0{,}20$ mol Essigsäure und $0{,}10$ mol Natriumacetat in $1{,}0$ L; $\text{p}K_\text{S} = 4{,}76$. Bestimme seinen pH-Wert und dann den pH-Wert, nachdem $0{,}020$ mol Natriumhydroxid dazukommen (Volumenänderung vernachlässigen).`,
      hint: "Das zugegebene Hydroxid macht einen Teil der Säure zu ihrer korrespondierenden Base. Aktualisier beide Stoffmengen, bevor du die Puffergleichung wieder benutzt.",
      answer: tex`pH $4{,}46$ vorher, $4{,}58$ nachher`,
      solution: steps(
        tex`Henderson-Hasselbalch: $\text{pH} = 4{,}76 + \lg\dfrac{0{,}10}{0{,}20} = 4{,}76 - 0{,}30 = 4{,}46$.`,
        tex`Das Hydroxid reagiert: $\ce{CH3COOH + OH- -> CH3COO- + H2O}$.`,
        tex`Säure: $0{,}20 - 0{,}020 = 0{,}18$ mol. Korrespondierende Base: $0{,}10 + 0{,}020 = 0{,}12$ mol.`,
        tex`Neuer pH-Wert: $4{,}76 + \lg\dfrac{0{,}12}{0{,}18} = 4{,}76 - 0{,}18 = 4{,}58$.`,
        tex`Dasselbe Hydroxid in $1{,}0$ L reinem Wasser hätte den pH-Wert von $7$ auf $12{,}3$ gebracht. Genau dafür ist ein Puffer da.`,
      ),
    },
    "acids-bases-6": {
      problem: tex`$25{,}0$ mL Essigsäure mit $0{,}100$ mol/L ($\text{p}K_\text{S} = 4{,}76$) werden mit Natronlauge mit $0{,}100$ mol/L titriert. Bestimme den pH-Wert am Äquivalenzpunkt.`,
      hint: "Am Äquivalenzpunkt ist keine Säure mehr da – nur Acetat-Ionen, und die sind eine schwache Base. Vergiss nicht, dass sich das Volumen verdoppelt hat.",
      answer: tex`pH $8{,}73$`,
      solution: steps(
        tex`Bis zum Äquivalenzpunkt braucht es $25{,}0$ mL NaOH, das Volumen ist jetzt also $50{,}0$ mL.`,
        tex`Die ganzen $0{,}100\cdot 0{,}0250 = 2{,}50\cdot 10^{-3}$ mol Säure sind zu Acetat geworden: $c = \dfrac{2{,}50\cdot 10^{-3}}{0{,}0500} = 0{,}0500$ mol/L.`,
        tex`Acetat ist die korrespondierende Base: $\text{p}K_\text{B} = 14 - 4{,}76 = 9{,}24$.`,
        tex`Schwache Base: $\text{pOH} = \tfrac{1}{2}\left(9{,}24 - \lg 0{,}0500\right) = \tfrac{1}{2}(9{,}24 + 1{,}30) = 5{,}27$.`,
        tex`Also $\text{pH} = 14 - 5{,}27 = 8{,}73$. Über $7$ – deshalb nimmt man für diese Titration Phenolphthalein und nicht Methylorange.`,
      ),
    },
  },
  redox: {
    "redox-1": {
      problem: tex`Bestimme die Standard-Zellspannung eines Zink-Kupfer-Elements (Daniell-Element). $E^\circ(\ce{Cu^2+/Cu}) = +0{,}34$ V und $E^\circ(\ce{Zn^2+/Zn}) = -0{,}76$ V.`,
      hint: "Das positivere Paar wird reduziert (Kathode). Subtrahieren, ohne irgendein Vorzeichen umzudrehen.",
      answer: tex`$1{,}10$ V`,
      solution: steps(
        tex`Kupfer hat das positivere Potenzial, Kupfer wird also an der Kathode reduziert und Zink an der Anode oxidiert.`,
        tex`$\Delta E^\circ = E^\circ_\text{Kathode} - E^\circ_\text{Anode} = 0{,}34 - (-0{,}76) = 1{,}10$ V.`,
      ),
    },
    "redox-2": {
      problem: tex`Ein Strom von $2{,}0$ A fließt $30$ Minuten lang. Wie viel Ladung fließt, und wie viel Mol Elektronen sind das? $F = 96\,485$ C/mol.`,
      hint: "Zeit in Sekunden. Die Faraday-Konstante ist die Ladung von einem Mol Elektronen.",
      answer: tex`$3600$ C, das sind $0{,}0373$ mol Elektronen`,
      solution: steps(
        tex`Ladung: $Q = It = 2{,}0\cdot 1800 = 3600$ C.`,
        tex`Stoffmenge Elektronen: $\dfrac{3600}{96\,485} = 0{,}0373$ mol.`,
      ),
    },
    "redox-3": {
      problem: tex`Aus einer Kupfer(II)-sulfat-Lösung wird mit $2{,}0$ A $30$ Minuten lang Kupfer abgeschieden. Welche Masse Kupfer entsteht? $M(\ce{Cu}) = 63{,}55$ g/mol, $F = 96\,485$ C/mol.`,
      hint: "Jedes Cu²⁺ braucht zwei Elektronen, also z = 2.",
      answer: tex`$1{,}19$ g`,
      solution: steps(
        tex`$\ce{Cu^2+ + 2e- -> Cu}$, also $z = 2$.`,
        tex`Faraday-Gesetz: $m = \dfrac{MIt}{zF} = \dfrac{63{,}55\cdot 2{,}0\cdot 1800}{2\cdot 96\,485}$.`,
        tex`Also $m = \dfrac{228\,780}{192\,970} = 1{,}19$ g.`,
      ),
    },
    "redox-4": {
      problem: tex`Bestimme das Elektrodenpotenzial einer Kupferelektrode in Kupfer(II)-Lösung mit $0{,}010$ mol/L bei $25$ °C. $E^\circ(\ce{Cu^2+/Cu}) = +0{,}34$ V.`,
      hint: "Nernst bei 25 °C. Die reduzierte Form ist festes Kupfer und kommt nicht in den Quotienten.",
      answer: tex`$0{,}28$ V`,
      solution: steps(
        tex`Nernst: $E = E^\circ + \dfrac{0{,}059}{z}\lg[\ce{Cu^2+}]$, mit $z = 2$.`,
        tex`$\lg 0{,}010 = -2$, also $E = 0{,}34 + \dfrac{0{,}059}{2}\cdot(-2) = 0{,}34 - 0{,}059$.`,
        tex`Also $E = 0{,}28$ V. Weniger Kupfer-Ionen, weniger Neigung zur Reduktion, kleineres Potenzial.`,
      ),
    },
    "redox-5": {
      problem: tex`Ein Daniell-Element wird mit $[\ce{Cu^2+}] = 0{,}010$ mol/L und $[\ce{Zn^2+}] = 1{,}0$ mol/L bei $25$ °C aufgebaut. Bestimme die Zellspannung und die freie Enthalpie pro Mol umgesetztem Zink. $E^\circ$: Kupfer $+0{,}34$ V, Zink $-0{,}76$ V; $F = 96\,485$ C/mol.`,
      hint: "Nernst für jede Halbzelle einzeln, dann Kathode minus Anode. Für die freie Enthalpie ist z die Zahl der Elektronen pro Zink.",
      answer: tex`$1{,}04$ V; $\Delta G = -201$ kJ/mol`,
      solution: steps(
        tex`Kupfer-Halbzelle: $E = 0{,}34 + \dfrac{0{,}059}{2}\lg 0{,}010 = 0{,}34 - 0{,}059 = 0{,}281$ V.`,
        tex`Zink-Halbzelle bei $1{,}0$ mol/L: $\lg 1 = 0$, also $E = -0{,}76$ V.`,
        tex`Zellspannung: $0{,}281 - (-0{,}76) = 1{,}041$ V, rund $1{,}04$ V – etwas unter den Standard-$1{,}10$ V.`,
        tex`Freie Enthalpie: $\Delta G = -zF\,\Delta E = -2\cdot 96\,485\cdot 1{,}041 = -200\,900$ J/mol.`,
        tex`Also $\Delta G = -201$ kJ/mol: immer noch klar freiwillig.`,
      ),
    },
    "redox-6": {
      problem: tex`Eine $20$ cm² große Fläche soll $0{,}050$ mm dick versilbert werden, mit einem Strom von $0{,}50$ A. Wie lange dauert das? Silber: Dichte $10{,}5$ g/cm³, $M = 107{,}87$ g/mol; $\ce{Ag+ + e- -> Ag}$; $F = 96\,485$ C/mol.`,
      hint: "Geometrie gibt das Volumen, Dichte die Masse, Faraday die Ladung. Bleib bis zur Masse bei Zentimetern.",
      answer: tex`$1878$ s, rund $31{,}3$ Minuten`,
      solution: steps(
        tex`Dicke in cm: $0{,}050$ mm $= 0{,}0050$ cm. Volumen: $20\cdot 0{,}0050 = 0{,}10$ cm³.`,
        tex`Masse: $0{,}10\cdot 10{,}5 = 1{,}05$ g, also $n = \dfrac{1{,}05}{107{,}87} = 9{,}734\cdot 10^{-3}$ mol.`,
        tex`Ein Elektron pro Silberatom: $Q = nzF = 9{,}734\cdot 10^{-3}\cdot 96\,485 = 939{,}2$ C.`,
        tex`Zeit: $t = \dfrac{Q}{I} = \dfrac{939{,}2}{0{,}50} = 1878$ s, rund $31{,}3$ Minuten.`,
      ),
    },
  },
  organic: {
    "organic-1": {
      problem: tex`Gib die Summenformeln des Alkans mit sechs und des Alkens mit vier Kohlenstoffatomen an.`,
      hint: "Alkane sind CₙH₂ₙ₊₂, Alkene CₙH₂ₙ.",
      answer: tex`$\ce{C6H14}$ und $\ce{C4H8}$`,
      solution: steps(
        tex`Alkan, $n = 6$: $2\cdot 6 + 2 = 14$ Wasserstoffe, also $\ce{C6H14}$ (Hexan).`,
        tex`Alken, $n = 4$: $2\cdot 4 = 8$ Wasserstoffe, also $\ce{C4H8}$ (ein Buten).`,
      ),
    },
    "organic-2": {
      problem: tex`Stell die Reaktionsgleichung für die vollständige Verbrennung von Propan, $\ce{C3H8}$, auf.`,
      hint: "Erst Kohlenstoff, dann Wasserstoff, Sauerstoff zum Schluss – der steht als Einziger allein.",
      answer: tex`$\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$`,
      solution: steps(
        tex`Drei Kohlenstoffe ergeben $3\,\ce{CO2}$.`,
        tex`Acht Wasserstoffe ergeben $4\,\ce{H2O}$.`,
        tex`Sauerstoffatome rechts: $3\cdot 2 + 4 = 10$, also $5\,\ce{O2}$.`,
        tex`Also $\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$. Die Formelsammlung sagt dasselbe: $\tfrac{3n + 1}{2} = 5$ für $n = 3$.`,
      ),
    },
    "organic-3": {
      problem: tex`Bestimme die Doppelbindungsäquivalente von Benzol, $\ce{C6H6}$, und von Cyclohexen, $\ce{C6H10}$, und sag, wofür die Zahl jeweils steht.`,
      hint: "Jeder Ring und jede Doppelbindung zählt eins.",
      answer: tex`Benzol $4$ (ein Ring und drei Doppelbindungen); Cyclohexen $2$ (ein Ring und eine Doppelbindung)`,
      solution: steps(
        tex`Formel: $\text{DBÄ} = \dfrac{2C + 2 - H}{2}$, wenn kein Stickstoff und kein Halogen drin ist.`,
        tex`Benzol: $\dfrac{12 + 2 - 6}{2} = 4$ – ein Ring plus drei Doppelbindungen in der Kekulé-Formel.`,
        tex`Cyclohexen: $\dfrac{12 + 2 - 10}{2} = 2$ – ein Ring plus eine Doppelbindung.`,
      ),
    },
    "organic-4": {
      problem: tex`Propansäure reagiert mit Methanol und etwas Schwefelsäure. Benenne den entstehenden Ester, gib seine Summenformel und seine molare Masse an. C $12{,}0$, H $1{,}0$, O $16{,}0$.`,
      hint: "Säure und Alkohol geben den Namen, dazwischen geht Wasser verloren.",
      answer: tex`Propansäuremethylester (Methylpropanoat), $\ce{C4H8O2}$, $M = 88{,}0$ g/mol`,
      solution: steps(
        tex`$\ce{C2H5COOH + CH3OH <=>[H+] C2H5COOCH3 + H2O}$.`,
        tex`Name: Säure, dann Alkoholrest, dann „ester“: Propansäuremethylester.`,
        tex`Formel: $\ce{C3H6O2} + \ce{CH4O} - \ce{H2O} = \ce{C4H8O2}$.`,
        tex`Molare Masse: $4\cdot 12{,}0 + 8\cdot 1{,}0 + 2\cdot 16{,}0 = 88{,}0$ g/mol.`,
      ),
    },
    "organic-5": {
      problem: tex`$0{,}10$ mol eines Kohlenwasserstoffs verbrennen vollständig zu $17{,}6$ g Kohlenstoffdioxid und $7{,}2$ g Wasser. Der Kohlenwasserstoff entfärbt Bromwasser. Bestimme seine Summenformel und seine Stoffklasse. $M(\ce{CO2}) = 44{,}0$ und $M(\ce{H2O}) = 18{,}0$ g/mol.`,
      hint: "Jeder Kohlenstoff landet in einem CO₂, je zwei Wasserstoffe in einem H₂O. Dann die Formel mit dem Bromwasser-Test abgleichen.",
      answer: tex`$\ce{C4H8}$, ein Alken`,
      solution: steps(
        tex`$\ce{CO2}$: $\dfrac{17{,}6}{44{,}0} = 0{,}40$ mol, also $0{,}40$ mol Kohlenstoffatome, $4$ pro Molekül.`,
        tex`$\ce{H2O}$: $\dfrac{7{,}2}{18{,}0} = 0{,}40$ mol, also $0{,}80$ mol Wasserstoffatome, $8$ pro Molekül.`,
        tex`Summenformel: $\ce{C4H8}$, Doppelbindungsäquivalente $\dfrac{8 + 2 - 8}{2} = 1$.`,
        tex`Das könnte ein Ring oder eine Doppelbindung sein. Dass es Bromwasser entfärbt, zeigt eine $\ce{C=C}$-Doppelbindung – also ein Alken, ein Buten.`,
      ),
    },
    "organic-6": {
      problem: tex`Ein Alkohol $\ce{C3H8O}$ wird oxidiert. Das Produkt lässt sich nicht weiter oxidieren und ist nicht sauer. Bestimme Alkohol und Produkt. Aus $6{,}0$ g Alkohol entstanden $4{,}8$ g Produkt – wie groß ist die Ausbeute? C $12{,}0$, H $1{,}0$, O $16{,}0$.`,
      hint: "Ein primärer Alkohol geht bis zur Säure weiter, ein sekundärer bleibt beim Keton stehen. Für die Ausbeute Stoffmengen vergleichen, nicht Gramm.",
      answer: tex`Propan-2-ol, oxidiert zu Propanon; Ausbeute 82,8 %`,
      solution: steps(
        tex`Ein primärer Alkohol würde ein Aldehyd und dann eine Säure geben. Ein Produkt, das stehen bleibt und nicht sauer ist, ist ein Keton – der Alkohol ist also sekundär: Propan-2-ol.`,
        tex`Produkt: Propanon (Aceton), $\ce{CH3COCH3}$, Summenformel $\ce{C3H6O}$.`,
        tex`Molare Massen: Alkohol $3\cdot 12{,}0 + 8\cdot 1{,}0 + 16{,}0 = 60{,}0$ g/mol; Propanon $58{,}0$ g/mol.`,
        tex`Stoffmengen: Alkohol $\dfrac{6{,}0}{60{,}0} = 0{,}100$ mol, theoretisch also $0{,}100$ mol Propanon. Tatsächlich $\dfrac{4{,}8}{58{,}0} = 0{,}0828$ mol.`,
        tex`Ausbeute: $\dfrac{0{,}0828}{0{,}100}\cdot 100\,\% = 82{,}8\,\%$.`,
      ),
    },
  },
  analysis: {
    "analysis-1": {
      problem: tex`Auf einem Chromatogramm ist ein Farbstoff $3{,}2$ cm von der Startlinie gewandert, die Fließmittelfront $8{,}0$ cm. Bestimme seinen $R_\text{f}$-Wert.`,
      hint: "Laufstrecke der Substanz durch Laufstrecke der Fließmittelfront, beide ab der Startlinie.",
      answer: tex`$R_\text{f} = 0{,}40$`,
      solution: steps(
        tex`$R_\text{f} = \dfrac{3{,}2}{8{,}0} = 0{,}40$.`,
        tex`Zwischen $0$ und $1$, wie es sein muss.`,
      ),
    },
    "analysis-2": {
      problem: tex`Eine Infrarot-Absorption liegt bei der Wellenlänge $5{,}85$ μm. Bestimme ihre Wellenzahl in cm⁻¹.`,
      hint: "Erst die Wellenlänge in Zentimeter: 1 μm sind 10⁻⁴ cm.",
      answer: tex`$1709$ cm⁻¹`,
      solution: steps(
        tex`In cm: $5{,}85$ μm $= 5{,}85\cdot 10^{-4}$ cm.`,
        tex`Wellenzahl: $\tilde\nu = \dfrac{1}{5{,}85\cdot 10^{-4}} = 1709$ cm⁻¹.`,
        tex`Genau dort absorbiert eine $\ce{C=O}$-Bindung, etwa in einem Keton oder einer Carbonsäure.`,
      ),
    },
    "analysis-3": {
      problem: tex`Eine Lösung in einer $1{,}0$ cm-Küvette hat die Extinktion $0{,}45$. Der molare Extinktionskoeffizient ist $15\,000$ L/(mol cm). Bestimme die Konzentration.`,
      hint: "Lambert-Beer, nach c umgestellt.",
      answer: tex`$3{,}0\cdot 10^{-5}$ mol/L`,
      solution: steps(
        tex`Lambert-Beer: $E = \varepsilon cd$, also $c = \dfrac{E}{\varepsilon d}$.`,
        tex`Also $c = \dfrac{0{,}45}{15\,000\cdot 1{,}0} = 3{,}0\cdot 10^{-5}$ mol/L.`,
      ),
    },
    "analysis-4": {
      problem: tex`Eine Probe hat die Extinktion $0{,}30$. Wie viel Prozent des Lichts kommen durch? Welche Extinktion hätte eine Probe, die nur 10 % durchlässt?`,
      hint: "Extinktion ist lg(I₀/I). Den Logarithmus machst du mit einer Zehnerpotenz rückgängig.",
      answer: tex`Rund 50,1 % kommen durch; 10 % heißt Extinktion $1{,}0$`,
      solution: steps(
        tex`Aus $E = \lg\dfrac{I_0}{I}$: $\dfrac{I}{I_0} = 10^{-E} = 10^{-0{,}30} = 0{,}501$.`,
        tex`Rund 50,1 % kommen also durch – eine Extinktion von $0{,}3$ halbiert das Licht ungefähr.`,
        tex`Für 10 %: $E = \lg\dfrac{1}{0{,}10} = \lg 10 = 1{,}0$.`,
      ),
    },
    "analysis-5": {
      problem: tex`$5{,}0$ mL einer Probe werden auf $100$ mL verdünnt, die verdünnte Lösung hat die Extinktion $0{,}36$. Ein Standard mit $2{,}0\cdot 10^{-4}$ mol/L in derselben Küvette gibt $0{,}48$, und die Extinktion ist proportional zur Konzentration. Bestimme die Konzentration der ursprünglichen Probe in mol/L und in g/L, wenn der Stoff $M = 160$ g/mol hat.`,
      hint: "Der Standard liefert dir εd, ohne dass du beides einzeln brauchst. Dann die Verdünnung rückgängig machen – dadurch wird die Konzentration größer, nicht kleiner.",
      answer: tex`$3{,}0\cdot 10^{-3}$ mol/L, das sind $0{,}48$ g/L`,
      solution: steps(
        tex`Proportionalität: $\dfrac{c}{2{,}0\cdot 10^{-4}} = \dfrac{0{,}36}{0{,}48}$, die verdünnte Lösung hat also $c = 1{,}5\cdot 10^{-4}$ mol/L.`,
        tex`Verdünnungsfaktor: $\dfrac{100}{5{,}0} = 20$.`,
        tex`Ursprüngliche Probe: $1{,}5\cdot 10^{-4}\cdot 20 = 3{,}0\cdot 10^{-3}$ mol/L.`,
        tex`Massenkonzentration: $\beta = c\cdot M = 3{,}0\cdot 10^{-3}\cdot 160 = 0{,}48$ g/L.`,
      ),
    },
    "analysis-6": {
      problem: tex`Blaues Licht mit $450$ nm wird absorbiert. Bestimme die Energie pro Mol Photonen und entscheide, ob sie eine C–C-Einfachbindung ($348$ kJ/mol) spalten könnte. $h = 6{,}626\cdot 10^{-34}$ J s, $c = 2{,}998\cdot 10^{8}$ m/s, $N_\text{A} = 6{,}022\cdot 10^{23}$ pro mol.`,
      hint: "Erst die Energie eines Photons, dann auf ein Mol hochrechnen – dann ist sie mit einer Bindungsenthalpie vergleichbar.",
      answer: tex`$266$ kJ/mol – reicht nicht, um eine C–C-Bindung zu spalten`,
      solution: steps(
        tex`Ein Photon: $E = \dfrac{hc}{\lambda} = \dfrac{6{,}626\cdot 10^{-34}\cdot 2{,}998\cdot 10^{8}}{450\cdot 10^{-9}} = 4{,}414\cdot 10^{-19}$ J.`,
        tex`Ein Mol Photonen: $4{,}414\cdot 10^{-19}\cdot 6{,}022\cdot 10^{23} = 2{,}658\cdot 10^{5}$ J/mol.`,
        tex`Das sind $266$ kJ/mol, weniger als die $348$ kJ/mol, die eine C–C-Bindung braucht.`,
        tex`Sichtbares Licht wie dieses spaltet also keine C–C-Bindungen; dafür braucht es UV-Licht unter rund $344$ nm.`,
      ),
    },
  },
};
