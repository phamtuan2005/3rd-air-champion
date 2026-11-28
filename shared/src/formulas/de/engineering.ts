import type { SheetTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
// Where German engineering uses different symbols (U for voltage, effective
// values instead of rms, Haft- and Gleitreibung told apart by H and G), the
// German entry overrides the LaTeX so the sheet matches the student's lecture
// notes. germanNumbers() adds decimal commas and · automatically, but only in
// the latex: numbers in symbols and notes are written {,} and \cdot by hand.
const tex = String.raw;

export const ENGINEERING_DE: SheetTranslation = {
  units: {
    name: "Größen, Einheiten und Dimensionen",
    description: "SI-Einheiten und Vorsätze, eine Gleichung über ihre Dimensionen prüfen, und die Umrechnungen, die am meisten kosten.",
    formulas: {
      "SI base units": {
        name: "SI-Basiseinheiten",
        symbols: "Meter (Länge), Kilogramm (Masse), Sekunde (Zeit), Ampere (Stromstärke), Kelvin (Temperatur), Mol (Stoffmenge), Candela (Lichtstärke)",
        note: "Die Basiseinheit der Masse ist das Kilogramm, nicht das Gramm. Eine Masse in Gramm musst du umrechnen, bevor sie in irgendeine SI-Formel geht.",
      },
      "Derived units": {
        name: "Abgeleitete Einheiten",
        note: "Die solltest du auswendig können: Damit machst du aus einer unbekannten Einheit wieder Basiseinheiten, und genau so prüfst du eine Gleichung.",
      },
      "SI prefixes": {
        name: "SI-Vorsätze",
        note: "Ein Vorsatz an einer quadrierten Einheit wird mitquadriert: 1 mm² = 10⁻⁶ m², nicht 10⁻³ m². Das ist der häufigste Fehler in einer Spannungsrechnung überhaupt.",
      },
      "Dimensional analysis": {
        name: "Dimensionsanalyse",
        latex: tex`[Q] = M^{a}\,L^{b}\,T^{c} \qquad [\text{Kraft}] = M\,L\,T^{-2} \qquad [\text{Druck}] = M\,L^{-1}T^{-2} \qquad [\text{Energie}] = M\,L^{2}T^{-2}`,
        symbols: tex`$M$ Masse, $L$ Länge, $T$ Zeit`,
        note: "Bei einer richtigen Gleichung haben beide Seiten dieselbe Dimension. Der Check dauert Sekunden, kostet nichts und findet eine falsche Formel sofort — mach ihn, bevor du Zahlen einsetzt.",
      },
      "Converting units": {
        name: "Einheiten umrechnen",
        note: "Multiplizier mit einem Bruch, der eins ergibt, und schreib die gewünschte Einheit nach oben. Dann kürzt sich die alte Einheit sichtbar weg, und darum geht's.",
      },
      "Degrees and radians": {
        name: "Grad und Bogenmaß",
        latex: tex`\theta_\text{rad} = \frac{\pi}{180}\,\theta_\text{Grad} \qquad 1\ \text{min}^{-1} = \frac{2\pi}{60}\ \text{rad/s}`,
        note: "Jede Formel, in der ein Winkel in einer Ableitung, einer Reihe oder einer e-Funktion steckt, braucht Bogenmaß. Der Taschenrechner sagt dir das nicht.",
      },
    },
  },
  uncertainty: {
    name: "Messen und Messunsicherheit",
    description: "Was ein Laborergebnis wert ist: Mittelwert, Streuung, wie sich Unsicherheiten fortpflanzen, und eine Gerade durch Messwerte legen.",
    formulas: {
      "Mean and standard deviation": {
        name: "Mittelwert und Standardabweichung",
        symbols: tex`$n$ Anzahl der Messwerte, $s$ empirische Standardabweichung`,
        note: tex`Durch $n-1$ teilen, nicht durch $n$: Deine Messwerte sind eine Stichprobe, nicht die ganze Grundgesamtheit. Dein Taschenrechner hat beides — schau nach, welche Taste du gedrückt hast.`,
      },
      "Uncertainty of the mean": {
        name: "Unsicherheit des Mittelwerts",
        note: "Viermal so viele Messungen halbieren das gerade mal. Ab einem gewissen Punkt bringt ein besseres Messgerät mehr als noch mehr Wiederholungen.",
      },
      "Absolute and relative uncertainty": {
        name: "Absolute und relative Unsicherheit",
        latex: tex`\text{relativ} = \frac{\Delta x}{|x|} \qquad \text{prozentual} = \frac{\Delta x}{|x|} \cdot 100\,\%`,
        note: "Gib ein Ergebnis auf dieselbe Nachkommastelle an wie seine Unsicherheit, und runde die Unsicherheit selbst auf eine oder zwei geltende Ziffern.",
      },
      "Adding and subtracting quantities": {
        name: "Addieren und subtrahieren",
        note: "Bei unabhängigen Messwerten addieren sich die absoluten Unsicherheiten quadratisch. Wenn du zwei fast gleich große Zahlen voneinander abziehst, bleibt die absolute Unsicherheit gleich und die relative wird katastrophal.",
      },
      "Multiplying and dividing quantities": {
        name: "Multiplizieren und dividieren",
        note: "Hier addieren sich die relativen Unsicherheiten quadratisch. Dividieren verhält sich genau wie multiplizieren.",
      },
      "Raising to a power": {
        name: "Potenzieren",
        note: tex`Eine dritte Potenz verdreifacht die relative Unsicherheit: Ein auf $1\,\%$ genau gemessener Durchmesser gibt ein Volumen auf $3\,\%$ genau.`,
      },
      "General propagation": {
        name: "Allgemeine Fehlerfortpflanzung",
        note: "Die Regel, aus der die anderen kommen. Nimm sie, wenn die Formel kein reines Produkt und keine reine Summe ist.",
      },
      "Least-squares straight line": {
        name: "Ausgleichsgerade nach kleinsten Quadraten",
        symbols: tex`legt $y = mx + c$ durch $n$ Punkte`,
        note: "Zeichne die Punkte erst mal auf. Ein guter Korrelationskoeffizient heißt noch lange nicht, dass der Zusammenhang linear ist.",
      },
    },
  },
  "complex-numbers": {
    name: "Komplexe Zahlen und Zeiger",
    description: "Die Rechnung, die aus einer Differentialgleichung über Wechselstrom oder Schwingungen ganz normales Rechnen macht.",
    formulas: {
      "Cartesian form": {
        name: "Kartesische Form (Normalform)",
        symbols: tex`$a = \operatorname{Re}(z)$, $b = \operatorname{Im}(z)$`,
        note: tex`In der Technik schreibt man $\mathrm{j}$ statt $i$, weil $i$ schon die Stromstärke ist. In der Mathematik steht $i$ für dasselbe.`,
      },
      "Modulus and argument": {
        name: "Betrag und Argument",
        note: tex`Das blanke $\arctan(b/a)$ verliert den Quadranten: Für $1+\mathrm{j}$ und $-1-\mathrm{j}$ kommt derselbe Winkel raus. Skizzier den Punkt, bevor du dem Rechner glaubst.`,
      },
      "Polar and exponential form": {
        name: "Polarform und Exponentialform",
        note: "Addieren und subtrahieren in der Normalform, multiplizieren, dividieren und potenzieren in der Exponentialform. Umrechnen geht meistens schneller, als sich mit der falschen Form zu quälen.",
      },
      "Euler's formula": {
        name: "Eulersche Formel",
        note: "Der Grund, warum komplexe Zahlen in der Technik überhaupt auftauchen: Sie macht aus Trigonometrie e-Funktionen, und die lassen sich viel leichter ableiten.",
      },
      "Multiplying and dividing": {
        name: "Multiplizieren und dividieren",
        note: "Beträge multiplizieren sich, Argumente addieren sich. Mit einer komplexen Zahl vom Betrag eins zu multiplizieren ist einfach eine Drehung.",
      },
      "Complex conjugate": {
        name: "Konjugiert komplexe Zahl",
        note: "Mit dem Konjugierten zu erweitern ist der Weg, j aus dem Nenner zu bekommen.",
      },
      "De Moivre's theorem": {
        name: "Satz von de Moivre",
        note: tex`Potenzieren heißt hier nur, das Argument zu multiplizieren, mehr nicht. Außerdem ist es der schnellste Weg zu einer Identität wie $\cos 2\varphi = \cos^2\varphi - \sin^2\varphi$.`,
      },
      "Roots of a complex number": {
        name: "Wurzeln einer komplexen Zahl",
        note: tex`Es gibt immer $n$ davon, gleichmäßig auf einem Kreis verteilt. Wer das $2\pi k$ vergisst, findet nur eine.`,
      },
      "Phasor of a sinusoid": {
        name: "Zeiger einer Sinusgröße",
        note: "Nur für eine feste Frequenz und nur im eingeschwungenen Zustand. Alle Zeiger einer Aufgabe müssen sich auf dieselbe Bezugsfunktion beziehen, entweder Kosinus oder Sinus.",
      },
    },
  },
  "linear-algebra": {
    name: "Matrizen und lineare Gleichungssysteme",
    description: "Viele Gleichungen auf einmal lösen, und das Eigenwertproblem hinter Schwingungen und Knicken.",
    formulas: {
      "Matrix multiplication": {
        name: "Matrizenmultiplikation",
        note: tex`Nur definiert, wenn $A$ so viele Spalten hat wie $B$ Zeilen, und im Allgemeinen ist $AB \ne BA$. Die Reihenfolge gehört zur Antwort dazu.`,
      },
      Transpose: {
        name: "Transponierte Matrix",
        note: "Beim Transponieren eines Produkts dreht sich die Reihenfolge um. Beim Invertieren genauso.",
      },
      "Determinant and inverse of a 2×2": {
        name: "Determinante und Inverse einer 2×2-Matrix",
        symbols: tex`für $A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}$`,
        note: "Hauptdiagonale tauschen, Nebendiagonale mit Minus, durch die Determinante teilen.",
      },
      "Determinant of a 3×3": {
        name: "Determinante einer 3×3-Matrix",
        note: "Achte auf das Minus beim mittleren Term. Wenn du nach einer Zeile oder Spalte mit einer Null entwickelst, sparst du dir Arbeit.",
      },
      "Solving a linear system": {
        name: "Lineares Gleichungssystem lösen",
        note: tex`Genau dann eindeutig lösbar, wenn $\det A \ne 0$. Rechne per Gauß-Verfahren statt über die Inverse: Das geht schneller und du verrechnest dich seltener.`,
      },
      "Cramer's rule": {
        name: "Cramersche Regel",
        symbols: tex`$A_i$ ist $A$, wobei die $i$-te Spalte durch $\mathbf{b}$ ersetzt wird`,
        note: "Praktisch bei zwei oder drei Unbekannten, darüber hinaus hoffnungslos.",
      },
      "Eigenvalues and eigenvectors": {
        name: "Eigenwerte und Eigenvektoren",
        symbols: tex`$\lambda$ Eigenwert, $\mathbf{v}$ Eigenvektor, nie der Nullvektor`,
        note: tex`Bei einer schwingenden Struktur sind die Eigenwerte die Quadrate der Eigenkreisfrequenzen, also $\omega^2$ und nicht die Frequenzen selbst; bei einem Rahmen sind es die Knicklasten. Ein Eigenvektor ist nur bis auf einen Faktor festgelegt.`,
      },
    },
  },
  calculus: {
    name: "Analysis für Ingenieure",
    description: "Die Integrationsverfahren, Reihen und numerischen Tricks, die im ersten Studienjahr vorausgesetzt werden.",
    formulas: {
      "Integration by parts": {
        name: "Partielle Integration",
        note: tex`Nimm für $u$ den Teil, der beim Ableiten einfacher wird — meistens eine Potenz von $x$ oder ein Logarithmus.`,
      },
      "Integration by substitution": {
        name: "Integration durch Substitution",
        note: "Beim bestimmten Integral rechnest du besser die Grenzen mit um, statt am Ende zurückzusubstituieren.",
      },
      "Partial fractions": {
        name: "Partialbruchzerlegung",
        note: "So wird aus einer sperrigen gebrochenrationalen Funktion zweimal Logarithmus — und später ist es der Weg, eine Übertragungsfunktion zurückzutransformieren.",
      },
      "Partial derivatives": {
        name: "Partielle Ableitungen",
        note: "Nach einer Variablen ableiten, die anderen festhalten. Sonst ändert sich am Ableiten nichts.",
      },
      "Total differential": {
        name: "Totales Differential",
        note: "Wie sich ein kleiner Fehler in jeder Eingangsgröße auf das Ergebnis durchschlägt — dieselbe Idee, auf der die Fehlerfortpflanzung aufbaut.",
      },
      "Taylor and Maclaurin series": {
        name: "Taylor- und Maclaurin-Reihe",
        note: tex`Die Maclaurin-Reihe ist der Fall $a = 0$. Die Reihe abzubrechen ist der Weg, ein nichtlineares Modell um einen Arbeitspunkt zu linearisieren.`,
      },
      "Series worth knowing": {
        name: "Reihen, die du kennen solltest",
        note: tex`Die Binomialreihe braucht $|x| < 1$. Die anderen drei konvergieren für jedes $x$.`,
      },
      "Small-angle approximations": {
        name: "Kleinwinkelnäherung",
        note: tex`Nur im Bogenmaß. Das ist der Schritt, der aus einem Pendel eine harmonische Schwingung macht, und er setzt stillschweigend voraus, dass $\theta$ klein bleibt.`,
      },
      "Trapezium and Simpson's rule": {
        name: "Trapezregel und Simpson-Regel",
        symbols: tex`$h = \dfrac{b-a}{n}$, $f_i = f(a + ih)$`,
        note: tex`Die Simpson-Regel braucht eine gerade Anzahl Streifen und wechselt zwischen den Rändern zwischen $4$ und $2$. Bei gleichem Aufwand ist sie viel genauer als die Trapezregel.`,
      },
      "Newton-Raphson method": {
        name: "Newton-Verfahren",
        note: "Konvergiert von einem guten Startwert aus sehr schnell und kann von einem schlechten aus oder in der Nähe eines Extremums komplett davonlaufen. Skizzier die Funktion vorher.",
      },
    },
  },
  "differential-equations": {
    name: "Differentialgleichungen",
    description: "Gleichungen erster und zweiter Ordnung, und der gedämpfte Schwinger, auf den jede Ingenieurvorlesung zurückkommt.",
    formulas: {
      "Separable equations": {
        name: "Trennung der Variablen",
        note: "Verlier die Integrationskonstante nicht, und setz die Anfangsbedingung lieber vor dem Vereinfachen ein als danach.",
      },
      "Linear first order": {
        name: "Lineare DGL erster Ordnung",
        symbols: tex`$\mu$ integrierender Faktor`,
        note: tex`Die Gleichung muss vorher genau diese Form haben: Der Vorfaktor von $\mathrm{d}y/\mathrm{d}x$ muss $1$ sein.`,
      },
      "Growth and decay": {
        name: "Wachstum und Zerfall",
        note: "Abkühlen, Entladen, radioaktiver Zerfall und Populationswachstum sind alle dieselbe Gleichung.",
      },
      "First-order step response": {
        name: "Sprungantwort erster Ordnung",
        symbols: tex`$\tau$ Zeitkonstante (s), $K$ Endwert`,
        note: tex`Nach einer Zeitkonstante $63\,\%$ des Wegs, nach drei $95\,\%$, nach fünf praktisch alles. Ein ladender Kondensator und ein sich erwärmendes Thermoelement folgen derselben Kurve.`,
      },
      "Linear second order, constant coefficients": {
        name: "Lineare DGL zweiter Ordnung mit konstanten Koeffizienten",
        note: "Löse zuerst die charakteristische Gleichung; ihre Wurzeln entscheiden, welche der drei Formen unten herauskommt.",
      },
      "The three cases": {
        name: "Die drei Fälle",
        latex: tex`\text{reell, verschieden: } y = A\mathrm{e}^{\lambda_1 t} + B\mathrm{e}^{\lambda_2 t} \qquad \text{doppelt: } y = (A + Bt)\,\mathrm{e}^{\lambda t} \qquad \text{komplex } \alpha \pm \mathrm{j}\beta: \; y = \mathrm{e}^{\alpha t}\left(A\cos\beta t + B\sin\beta t\right)`,
        note: "Komplexe Wurzeln heißen, das System schwingt, und ein negativer Realteil heißt, die Schwingung klingt ab.",
      },
      "Damped oscillator": {
        name: "Gedämpfter Schwinger",
        latex: tex`m\ddot{x} + c\dot{x} + Dx = 0 \qquad \omega_0 = \sqrt{\frac{D}{m}} \qquad \zeta = \frac{c}{2\sqrt{Dm}}`,
        symbols: tex`$\omega_0$ ungedämpfte Eigenkreisfrequenz (rad/s), $\zeta$ Dämpfungsgrad (einheitenlos), $D$ Federkonstante (N/m), $c$ Dämpfungskonstante (N·s/m)`,
        note: tex`$\zeta < 1$ schwach gedämpft, also schwingend; $\zeta = 1$ aperiodischer Grenzfall, am schnellsten zur Ruhe ohne Überschwingen; $\zeta > 1$ stark gedämpft und träge. Ein Autofahrwerk liegt deutlich unter $1$, etwa bei $0{,}2$ bis $0{,}5$ — ein bisschen Nachschwingen für mehr Komfort.`,
      },
      "Damped natural frequency": {
        name: "Gedämpfte Eigenkreisfrequenz",
        note: "Die Dämpfung macht die Schwingung nicht nur kleiner, sondern auch langsamer — bei schwacher Dämpfung allerdings kaum merklich.",
      },
      Resonance: {
        name: "Resonanz",
        note: tex`Die Erregerfrequenz, bei der die Auslenkungsamplitude am größten wird. Ein Maximum gibt es überhaupt nur, solange $\zeta < 1/\sqrt{2}$ ist; darüber bügelt die Dämpfung es weg.`,
      },
    },
  },
  statics: {
    name: "Statik starrer Körper",
    description: "Freikörperbilder, Gleichgewicht, Fachwerke, Reibung — und wo die Fläche eines Querschnitts sitzt.",
    formulas: {
      "Conditions for equilibrium": {
        name: "Gleichgewichtsbedingungen",
        note: "Drei Gleichungen, also höchstens drei Unbekannte. Zeichne jedes Mal zuerst das Freikörperbild: Die meisten Statikfehler sind eine vergessene Kraft, nicht verrechnete Algebra.",
      },
      "Resolving a force": {
        name: "Kraft zerlegen",
        note: tex`Hier wird $\theta$ von der $x$-Achse aus gemessen. Die Komponente entlang der Achse, von der aus $\theta$ gemessen wird, bekommt immer den $\cos$ — markier den Winkel also im Bild.`,
      },
      "Moment of a force": {
        name: "Moment einer Kraft",
        symbols: tex`$d$ senkrechter Abstand vom Drehpunkt zur Wirkungslinie der Kraft`,
        note: "Senkrechter Abstand, nicht der Abstand zum Angriffspunkt. Wenn du das Moment um einen Punkt bildest, an dem eine Unbekannte angreift, fliegt sie aus der Gleichung.",
      },
      "Moment of a couple": {
        name: "Moment eines Kräftepaars",
        symbols: tex`$d$ senkrechter Abstand zwischen den beiden gleich großen, entgegengesetzten Kräften`,
        note: "Ein Kräftepaar hat um jeden Punkt dasselbe Moment, du kannst es also beliebig auf dem Körper verschieben.",
      },
      "Static and kinetic friction": {
        name: "Haft- und Gleitreibung",
        latex: tex`F_\text{R,H} \le \mu_\text{H}\,F_\text{N} \qquad F_\text{R,G} = \mu_\text{G}\,F_\text{N}`,
        symbols: tex`$\mu_\text{H}$ Haftreibungszahl, $\mu_\text{G}$ Gleitreibungszahl, $F_\text{N}$ Normalkraft`,
        note: tex`Die Haftreibung ist so groß, wie sie sein muss, bis zur Grenze; die Gleitreibung ist fest. $\mu_\text{G} < \mu_\text{H}$ — darum rutscht etwas plötzlich los statt allmählich.`,
      },
      "Angle of friction": {
        name: "Reibungswinkel",
        latex: tex`\tan\varphi = \mu_\text{H}`,
        note: "Die steilste Schräge, auf der ein Klotz liegen bleibt. Von der Masse hängt das nicht ab, was die meisten überrascht.",
      },
      "Method of joints": {
        name: "Knotenpunktverfahren",
        latex: tex`\text{an jedem Knoten: } \sum F_x = 0, \quad \sum F_y = 0`,
        note: "Zwei Gleichungen pro Knoten, fang also an einem Knoten mit höchstens zwei unbekannten Stäben an. Nimm für jeden Stab Zug an; ein negatives Ergebnis heißt dann Druck, und du musstest nie raten.",
      },
      "Distributed load": {
        name: "Streckenlast",
        symbols: tex`$w$ Last je Länge (N/m), $L$ Länge, über die sie wirkt`,
        note: "Fürs Momentenbilden ersetzt du sie durch ihre Resultierende im Schwerpunkt der belasteten Länge, bei einer Gleichstreckenlast also in der Mitte.",
      },
      "Centroid of a composite area": {
        name: "Flächenschwerpunkt zusammengesetzter Flächen",
        note: "Ein Loch zählt als negative Fläche, und das ist meistens einfacher, als die Form drumherum zu zerlegen.",
      },
      "Second moment of area": {
        name: "Flächenträgheitsmoment",
        symbols: tex`$b$ Breite, $h$ Höhe in Biegerichtung, $d$ Durchmesser`,
        note: "Die Höhe geht in der dritten Potenz ein, ein hochkant stehender Balken ist also deutlich steifer als derselbe flach liegend. Beide Werte gelten für die Schwerachse.",
      },
      "Parallel axis theorem": {
        name: "Satz von Steiner",
        symbols: tex`$I_\text{c}$ bezogen auf die Schwerachse, $d$ Abstand der beiden parallelen Achsen`,
        note: "Das geht nur von der Schwerachse nach außen. Zwischen zwei Achsen, die beide nicht durch den Schwerpunkt gehen, musst du unterwegs über den Schwerpunkt.",
      },
    },
  },
  materials: {
    name: "Spannung, Dehnung und Balken",
    description: "Ob ein Bauteil seine Last trägt: Spannung und Dehnung, Steifigkeit, Biegung, Torsion und Knicken.",
    formulas: {
      "Direct stress and strain": {
        name: "Normalspannung und Dehnung",
        symbols: tex`$\sigma$ Spannung (Pa), $F$ Kraft (N), $A$ Querschnittsfläche (m²), $\varepsilon$ Dehnung (einheitenlos), $L_0$ Ausgangslänge`,
        note: "Die Dehnung hat keine Einheit. Eine Spannung in N/mm² ist dieselbe Zahl wie in MPa — darum geben Ingenieure sie in MPa an.",
      },
      "Young's modulus": {
        name: "Elastizitätsmodul",
        symbols: tex`$E$ Elastizitätsmodul (Pa, meist in GPa angegeben)`,
        note: "Nur im elastischen Bereich, unterhalb der Proportionalitätsgrenze. Jenseits der Streckgrenze geht das Material nicht mehr zurück.",
      },
      "Shear stress and modulus": {
        name: "Schubspannung und Schubmodul",
        symbols: tex`$\tau$ Schubspannung (Pa), $\gamma$ Schiebung, $G$ Schubmodul (Pa)`,
        note: "Die Fläche ist hier die parallel zur Kraft, nicht die senkrechte wie bei der Normalspannung.",
      },
      "Poisson's ratio": {
        name: "Querkontraktionszahl",
        note: tex`Bei den meisten Metallen etwa $0{,}3$. Zieh an einem Stab und er wird dünner — genau das hält das Minuszeichen fest.`,
      },
      "Strain energy": {
        name: "Formänderungsenergie",
        symbols: tex`$V$ Volumen des Bauteils`,
        note: "Die Fläche unter dem Kraft-Verlängerungs-Diagramm. Das ist es, was eine Feder speichert und was eine Knautschzone aufnehmen muss.",
      },
      "Thermal strain": {
        name: "Wärmedehnung",
        symbols: tex`$\alpha$ Längenausdehnungskoeffizient (1/K)`,
        note: "Die Spannung entsteht nur, wenn sich das Bauteil nicht ausdehnen darf. Ein voll eingespannter Stahlstab baut schon bei mäßiger Erwärmung enorme Spannungen auf — darum haben Brücken Dehnungsfugen.",
      },
      "Bending stress": {
        name: "Biegespannung",
        latex: tex`\sigma = \frac{M\,y}{I} \qquad \sigma_\text{max} = \frac{M}{W}, \quad W = \frac{I}{y_\text{max}}`,
        symbols: tex`$M$ Biegemoment (N·m), $y$ Abstand von der neutralen Faser, $W$ Widerstandsmoment (m³)`,
        note: "An der neutralen Faser ist die Spannung null, am Rand am größten. Darum verdient das Material in der Mitte eines Balkens am wenigsten sein Geld, und darum gibt es I-Profile.",
      },
      "Beam deflection": {
        name: "Durchbiegung",
        latex: tex`\text{Kragarm, Last am Ende: } \delta = \frac{F L^{3}}{3EI} \qquad \text{Träger auf zwei Stützen, Last mittig: } \delta = \frac{F L^{3}}{48EI} \qquad \text{Träger auf zwei Stützen, Gleichlast: } \delta = \frac{5 w L^{4}}{384EI}`,
        note: tex`Die Länge steht in der dritten oder vierten Potenz: Die Stützweite zu verdoppeln ist viel schlimmer, als die Last zu verdoppeln. $EI$ ist die Biegesteifigkeit — um einen Träger steifer zu machen, mach ihn erst mal höher, bevor du das Material wechselst.`,
      },
      "Torsion of a circular shaft": {
        name: "Torsion einer Welle mit Kreisquerschnitt",
        symbols: tex`$T$ Torsionsmoment (N·m), $J$ polares Flächenträgheitsmoment (m⁴), $\theta$ Verdrehwinkel (rad)`,
        note: tex`Nur für den Kreisquerschnitt. Beim Kreis ist $J$ doppelt so groß wie $I$, und die beiden zu verwechseln ist ein häufiger und teurer Fehler.`,
      },
      "Euler buckling": {
        name: "Eulersche Knicklast",
        symbols: tex`$L_\text{e}$ Knicklänge: beidseitig gelenkig $L$, beidseitig eingespannt $0{,}5L$, einseitig eingespannt und frei $2L$`,
        note: tex`Ein schlanker Stab knickt lange bevor er die Streckgrenze erreicht, und das $I$ hier ist das kleinste — geknickt wird um die schwächste Achse.`,
      },
      "Factor of safety": {
        name: "Sicherheitsbeiwert",
        note: "Er deckt ab, was die Rechnung nicht weiß: Überlast, Fehlstellen, Korrosion, Ermüdung. Die Zahl kommt aus den Folgen eines Versagens, nicht aus der Rechnung.",
      },
    },
  },
  fluids: {
    name: "Strömungsmechanik",
    description: "Druck im ruhenden Fluid, Strömung in Rohren, Bernoulli — und laminar von turbulent unterscheiden.",
    formulas: {
      "Density and pressure": {
        name: "Dichte und Druck",
        note: "Druck ist Kraft, verteilt auf eine Fläche: Dieselbe Kraft auf weniger Fläche drückt härter. Genau das ist eine Reißzwecke, und darum hinterlässt ein Stöckelschuh Dellen im Dielenboden, wo ein Turnschuh keine macht.",
      },
      "Hydrostatic pressure": {
        name: "Hydrostatischer Druck",
        symbols: tex`$p_0$ Druck an der Oberfläche, $h$ Tiefe darunter`,
        note: "Er hängt von der Tiefe ab, nicht von der Form oder Breite des Gefäßes. Der Überdruck lässt den Luftdruck weg, der absolute Druck schließt ihn ein — für Gasgesetze brauchst du den absoluten.",
      },
      "Force on a submerged surface": {
        name: "Kraft auf eine getauchte Fläche",
        symbols: tex`$\bar h$ Tiefe des Flächenschwerpunkts`,
        note: "Für den Betrag der Kraft nimmst du den Schwerpunkt, angreifen tut sie aber tiefer, weil der Druck unten größer ist.",
      },
      Buoyancy: {
        name: "Auftrieb",
        latex: tex`F_\text{A} = \rho\,g\,V_\text{verdrängt}`,
        symbols: tex`$F_\text{A}$ Auftriebskraft, $V_\text{verdrängt}$ verdrängtes Flüssigkeitsvolumen`,
        note: "Die Dichte ist die des Fluids, nie die des Körpers.",
      },
      Continuity: {
        name: "Kontinuitätsgleichung",
        note: "Für inkompressible Strömung: Im engeren Rohr fließt es schneller. Bei einem Gas nimmst du die Form mit dem Massenstrom.",
      },
      "Bernoulli's equation": {
        name: "Bernoulli-Gleichung",
        latex: tex`p + \tfrac{1}{2}\rho v^{2} + \rho\,g\,z = \text{konstant}`,
        note: "Entlang einer Stromlinie, stationär, inkompressibel, ohne Reibung und ohne Pumpe dazwischen. Echte Rohrleitungen verletzen die Reibungsbedingung, und genau das repariert der Druckverlustterm.",
      },
      "Reynolds number": {
        name: "Reynolds-Zahl",
        note: tex`Einheitenlos — das Verhältnis von Trägheits- zu Zähigkeitskräften. Im Rohr ist es unterhalb von etwa $2300$ laminar und oberhalb von etwa $4000$ turbulent, dazwischen entscheidet das Rohr.`,
      },
      Viscosity: {
        name: "Viskosität",
        symbols: tex`$\mu$ dynamische Viskosität (Pa·s), $\nu$ kinematische Viskosität (m²/s)`,
        note: "Schau nach, welche Viskosität eine Formel haben will. Die beiden unterscheiden sich um die Dichte und werden ständig verwechselt.",
      },
      "Head loss in a pipe": {
        name: "Verlusthöhe im Rohr",
        latex: tex`h_\text{V} = \lambda\,\frac{L}{d}\,\frac{v^{2}}{2g}`,
        symbols: tex`$h_\text{V}$ Verlusthöhe (m), $\lambda$ Rohrreibungszahl, aus dem Moody-Diagramm abgelesen`,
        note: tex`Eine Höhe, kein Druck: Mal $\rho g$ wird daraus der Druckverlust $\Delta p = \lambda\,\frac{L}{d}\,\frac{\rho v^{2}}{2}$. Englische Bücher schreiben $f$ statt $\lambda$, und manche nehmen eine viermal kleinere Reibungszahl mit $4f$ in der Formel — schau nach, für welche dein Diagramm gezeichnet ist.`,
      },
      "Laminar flow in a pipe": {
        name: "Laminare Rohrströmung (Hagen-Poiseuille)",
        note: "Nur bei laminarer Strömung. Der Durchmesser geht in der vierten Potenz ein: Halber Durchmesser, ein Sechzehntel Volumenstrom.",
      },
      "Drag force": {
        name: "Luft- und Strömungswiderstand",
        symbols: tex`$C_\text{D}$ Widerstandsbeiwert (auch $c_\text{w}$), $A$ Stirnfläche`,
        note: "Er wächst mit dem Quadrat der Geschwindigkeit, die nötige Leistung also mit der dritten Potenz. Darum kostet Autobahn so viel mehr Sprit als Stadtverkehr.",
      },
    },
  },
  thermodynamics: {
    name: "Thermodynamik und Wärmeübertragung",
    description: "Energiebilanzen für Gase und Maschinen, und die drei Wege, auf denen Wärme von A nach B kommt.",
    formulas: {
      "First law": {
        name: "Erster Hauptsatz",
        symbols: tex`$Q$ zugeführte Wärme, $W$ vom System verrichtete Arbeit`,
        note: "Achte auf die Vorzeichenkonvention. Hier zählt abgegebene Arbeit positiv, daher das Minus; viele deutsche Lehrbücher schreiben ΔU = Q + W mit am System verrichteter Arbeit. Entscheide dich für eine und schreib dazu, welche.",
      },
      "Ideal gas law": {
        name: "Ideale Gasgleichung",
        symbols: tex`$R = 8{,}314$ J/(mol·K), $R_\text{s} = R/M$ spezifische Gaskonstante (J/(kg·K))`,
        note: "Immer absoluter Druck und Kelvin. Celsius in einem Gasgesetz ist der Klassiker, mit dem man um hunderte Prozent danebenliegt.",
      },
      "Sensible and latent heat": {
        name: "Fühlbare und latente Wärme",
        symbols: tex`$c$ spezifische Wärmekapazität (J/(kg·K)), $L$ spezifische Umwandlungswärme (J/kg)`,
        note: "Während eines Phasenübergangs ändert sich die Temperatur nicht. Eine Aufgabe, die über einen Phasenübergang geht, braucht also beide Terme, sauber in Abschnitten gerechnet.",
      },
      "Work done by a gas": {
        name: "Volumenarbeit eines Gases",
        latex: tex`W = \int_{V_1}^{V_2} p\,\mathrm{d}V \qquad \text{bei konstantem } p: \; W = p\,\Delta V`,
        note: "Die Fläche unter der Zustandsänderung im p-V-Diagramm. Eine isochore Zustandsänderung verrichtet gar keine Arbeit.",
      },
      "Adiabatic process": {
        name: "Adiabatische Zustandsänderung",
        latex: tex`pV^{\gamma} = \text{konstant} \qquad \gamma = \frac{c_p}{c_v} \qquad c_p - c_v = R_\text{s}`,
        note: tex`Die Form $pV^{\gamma}$ gilt nur für eine reversible adiabatische Zustandsänderung eines idealen Gases. Es geht keine Wärme über die Systemgrenze, was in der Praxis heißt: Es geht schnell. Für Luft ist $\gamma = 1{,}40$.`,
      },
      "Thermal efficiency": {
        name: "Thermischer Wirkungsgrad",
        note: "Immer kleiner als eins, und die Abwärme muss irgendwo real hin.",
      },
      "Carnot efficiency": {
        name: "Carnot-Wirkungsgrad",
        note: "Nur in Kelvin. Das ist die Obergrenze, die keine Maschine zwischen diesen beiden Temperaturen schlägt — ein höherer Wirkungsgrad heißt also, dass irgendwo ein Fehler steckt.",
      },
      "Coefficient of performance": {
        name: "Leistungszahl",
        latex: tex`\text{COP}_\text{Kühlschrank} = \frac{Q_\text{C}}{W} \qquad \text{COP}_\text{Wärmepumpe} = \frac{Q_\text{H}}{W}`,
        note: "Regelmäßig größer als eins, und das bricht keinen Hauptsatz: Das Gerät schafft Wärme von A nach B, statt sie zu erzeugen.",
      },
      Conduction: {
        name: "Wärmeleitung",
        latex: tex`\dot Q = -\lambda\,A\,\frac{\mathrm{d}T}{\mathrm{d}x} \qquad \dot Q = \frac{\lambda\,A\,\Delta T}{d}`,
        symbols: tex`$\lambda$ Wärmeleitfähigkeit (W/(m·K)), $d$ Dicke`,
        note: "Das Minuszeichen sagt, dass die Wärme das Temperaturgefälle hinunterfließt. Die zweite Form ist der stationäre Fall durch eine ebene Wand.",
      },
      "Thermal resistance": {
        name: "Wärmewiderstand",
        latex: tex`R = \frac{d}{\lambda\,A} \qquad \dot Q = \frac{\Delta T}{\sum R}`,
        note: "Schichten einer Wand addieren sich wie Widerstände in Reihe, und das ist der einfachste Weg durch eine mehrschichtige Wand.",
      },
      Convection: {
        name: "Konvektion",
        latex: tex`\dot Q = \alpha\,A\left(T_\text{s} - T_\infty\right)`,
        symbols: tex`$\alpha$ Wärmeübergangskoeffizient (W/(m²·K)), $T_\text{s}$ Oberfläche, $T_\infty$ freie Strömung`,
        note: tex`$\alpha$ ist keine Stoffeigenschaft: Er hängt vom Fluid, von der Geometrie und davon ab, wie schnell das Fluid strömt.`,
      },
      Radiation: {
        name: "Wärmestrahlung",
        symbols: tex`$\varepsilon$ Emissionsgrad, zwischen $0$ und $1$; $\sigma = 5{,}670 \cdot 10^{-8}$ W/(m²·K⁴)`,
        note: "In Kelvin, in der vierten Potenz. Bei Raumtemperatur etwa so groß wie die freie Konvektion, im Ofen dominierend.",
      },
      "Steady-flow energy equation": {
        name: "Energiebilanz offener Systeme",
        symbols: tex`$h$ spezifische Enthalpie (J/kg)`,
        note: "Der erste Hauptsatz für etwas, das durch eine Turbine, eine Pumpe oder einen Wärmetauscher strömt. Die kinetischen und potentiellen Terme sind meist klein genug zum Weglassen — schreib aber hin, dass du sie weggelassen hast.",
      },
    },
  },
  circuits: {
    name: "Gleich- und Wechselstromkreise",
    description: "Ohmsches Gesetz und Kirchhoff, und dann, was sich ändert, sobald der Strom wechselt.",
    formulas: {
      "Ohm's law": {
        name: "Ohmsches Gesetz",
        latex: tex`U = R\,I`,
        symbols: tex`$U$ Spannung (V), $I$ Stromstärke (A), $R$ Widerstand (Ω). Englische Bücher schreiben $V = IR$.`,
        note: "Nur für einen ohmschen Leiter bei konstanter Temperatur. Eine Glühlampe und eine Diode halten sich nicht daran — genau deshalb sind ihre Kennlinien krumm und keine Geraden.",
      },
      "Resistors in series and parallel": {
        name: "Widerstände in Reihe und parallel",
        note: "Bei zwei parallelen ist es Produkt durch Summe. Der Gesamtwiderstand einer Parallelschaltung ist immer kleiner als der kleinste Einzelwiderstand — ein Check, der nichts kostet.",
      },
      "Kirchhoff's laws": {
        name: "Kirchhoffsche Gesetze",
        latex: tex`\sum I_\text{zu} = \sum I_\text{ab} \qquad \sum U = 0 \text{ in jeder Masche}`,
        note: "Am Knoten bleibt der Strom erhalten, in der geschlossenen Masche heben sich die Spannungen auf. Leg für jeden Strom eine Richtung fest, bleib dabei, und lass ein negatives Ergebnis heißen, dass es andersherum fließt.",
      },
      "Potential divider": {
        name: "Spannungsteiler",
        latex: tex`U_2 = U\,\frac{R_2}{R_1 + R_2}`,
        note: "Gilt nur, solange am Ausgang kaum etwas abgenommen wird. Ein Verbraucher parallel zu R₂ ändert das Ergebnis — darum taugt ein Spannungsteiler nicht als Netzteil.",
      },
      "Electrical power": {
        name: "Elektrische Leistung",
        latex: tex`P = U\,I = I^{2}R = \frac{U^{2}}{R}`,
        note: "Die mittlere Form ist die für die Verluste in einer Leitung, und sie wächst mit dem Quadrat des Stroms. Genau deshalb wird mit Hochspannung übertragen.",
      },
      Resistivity: {
        name: "Spezifischer Widerstand",
        symbols: tex`$\rho$ spezifischer Widerstand (Ω·m)`,
        note: "Dasselbe Symbol wie die Dichte, eine andere Größe. Auseinanderhalten musst du sie am Zusammenhang.",
      },
      Capacitance: {
        name: "Kapazität",
        latex: tex`C = \frac{Q}{U} \qquad E = \tfrac{1}{2}C\,U^{2}`,
        note: tex`Gespeicherte Ladung pro Volt. Die Energie ist $\tfrac{1}{2}QU$ und nicht $QU$, weil die Spannung beim Laden erst von null hochläuft.`,
      },
      "Capacitors in series and parallel": {
        name: "Kondensatoren in Reihe und parallel",
        note: "Genau andersherum als bei Widerständen. Die ersten Male sagst du es dir besser laut vor.",
      },
      "RC charging and discharging": {
        name: "Laden und Entladen eines Kondensators",
        latex: tex`U = U_0\left(1 - \mathrm{e}^{-t/RC}\right) \qquad U = U_0\,\mathrm{e}^{-t/RC} \qquad \tau = RC`,
        note: "In beide Richtungen dieselbe Zeitkonstante. Das ist die Sprungantwort erster Ordnung in elektrischer Verkleidung.",
      },
      Inductance: {
        name: "Induktivität",
        latex: tex`U_L = L\,\frac{\mathrm{d}I}{\mathrm{d}t} \qquad E = \tfrac{1}{2}L\,I^{2}`,
        symbols: tex`$U_L$ Spannung an der Spule, mit der du in der Schaltung rechnest`,
        note: tex`Das Minuszeichen, das du woanders siehst, gehört zur induzierten Spannung $U_\text{ind} = -L\,\mathrm{d}I/\mathrm{d}t$. Das ist die Lenzsche Regel: Die induzierte Spannung wirkt ihrer Ursache entgegen.`,
      },
      "RMS values": {
        name: "Effektivwerte",
        latex: tex`U_\text{eff} = \frac{\hat U}{\sqrt{2}} \qquad I_\text{eff} = \frac{\hat I}{\sqrt{2}}`,
        note: "Nur bei sinusförmigem Verlauf. Die 230 V im Netz sind der Effektivwert; der Scheitelwert liegt bei etwa 325 V, und den muss die Isolierung aushalten.",
      },
      Reactance: {
        name: "Blindwiderstand",
        note: "Eine Spule sperrt hohe Frequenzen, ein Kondensator niedrige. Beide speichern Energie, statt sie zu verheizen.",
      },
      Impedance: {
        name: "Impedanz (Scheinwiderstand)",
        note: "Das ohmsche Gesetz gilt weiter, nur mit der Impedanz statt dem Widerstand. Impedanzen schaltest du in Reihe und parallel genau wie Widerstände zusammen — als komplexe Zahlen, nicht als Beträge.",
      },
      "AC power and power factor": {
        name: "Wechselstromleistung und Leistungsfaktor",
        latex: tex`P = U_\text{eff}\,I_\text{eff}\cos\varphi \qquad S = U_\text{eff}\,I_\text{eff} \qquad Q = S\sin\varphi`,
        symbols: tex`$P$ Wirkleistung (W), $S$ Scheinleistung (VA), $Q$ Blindleistung (var), $\cos\varphi$ Leistungsfaktor`,
        note: "Nur die Wirkleistung macht etwas Nützliches. Ein schlechter Leistungsfaktor kostet trotzdem Strom in den Leitungen — darum zahlen Industriekunden dafür.",
      },
      "Series resonance": {
        name: "Reihenresonanz",
        note: tex`Bei $f_0$ heben sich die beiden Blindwiderstände auf, die Impedanz ist rein $R$, und der Strom wird maximal. Dieselbe Rechnung wie bei der mechanischen Resonanz auf der Karte zu den Differentialgleichungen.`,
      },
      "Thévenin equivalent": {
        name: "Ersatzspannungsquelle (Thévenin)",
        latex: tex`U_\text{Th} = U_\text{leer} \qquad R_\text{Th} = \frac{U_\text{leer}}{I_\text{kurz}}`,
        note: "Jedes Netzwerk aus Quellen und Widerständen ist, von zwei Klemmen aus gesehen, eine Quelle hinter einem Widerstand. Damit wird aus einer unübersichtlichen Schaltung etwas, worüber man nachdenken kann.",
      },
    },
  },
  constants: {
    name: "Konstanten und Stoffwerte",
    description:
      "Werte, die du zur Hand haben solltest, auf vier geltende Ziffern gerundet. Die Stoffwerte sind typische Werte für den Plausibilitätscheck, keine Auslegungsdaten: Eine echte Auslegung nimmt das Datenblatt.",
    formulas: {
      "Acceleration of free fall": {
        name: "Fallbeschleunigung",
        note: "Zwischen Äquator und Polen schwankt sie um etwa ein halbes Prozent, dieser eine Wert reicht also für alles, was du gestellt bekommst.",
      },
      "Molar gas constant": {
        name: "Universelle Gaskonstante",
        note: tex`Dieselbe Konstante wie die von Boltzmann, nur pro Mol statt pro Teilchen gezählt: $R = N_\text{A}\,k_\text{B}$.`,
      },
      "Air as an ideal gas": {
        name: "Luft als ideales Gas",
        note: "Für Druckluft, Lüftung und Motoraufgaben gut genug. Wasserdampf und Kältemittel sind alles andere als ideal und brauchen stattdessen Tabellen.",
      },
      "Avogadro constant": {
        name: "Avogadro-Konstante",
        note: "Die Teilchenzahl in einem Mol. Damit wird aus einer Masse, die du wiegen kannst, eine Anzahl Moleküle.",
      },
      "Boltzmann constant": {
        name: "Boltzmann-Konstante",
        note: tex`Die Brücke zwischen Temperatur und der Energie eines einzelnen Teilchens: Die mittlere Translationsenergie eines Teilchens ist $\tfrac{3}{2}k_\text{B}T$.`,
      },
      "Stefan-Boltzmann constant": {
        name: "Stefan-Boltzmann-Konstante",
        note: "Winzig, steht aber vor der vierten Potenz der Temperatur — die Strahlung geht deshalb über eine recht kurze Heizstrecke von vernachlässigbar auf dominierend.",
      },
      "Elementary charge": {
        name: "Elementarladung",
        note: "Die Ladung eines Protons, und die eines Elektrons mit Minus davor. Ein Elektronenvolt sind genau so viele Joule — daher kommt die Einheit.",
      },
      "Speed of light in vacuum": {
        name: "Lichtgeschwindigkeit im Vakuum",
        note: "Per Definition exakt, denn das Meter ist daraus definiert; hier wie alles auf dieser Karte gerundet. Ein Signal im Kabel schafft ungefähr zwei Drittel davon.",
      },
      "Standard atmosphere": {
        name: "Normdruck",
        note: "Auf Meereshöhe, und der Nullpunkt für den Überdruck: Der absolute Druck ist dieser Wert plus das, was das Manometer anzeigt.",
      },
      "Temperature conversion": {
        name: "Temperaturumrechnung",
        note: "Eine Temperaturdifferenz ist in Kelvin und in Grad Celsius dieselbe Zahl, eine Rechnung mit der Wärmekapazität braucht also keine Umrechnung. Eine absolute Temperatur schon.",
      },
      "Young's modulus, typical": {
        name: "Elastizitätsmodul, typische Werte",
        note: "Alle Baustähle sind ungefähr gleich steif. Was Legieren und Wärmebehandlung ändern, ist die Festigkeit, nicht E.",
      },
      "Density, typical": {
        name: "Dichte, typische Werte",
        note: "Wasser und Luft bei etwa 20 °C und Normdruck.",
      },
      "Water and air properties": {
        name: "Stoffwerte von Wasser und Luft",
        note: "Bei etwa 20 °C. Die Viskosität ändert sich stark mit der Temperatur, eine Reynolds-Zahl braucht also den Wert bei der richtigen.",
      },
    },
  },
};
