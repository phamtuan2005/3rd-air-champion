import type { SheetTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
const tex = String.raw;

export const MATHS_DE: SheetTranslation = {
  algebra: {
    name: "Algebra und Gleichungen",
    description: "Ausmultiplizieren, Faktorisieren, Potenzen, Logarithmen und quadratische Gleichungen.",
    formulas: {
      "Binomial expansions": { name: "Binomische Formeln" },
      "Difference of two squares": { name: "Dritte binomische Formel" },
      "Quadratic formula": {
        name: "Mitternachtsformel (abc-Formel)",
        note: tex`Für $x^2 + px + q = 0$ gilt die pq-Formel $x = -\frac{p}{2} \pm \sqrt{\left(\frac{p}{2}\right)^2 - q}$.`,
      },
      Discriminant: {
        name: "Diskriminante",
        note: tex`$\Delta > 0$: zwei reelle Lösungen. $\Delta = 0$: eine doppelte Lösung. $\Delta < 0$: keine reelle Lösung.`,
      },
      "Vieta's formulas": { name: "Satz von Vieta" },
      "Laws of powers": { name: "Potenzgesetze" },
      "Negative and fractional powers": { name: "Negative und gebrochene Exponenten" },
      "Laws of logarithms": { name: "Logarithmengesetze", note: tex`Für $\log_b(x + y)$ gibt es keine Regel.` },
      "Logarithm and power": { name: "Logarithmus als Umkehrung der Potenz" },
      "Change of base": { name: "Basiswechsel" },
    },
  },
  functions: {
    name: "Funktionen und Graphen",
    description: "Geraden, Parabeln, exponentielles Wachstum und exponentielle Abnahme.",
    formulas: {
      "Straight line": {
        name: "Geradengleichung",
        latex: tex`y = mx + b`,
        symbols: tex`$m$ Steigung, $b$ Schnittpunkt mit der $y$-Achse`,
      },
      "Gradient through two points": { name: "Steigung durch zwei Punkte" },
      "Line through a point": { name: "Punkt-Steigungs-Form" },
      "Perpendicular lines": { name: "Orthogonale Geraden", note: "Parallele Geraden haben die gleiche Steigung." },
      "Distance between two points": { name: "Abstand zweier Punkte" },
      "Parabola in vertex form": {
        name: "Scheitelpunktform",
        latex: tex`f(x) = a(x - d)^2 + e`,
        symbols: tex`Scheitelpunkt $S(d \mid e)$. Nach oben geöffnet für $a > 0$.`,
      },
      "Exponential growth and decay": {
        name: "Exponentielles Wachstum und exponentielle Abnahme",
        symbols: tex`$N_0$ Anfangswert bei $t = 0$, $k$ Wachstumskonstante (negativ bei Abnahme), $q = e^k$ Wachstumsfaktor pro Zeiteinheit`,
      },
      "Doubling time and half-life": { name: "Verdopplungszeit und Halbwertszeit" },
      Transformations: {
        name: "Verschieben und Strecken",
        note: tex`Streckung um $a$ in $y$-Richtung und um $\frac{1}{b}$ in $x$-Richtung, dann Verschiebung um $c$ nach rechts und um $d$ nach oben.`,
      },
    },
  },
  trigonometry: {
    name: "Trigonometrie",
    description: "Rechtwinklige und allgemeine Dreiecke, Bogenmaß und trigonometrische Zusammenhänge.",
    formulas: {
      "Right-angled triangle": {
        name: "Rechtwinkliges Dreieck",
        latex: tex`\sin\alpha = \frac{\text{Gegenkathete}}{\text{Hypotenuse}} \qquad \cos\alpha = \frac{\text{Ankathete}}{\text{Hypotenuse}} \qquad \tan\alpha = \frac{\text{Gegenkathete}}{\text{Ankathete}}`,
      },
      Pythagoras: { name: "Satz des Pythagoras", symbols: tex`$c$ ist die Hypotenuse` },
      "Pythagorean identity": { name: "Trigonometrischer Pythagoras" },
      "Sine rule": {
        name: "Sinussatz",
        note: "Sind zwei Seiten und ein nicht eingeschlossener Winkel gegeben, kann es zwei mögliche Dreiecke geben.",
      },
      "Cosine rule": { name: "Kosinussatz" },
      "Area of a triangle": { name: "Flächeninhalt eines Dreiecks" },
      Radians: { name: "Bogenmaß", note: "Ableiten und Integrieren trigonometrischer Funktionen funktioniert nur im Bogenmaß." },
      "Arc length and sector area": { name: "Bogenlänge und Kreisausschnitt", symbols: tex`$\theta$ im Bogenmaß` },
      "Compound angles": { name: "Additionstheoreme" },
      "Double angles": { name: "Doppelter Winkel" },
      "General sine function": {
        name: "Allgemeine Sinusfunktion",
        symbols: tex`Amplitude $|a|$, Periode $\frac{2\pi}{|b|}$, Verschiebung $c$ in $x$-Richtung, Mittellinie $y = d$`,
      },
    },
  },
  sequences: {
    name: "Folgen und Reihen",
    description: "Arithmetische und geometrische Folgen, Summen und der binomische Lehrsatz.",
    formulas: {
      "Arithmetic sequence": { name: "Arithmetische Folge", symbols: tex`$d$ konstante Differenz` },
      "Arithmetic series": { name: "Arithmetische Reihe" },
      "Geometric sequence": { name: "Geometrische Folge", symbols: tex`$r$ konstanter Quotient` },
      "Geometric series": { name: "Geometrische Reihe" },
      "Infinite geometric series": { name: "Unendliche geometrische Reihe", note: tex`Konvergiert nur für $|r| < 1$.` },
      "Sum of the first n integers": { name: "Summe der ersten n natürlichen Zahlen (Gauß)" },
      "Binomial coefficient": { name: "Binomialkoeffizient" },
      "Binomial theorem": { name: "Binomischer Lehrsatz" },
    },
  },
  differentiation: {
    name: "Differentialrechnung",
    description: "Ableitungen, Ableitungsregeln, Tangenten und Extrempunkte.",
    formulas: {
      "Definition of the derivative": { name: "Definition der Ableitung" },
      "Power rule": { name: "Potenzregel", note: tex`Gilt für jeden reellen Exponenten $n$, auch für negative und gebrochene.` },
      "Standard derivatives": { name: "Wichtige Ableitungen" },
      "Exponential with any base": { name: "Exponentialfunktion mit beliebiger Basis" },
      "Product rule": { name: "Produktregel" },
      "Quotient rule": { name: "Quotientenregel" },
      "Chain rule": { name: "Kettenregel" },
      "Tangent at x = a": { name: "Tangente an der Stelle x = a" },
      "Normal at x = a": {
        name: "Normale an der Stelle x = a",
        note: tex`Nur für $f'(a) \neq 0$. Ist die Tangente waagrecht, ist die Normale die senkrechte Gerade $x = a$.`,
      },
      "Turning points": {
        name: "Extrempunkte",
        latex: tex`f'(x_0) = 0 \qquad f''(x_0) > 0 \Rightarrow \text{Tiefpunkt} \qquad f''(x_0) < 0 \Rightarrow \text{Hochpunkt}`,
        note: tex`Ist $f''(x_0) = 0$, sagt dieser Test nichts: Prüf dann den Vorzeichenwechsel von $f'$.`,
      },
      "Point of inflection": {
        name: "Wendepunkt",
        latex: tex`f''(x_0) = 0 \ \text{und}\ f''\ \text{wechselt bei}\ x_0\ \text{das Vorzeichen}`,
        note: tex`$f''(x_0) = 0$ allein reicht nicht: $f(x) = x^4$ hat $f''(0) = 0$, aber keinen Wendepunkt.`,
      },
    },
  },
  integration: {
    name: "Integralrechnung",
    description: "Stammfunktionen, bestimmte Integrale, Flächen und Volumen.",
    formulas: {
      "Power rule": { name: "Potenzregel" },
      "Standard integrals": { name: "Wichtige Stammfunktionen" },
      "Trigonometric integrals": { name: "Stammfunktionen von Sinus und Kosinus" },
      "Fundamental theorem of calculus": {
        name: "Hauptsatz der Differential- und Integralrechnung",
        latex: tex`\int_a^b f(x)\,dx = F(b) - F(a) \qquad \text{mit } F' = f`,
      },
      "Linear substitution": { name: "Lineare Substitution", symbols: tex`$F$ eine Stammfunktion von $f$, $a \neq 0$` },
      "Integration by parts": { name: "Partielle Integration" },
      "Integration by substitution": {
        name: "Integration durch Substitution",
        latex: tex`\int f\big(g(x)\big)\,g'(x)\,dx = \int f(u)\,du \qquad \text{mit } u = g(x)`,
        note: "Bei bestimmten Integralen auch die Grenzen umrechnen.",
      },
      "Area between two curves": {
        name: "Fläche zwischen zwei Graphen",
        note: "Schneiden sich die Graphen im Intervall, das Integral an den Schnittstellen aufteilen.",
      },
      "Mean value of a function": { name: "Mittelwert einer Funktion" },
      "Volume of revolution about the x-axis": { name: "Rotationsvolumen um die x-Achse" },
    },
  },
  vectors: {
    name: "Vektoren und analytische Geometrie",
    description: "Rechnen mit Vektoren, Geraden und Ebenen im Raum, Winkel und Abstände.",
    formulas: {
      Magnitude: { name: "Betrag eines Vektors" },
      "Vector between two points": { name: "Verbindungsvektor" },
      Midpoint: { name: "Mittelpunkt einer Strecke" },
      "Scalar (dot) product": {
        name: "Skalarprodukt",
        note: tex`$\vec a \cdot \vec b = 0$ heißt: Die Vektoren sind orthogonal.`,
      },
      "Angle between vectors": { name: "Winkel zwischen zwei Vektoren" },
      "Vector (cross) product": {
        name: "Vektorprodukt (Kreuzprodukt)",
        note: tex`Steht senkrecht auf beiden Vektoren. Sein Betrag $|\vec a||\vec b|\sin\theta$ ist der Flächeninhalt des aufgespannten Parallelogramms.`,
      },
      "Equation of a line": { name: "Geradengleichung in Parameterform", symbols: tex`$\vec p$ Stützvektor, $\vec u$ Richtungsvektor` },
      "Plane in parametric form": { name: "Ebene in Parameterform" },
      "Plane in normal and coordinate form": {
        name: "Ebene in Normalen- und Koordinatenform",
        symbols: tex`$\vec n$ Normalenvektor, $d = \vec n \cdot \vec p$`,
      },
      "Distance from a point to a plane": {
        name: "Abstand eines Punktes von einer Ebene",
        symbols: tex`Punkt $Q(q_1 \mid q_2 \mid q_3)$, Ebene $n_1x_1 + n_2x_2 + n_3x_3 = d_0$`,
      },
      "Angle between a line and a plane": {
        name: "Winkel zwischen Gerade und Ebene",
        note: "Sinus, nicht Kosinus: Der Normalenvektor steht senkrecht auf der Ebene.",
      },
    },
  },
  probability: {
    name: "Wahrscheinlichkeit und Statistik",
    description: "Rechenregeln, Zufallsgrößen, Binomial- und Normalverteilung.",
    formulas: {
      "Addition rule": { name: "Additionssatz" },
      Complement: { name: "Gegenereignis" },
      "Conditional probability": { name: "Bedingte Wahrscheinlichkeit" },
      Independence: {
        name: "Stochastische Unabhängigkeit",
        note: "Unabhängig ist nicht dasselbe wie unvereinbar: Unvereinbare Ereignisse mit einer Wahrscheinlichkeit über null sind nie unabhängig.",
      },
      "Bayes' theorem": { name: "Satz von Bayes" },
      "Mean of data": { name: "Arithmetisches Mittel" },
      "Expected value": { name: "Erwartungswert" },
      "Variance and standard deviation": { name: "Varianz und Standardabweichung" },
      "Counting arrangements": {
        name: "Abzählen",
        latex: tex`n! \qquad \frac{n!}{(n-k)!} \ \text{mit Reihenfolge} \qquad \binom{n}{k} \ \text{ohne Reihenfolge}`,
        note: tex`Auswahl von $k$ aus $n$ ohne Zurücklegen.`,
      },
      "Binomial distribution": {
        name: "Binomialverteilung",
        symbols: tex`$n$ Versuche, $p$ Trefferwahrscheinlichkeit pro Versuch`,
        note: "Setzt eine feste Anzahl unabhängiger Versuche mit gleicher Trefferwahrscheinlichkeit voraus.",
      },
      "Binomial mean and variance": { name: "Erwartungswert und Varianz der Binomialverteilung" },
      "Standardising a normal variable": { name: "Standardisieren einer normalverteilten Zufallsgröße" },
      "Sigma rules for the normal distribution": { name: "Sigma-Regeln der Normalverteilung" },
    },
  },
};
