import type { PracticeTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
const tex = String.raw;

const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n\n");

// The German set, keyed by problem id. Numbers are written the German way by
// hand (decimal comma, centred dot) rather than run through germanNumbers(),
// which works on bare LaTeX and would also rewrite full stops in the sentences.
//
// Every value has to match the English, and practice.test.ts checks that the
// numbers in each answer agree: a translation that quietly changes a result
// would have a German student revising from a different answer.
//
// Where German schools write something else, the German version follows the
// school: y = mx + b for a straight line, and the vertex form a(x - d)^2 + e
// with the vertex written S(d | e). The formula sheet does the same.
export const MATHS_PRACTICE_DE: PracticeTranslation = {
  algebra: {
    "algebra-1": {
      problem: tex`Löse $x^2 - 7x + 12 = 0$.`,
      hint: "Zwei Zahlen ergeben multipliziert 12 und addiert −7. Beide sind negativ.",
      answer: tex`$x = 3$ oder $x = 4$`,
      solution: steps(
        tex`Such die Faktorzerlegung: $-3$ und $-4$ ergeben multipliziert $12$ und addiert $-7$.`,
        tex`Also $x^2 - 7x + 12 = (x - 3)(x - 4) = 0$.`,
        tex`Ein Produkt ist null, wenn einer der Faktoren null ist – also $x = 3$ oder $x = 4$.`,
        tex`Probe: $3^2 - 7\cdot 3 + 12 = 9 - 21 + 12 = 0$.`,
      ),
    },
    "algebra-2": {
      problem: tex`Vereinfache $\left(3a^2b^3\right)\cdot\left(4a^5b^{-1}\right)$.`,
      hint: "Zahlen mit Zahlen, dann die Exponenten jedes Buchstabens addieren.",
      answer: tex`$12a^7b^2$`,
      solution: steps(
        tex`Multipliziere die Zahlen: $3\cdot 4 = 12$.`,
        tex`Potenzen mit gleicher Basis werden addiert: $a^2\cdot a^5 = a^{2+5} = a^7$.`,
        tex`Genauso bei $b$, und der negative Exponent zählt ganz normal mit: $b^3\cdot b^{-1} = b^{3-1} = b^2$.`,
        tex`Zusammen: $12a^7b^2$.`,
      ),
    },
    "algebra-3": {
      problem: tex`Löse $\log_2 x + \log_2 (x - 2) = 3$.`,
      hint: "Fass die beiden Logarithmen zu einem zusammen und löse ihn dann auf. Check am Ende, ob beide Lösungen erlaubt sind.",
      answer: tex`$x = 4$`,
      solution: steps(
        tex`Eine Summe von Logarithmen ist der Logarithmus des Produkts: $\log_2\big(x(x - 2)\big) = 3$.`,
        tex`Logarithmus auflösen: $x(x - 2) = 2^3 = 8$.`,
        tex`Umstellen: $x^2 - 2x - 8 = 0$, das zerfällt in $(x - 4)(x + 2) = 0$.`,
        tex`Das gibt $x = 4$ oder $x = -2$. Aber $\log_2 x$ braucht $x > 0$, also fällt $x = -2$ raus.`,
        tex`Nur $x = 4$ passt. Probe: $\log_2 4 + \log_2 2 = 2 + 1 = 3$.`,
      ),
    },
    "algebra-4": {
      problem: tex`Für welche Werte von $k$ hat $x^2 + kx + 9 = 0$ genau eine reelle Lösung?`,
      hint: "Eine doppelte Lösung heißt: die Diskriminante ist null.",
      answer: tex`$k = 6$ oder $k = -6$`,
      solution: steps(
        tex`Hier ist $a = 1$, $b = k$ und $c = 9$, die Diskriminante also $\Delta = k^2 - 4\cdot 1\cdot 9 = k^2 - 36$.`,
        tex`Genau eine Lösung heißt $\Delta = 0$, also $k^2 = 36$.`,
        tex`Beide Lösungen zählen: $k = 6$ und $k = -6$.`,
        tex`Probe für $k = 6$: $x^2 + 6x + 9 = (x + 3)^2$, und das ist nur bei $x = -3$ null.`,
      ),
    },
    "algebra-5": {
      problem: tex`Die Gleichung $x^2 + bx + c = 0$ hat zwei reelle Lösungen $x_1$ und $x_2$ mit $x_1 + x_2 = 6$ und $x_1^2 + x_2^2 = 20$. Bestimme $b$ und $c$.`,
      hint: tex`Die Lösungen selbst sind nicht gegeben – und du brauchst sie auch nicht. Schreib $x_1^2 + x_2^2$ mit $(x_1 + x_2)^2$.`,
      answer: tex`$b = -6$ und $c = 8$`,
      solution: steps(
        tex`Satz von Vieta: bei $x^2 + bx + c$ ist die Summe der Lösungen $-b$ und ihr Produkt $c$.`,
        tex`Die Summe ist $6$, also $-b = 6$ und $b = -6$.`,
        tex`Quadrieren der Summe gibt $(x_1 + x_2)^2 = x_1^2 + 2x_1x_2 + x_2^2$, also $x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1x_2$.`,
        tex`Zahlen einsetzen: $20 = 6^2 - 2c = 36 - 2c$, also $2c = 16$ und $c = 8$.`,
        tex`Probe: $x^2 - 6x + 8 = 0$ hat die Lösungen $2$ und $4$. Ihre Summe ist $6$, und $2^2 + 4^2 = 20$.`,
      ),
    },
    "algebra-6": {
      problem: tex`Löse $3^{2x} - 4\cdot 3^{x} + 3 = 0$.`,
      hint: tex`$3^{2x}$ ist $\left(3^x\right)^2$. Gib $3^x$ einen eigenen Namen und schau, was für eine Gleichung übrig bleibt.`,
      answer: tex`$x = 0$ oder $x = 1$`,
      solution: steps(
        tex`Nach den Potenzgesetzen ist $3^{2x} = \left(3^x\right)^2$. Mit $u = 3^x$ steht da also $u^2 - 4u + 3 = 0$.`,
        tex`Das ist eine ganz normale quadratische Gleichung: $(u - 1)(u - 3) = 0$, also $u = 1$ oder $u = 3$.`,
        tex`Jetzt zurück: $3^x = 1$ gibt $x = 0$, weil alles hoch $0$ gleich $1$ ist.`,
        tex`Und $3^x = 3$ gibt $x = 1$.`,
        tex`Beide sind erlaubt, weil $u$ jedes Mal positiv war. Probe für $x = 1$: $3^2 - 4\cdot 3 + 3 = 9 - 12 + 3 = 0$.`,
      ),
    },
  },
  functions: {
    "functions-1": {
      problem: tex`Bestimme die Geradengleichung durch $A(1 \mid 2)$ und $B(5 \mid 14)$.`,
      hint: "Erst die Steigung, dann einen der Punkte in die Punkt-Steigungs-Form einsetzen.",
      answer: tex`$y = 3x - 1$`,
      solution: steps(
        tex`Steigung: $m = \dfrac{14 - 2}{5 - 1} = \dfrac{12}{4} = 3$.`,
        tex`Punkt-Steigungs-Form mit $A(1 \mid 2)$: $y - 2 = 3(x - 1)$.`,
        tex`Ausmultiplizieren: $y = 3x - 3 + 2 = 3x - 1$.`,
        tex`Probe mit $B$: $3\cdot 5 - 1 = 14$.`,
      ),
    },
    "functions-2": {
      problem: tex`Eine Parabel ist durch $f(x) = 2(x - 3)^2 - 8$ gegeben. Gib den Scheitelpunkt an und bestimme die Nullstellen.`,
      hint: "Sie steht schon in Scheitelpunktform, den Scheitel kannst du direkt ablesen. Für die Nullstellen setzt du f(x) = 0.",
      answer: tex`Scheitelpunkt $S(3 \mid -8)$; Nullstellen bei $x = 1$ und $x = 5$`,
      solution: steps(
        tex`In $f(x) = a(x - d)^2 + e$ ist der Scheitelpunkt $S(d \mid e)$, hier also $S(3 \mid -8)$.`,
        tex`Für die Nullstellen: $2(x - 3)^2 - 8 = 0$, also $(x - 3)^2 = 4$.`,
        tex`Wurzel ziehen, beide Vorzeichen: $x - 3 = 2$ oder $x - 3 = -2$.`,
        tex`Also $x = 5$ oder $x = 1$.`,
      ),
    },
    "functions-3": {
      problem: tex`Bestimme die Gerade durch $P(4 \mid 1)$, die orthogonal zu $y = -2x + 7$ ist.`,
      hint: "Bei orthogonalen Geraden ergibt das Produkt der Steigungen −1.",
      answer: tex`$y = \tfrac{1}{2}x - 1$`,
      solution: steps(
        tex`Die gegebene Gerade hat die Steigung $m_1 = -2$.`,
        tex`Orthogonal heißt $m_1m_2 = -1$, also $m_2 = \dfrac{-1}{-2} = \dfrac{1}{2}$.`,
        tex`Durch $P(4 \mid 1)$: $y - 1 = \tfrac{1}{2}(x - 4)$.`,
        tex`Ausmultiplizieren: $y = \tfrac{1}{2}x - 2 + 1 = \tfrac{1}{2}x - 1$.`,
      ),
    },
    "functions-4": {
      problem: tex`Eine radioaktive Probe zerfällt nach $N(t) = N_0e^{kt}$, mit $t$ in Stunden. Nach 12 Stunden sind noch 40 % übrig. Bestimme $k$ und die Halbwertszeit.`,
      hint: tex`„40 % sind übrig“ heißt $N(12) = 0{,}4\,N_0$. Das $N_0$ kürzt sich weg.`,
      answer: tex`$k = -0{,}0764$ pro Stunde, Halbwertszeit $= 9{,}08$ Stunden`,
      solution: steps(
        tex`Einsetzen, was du weißt: $N_0e^{12k} = 0{,}4\,N_0$, dann durch $N_0$ teilen: $e^{12k} = 0{,}4$.`,
        tex`Natürlichen Logarithmus nehmen: $12k = \ln 0{,}4 = -0{,}9163$.`,
        tex`Also $k = \dfrac{-0{,}9163}{12} = -0{,}0764$ pro Stunde. Negativ, wie es beim Zerfall sein muss.`,
        tex`Halbwertszeit: $T_{1/2} = \dfrac{\ln 2}{|k|}$, und mit dem ungerundeten $|k| = \dfrac{\ln 2{,}5}{12}$ ist das $T_{1/2} = \dfrac{12\ln 2}{\ln 2{,}5} = \dfrac{8{,}318}{0{,}9163} = 9{,}08$ Stunden.`,
        tex`Plausibel? In 12 Stunden vergeht etwas mehr als eine Halbwertszeit, und $0{,}4$ ist etwas weniger als die Hälfte.`,
      ),
    },
    "functions-5": {
      problem: tex`Eine Parabel geht durch $(0 \mid 5)$. Ihr Scheitelpunkt liegt auf der Geraden $y = x$ und hat die $x$-Koordinate $2$. Bestimme ihre Gleichung.`,
      hint: "Die beiden Angaben zum Scheitel liefern dir beide Koordinaten, noch bevor du den Punkt (0 | 5) anfasst.",
      answer: tex`$f(x) = \tfrac{3}{4}(x - 2)^2 + 2$`,
      solution: steps(
        tex`Der Scheitel hat $x = 2$ und liegt auf $y = x$, also ist seine $y$-Koordinate auch $2$: $S(2 \mid 2)$.`,
        tex`Scheitelpunktform: $f(x) = a(x - 2)^2 + 2$, mit $a$ noch unbekannt.`,
        tex`Die Parabel geht durch $(0 \mid 5)$, also $a(0 - 2)^2 + 2 = 5$, das heißt $4a = 3$.`,
        tex`Also $a = \tfrac{3}{4}$ und $f(x) = \tfrac{3}{4}(x - 2)^2 + 2$.`,
        tex`Probe: $f(0) = \tfrac{3}{4}\cdot 4 + 2 = 5$.`,
      ),
    },
    "functions-6": {
      problem: tex`Stadt $A$ hat $200$ Einwohner und wächst um 8 % pro Jahr: $A(t) = 200\cdot 1{,}08^{\,t}$. Stadt $B$ hat $500$ und schrumpft um 5 % pro Jahr: $B(t) = 500\cdot 0{,}95^{\,t}$. Nach wie vielen Jahren sind sie gleich groß?`,
      hint: "Gleichsetzen, dann beide Potenzen auf eine Seite bringen – mit den Potenzgesetzen wird aus zwei Basen eine.",
      answer: tex`Nach $7{,}14$ Jahren`,
      solution: steps(
        tex`Gleichsetzen: $200\cdot 1{,}08^{\,t} = 500\cdot 0{,}95^{\,t}$.`,
        tex`Durch $200$ und durch $0{,}95^{\,t}$ teilen: $\dfrac{1{,}08^{\,t}}{0{,}95^{\,t}} = 2{,}5$.`,
        tex`Ein Quotient gleicher Potenzen ist die Potenz des Quotienten: $\left(\dfrac{1{,}08}{0{,}95}\right)^{t} = 1{,}1368^{\,t} = 2{,}5$.`,
        tex`Logarithmieren: $t = \dfrac{\ln 2{,}5}{\ln 1{,}1368} = \dfrac{0{,}9163}{0{,}1283} = 7{,}14$ Jahre.`,
        tex`Probe: $A(7{,}14) = 346$ und $B(7{,}14) = 347$ – der Unterschied in der letzten Stelle kommt nur vom gerundeten $t$.`,
      ),
    },
  },
  trigonometry: {
    "trigonometry-1": {
      problem: tex`In einem rechtwinkligen Dreieck ist die Gegenkathete zum Winkel $\alpha$ $7$ cm lang, die Hypotenuse $12$ cm. Bestimme $\alpha$.`,
      hint: "Gegenkathete und Hypotenuse – das ist der Sinus.",
      answer: tex`$\alpha = 35{,}7^\circ$`,
      solution: steps(
        tex`Gegenkathete durch Hypotenuse ist der Sinus: $\sin\alpha = \dfrac{7}{12} = 0{,}5833$.`,
        tex`Mit dem Arkussinus auflösen: $\alpha = \sin^{-1}(0{,}5833)$.`,
        tex`Also $\alpha = 35{,}7^\circ$.`,
        tex`Plausibel? Die Gegenkathete ist etwas länger als die halbe Hypotenuse, und genau die Hälfte gäbe $30^\circ$ – etwas mehr als $30^\circ$ passt also.`,
      ),
    },
    "trigonometry-2": {
      problem: tex`Rechne $135^\circ$ ins Bogenmaß um und bestimme die Bogenlänge, die dieser Winkel aus einem Kreis mit Radius $6$ cm schneidet.`,
      hint: tex`$180^\circ$ sind $\pi$ im Bogenmaß. Die Formel für die Bogenlänge braucht den Winkel im Bogenmaß.`,
      answer: tex`$\tfrac{3\pi}{4}$, Bogenlänge $4{,}5\pi = 14{,}1$ cm`,
      solution: steps(
        tex`Bogenmaß: $135^\circ = 135\cdot\dfrac{\pi}{180} = \dfrac{3\pi}{4}$.`,
        tex`Bogenlänge: $s = r\theta = 6\cdot\dfrac{3\pi}{4} = \dfrac{18\pi}{4} = 4{,}5\pi$.`,
        tex`Als Zahl sind das $14{,}1$ cm.`,
        tex`Plausibel? Der ganze Umfang ist $2\pi\cdot 6 = 37{,}7$ cm, und $135^\circ$ sind $\tfrac{3}{8}$ einer Umdrehung: $37{,}7\cdot\tfrac{3}{8} = 14{,}1$.`,
      ),
    },
    "trigonometry-3": {
      problem: tex`In einem Dreieck sind $a = 7$ und $b = 9$, der eingeschlossene Winkel ist $C = 52^\circ$. Bestimme $c$.`,
      hint: "Zwei Seiten und der Winkel dazwischen: genau dafür ist der Kosinussatz da.",
      answer: tex`$c = 7{,}24$`,
      solution: steps(
        tex`Kosinussatz mit dem eingeschlossenen Winkel: $c^2 = a^2 + b^2 - 2ab\cos C$.`,
        tex`Zahlen einsetzen: $c^2 = 49 + 81 - 2\cdot 7\cdot 9\cos 52^\circ$.`,
        tex`$\cos 52^\circ = 0{,}6157$, also $c^2 = 130 - 126\cdot 0{,}6157 = 130 - 77{,}57 = 52{,}43$.`,
        tex`Also $c = \sqrt{52{,}43} = 7{,}24$.`,
        tex`Plausibel? Der Winkel ist kleiner als $90^\circ$, also muss $c$ kürzer sein als die $\sqrt{130} = 11{,}4$, die ein rechter Winkel ergäbe.`,
      ),
    },
    "trigonometry-4": {
      problem: tex`In einem Dreieck sind $a = 8$, $b = 11$ und $A = 40^\circ$. Bestimme alle möglichen Werte von $B$.`,
      hint: "Zwei Seiten und ein Winkel, der nicht dazwischen liegt. Lies die Anmerkung zum Sinussatz, bevor du denkst, du wärst fertig.",
      answer: tex`$B = 62{,}1^\circ$ oder $B = 117{,}9^\circ$`,
      solution: steps(
        tex`Sinussatz: $\dfrac{a}{\sin A} = \dfrac{b}{\sin B}$, also $\sin B = \dfrac{b\sin A}{a}$.`,
        tex`Zahlen einsetzen: $\sin B = \dfrac{11\cdot\sin 40^\circ}{8} = \dfrac{11\cdot 0{,}6428}{8} = 0{,}8838$.`,
        tex`Der Taschenrechner gibt $B = 62{,}1^\circ$. Aber $\sin(180^\circ - x) = \sin x$, also hat $B = 117{,}9^\circ$ denselben Sinus.`,
        tex`Prüf, ob beides ins Dreieck passt: $40^\circ + 62{,}1^\circ = 102{,}1^\circ$ und $40^\circ + 117{,}9^\circ = 157{,}9^\circ$ – beides bleibt unter $180^\circ$.`,
        tex`Es gibt also wirklich beide Dreiecke, und beide Antworten zählen.`,
      ),
    },
    "trigonometry-5": {
      problem: tex`Löse $2\sin^2 x + 3\cos x = 3$ für $0 \le x < 2\pi$.`,
      hint: tex`Eine Gleichung, zwei verschiedene Funktionen. Mit $\sin^2 x + \cos^2 x = 1$ machst du alles zu Kosinus.`,
      answer: tex`$x = 0$, $x = \tfrac{\pi}{3}$ oder $x = \tfrac{5\pi}{3}$`,
      solution: steps(
        tex`Ersetze $\sin^2 x$ durch $1 - \cos^2 x$: $2\left(1 - \cos^2 x\right) + 3\cos x = 3$.`,
        tex`Aufräumen: $2 - 2\cos^2 x + 3\cos x = 3$, also $2\cos^2 x - 3\cos x + 1 = 0$.`,
        tex`Das ist eine quadratische Gleichung in $\cos x$: $(2\cos x - 1)(\cos x - 1) = 0$.`,
        tex`Also $\cos x = \tfrac{1}{2}$ mit $x = \tfrac{\pi}{3}$ und $x = \tfrac{5\pi}{3}$, oder $\cos x = 1$ mit $x = 0$.`,
        tex`Alle drei liegen in $[0, 2\pi)$. Probe für $x = \tfrac{\pi}{3}$: $2\cdot\tfrac{3}{4} + 3\cdot\tfrac{1}{2} = 1{,}5 + 1{,}5 = 3$.`,
      ),
    },
    "trigonometry-6": {
      problem: tex`Eine Funktion $f(x) = a\sin\big(b(x - c)\big) + d$ hat bei $x = 2$ ein Maximum von $11$, und das nächste Minimum liegt bei $x = 8$ mit $-3$. Bestimme $a$, $b$, $c$ und $d$.`,
      hint: "Aus den beiden Werten bekommst du Amplitude und Mittellinie. Vom Maximum zum nächsten Minimum ist es eine halbe Periode.",
      answer: tex`$a = 7$, $b = \tfrac{\pi}{6}$, $c = -1$ und $d = 4$`,
      solution: steps(
        tex`Die Amplitude ist der halbe Abstand zwischen höchstem und tiefstem Wert: $a = \dfrac{11 - (-3)}{2} = 7$.`,
        tex`Die Mittellinie liegt genau dazwischen: $d = \dfrac{11 + (-3)}{2} = 4$.`,
        tex`Vom Maximum zum nächsten Minimum ist es eine halbe Periode, also $\tfrac{T}{2} = 8 - 2 = 6$ und $T = 12$.`,
        tex`Aus $T = \dfrac{2\pi}{b}$: $b = \dfrac{2\pi}{12} = \dfrac{\pi}{6}$.`,
        tex`Für ein Maximum muss der Sinus $1$ sein, also $b(x - c) = \tfrac{\pi}{2}$ bei $x = 2$: $\tfrac{\pi}{6}(2 - c) = \tfrac{\pi}{2}$, also $2 - c = 3$ und $c = -1$.`,
        tex`Probe bei $x = 8$: $\tfrac{\pi}{6}\cdot 9 = \tfrac{3\pi}{2}$, dort ist der Sinus $-1$, also $f(8) = -7 + 4 = -3$.`,
      ),
    },
  },
  sequences: {
    "sequences-1": {
      problem: tex`Eine arithmetische Folge startet bei $a_1 = 5$ und steigt in Schritten von $d = 3$. Bestimme $a_{20}$ und $S_{20}$.`,
      hint: "Vom 1. zum 20. Glied sind es 19 Schritte, nicht 20.",
      answer: tex`$a_{20} = 62$ und $S_{20} = 670$`,
      solution: steps(
        tex`Bildungsgesetz: $a_{20} = a_1 + (20 - 1)d = 5 + 19\cdot 3 = 5 + 57 = 62$.`,
        tex`Summenformel: $S_{20} = \dfrac{20}{2}\left(a_1 + a_{20}\right) = 10\cdot(5 + 62)$.`,
        tex`Also $S_{20} = 10\cdot 67 = 670$.`,
      ),
    },
    "sequences-2": {
      problem: tex`Eine geometrische Folge startet bei $a_1 = 3$ und verdoppelt sich jedes Mal. Bestimme $a_8$ und $S_8$.`,
      hint: "Verdoppeln heißt r = 2, und das 8. Glied wurde 7-mal verdoppelt.",
      answer: tex`$a_8 = 384$ und $S_8 = 765$`,
      solution: steps(
        tex`Bildungsgesetz: $a_8 = a_1r^{\,7} = 3\cdot 2^7 = 3\cdot 128 = 384$.`,
        tex`Summenformel: $S_8 = a_1\dfrac{1 - r^8}{1 - r} = 3\cdot\dfrac{1 - 256}{1 - 2}$.`,
        tex`Die beiden Minuszeichen heben sich auf: $S_8 = 3\cdot\dfrac{-255}{-1} = 3\cdot 255 = 765$.`,
      ),
    },
    "sequences-3": {
      problem: tex`Schreib die periodische Dezimalzahl $0{,}4444\ldots$ als Bruch – über die Summe einer unendlichen geometrischen Reihe.`,
      hint: "Zerleg sie: 0,4 + 0,04 + 0,004 + … Jeder Summand ist ein Zehntel des vorherigen.",
      answer: tex`$\dfrac{4}{9}$`,
      solution: steps(
        tex`Als Summe schreiben: $0{,}4 + 0{,}04 + 0{,}004 + \ldots$`,
        tex`Das ist geometrisch mit $a_1 = 0{,}4$ und $r = 0{,}1$.`,
        tex`Wegen $|r| < 1$ konvergiert sie: $S_\infty = \dfrac{a_1}{1 - r} = \dfrac{0{,}4}{0{,}9}$.`,
        tex`Mit 10 erweitern: $\dfrac{0{,}4}{0{,}9} = \dfrac{4}{9}$.`,
        tex`Probe durch Dividieren: $4 : 9 = 0{,}4444\ldots$`,
      ),
    },
    "sequences-4": {
      problem: tex`Eine arithmetische Folge hat $a_3 = 11$ und $a_7 = 27$. Bestimme $a_1$, $d$ und $S_{15}$.`,
      hint: "Vom 3. zum 7. Glied sind es vier Schritte mit d.",
      answer: tex`$a_1 = 3$, $d = 4$ und $S_{15} = 465$`,
      solution: steps(
        tex`Von $a_3$ bis $a_7$ sind es $7 - 3 = 4$ Schritte, und der Wert steigt um $27 - 11 = 16$.`,
        tex`Also $d = \dfrac{16}{4} = 4$.`,
        tex`Zwei Schritte von $a_3$ zurück: $a_1 = 11 - 2\cdot 4 = 3$.`,
        tex`Dann ist $a_{15} = 3 + 14\cdot 4 = 59$.`,
        tex`Summe: $S_{15} = \dfrac{15}{2}(3 + 59) = \dfrac{15}{2}\cdot 62 = 15\cdot 31 = 465$.`,
      ),
    },
    "sequences-5": {
      problem: tex`Bestimme den Koeffizienten von $x^5$ in der Entwicklung von $(2x - 3)^8$.`,
      hint: tex`Schreib den allgemeinen Summanden mit $\binom{8}{k}$ hin und überleg, welches $k$ auf $x^5$ führt. Die $2$ und das Minus nicht verlieren.`,
      answer: tex`$-48\,384$`,
      solution: steps(
        tex`Allgemeiner Summand: $\binom{8}{k}(2x)^{8-k}(-3)^k$.`,
        tex`Die Potenz von $x$ ist $8 - k$, für $x^5$ brauchst du also $k = 3$.`,
        tex`Dieser Summand ist $\binom{8}{3}(2x)^5(-3)^3$.`,
        tex`Die Teile ausrechnen: $\binom{8}{3} = 56$, $(2x)^5 = 32x^5$ und $(-3)^3 = -27$.`,
        tex`Multiplizieren: $56\cdot 32\cdot(-27) = -48\,384$, der Koeffizient ist also $-48\,384$.`,
        tex`Aufs Vorzeichen lohnt ein zweiter Blick: $k = 3$ ist ungerade, also ist $(-3)^k$ negativ.`,
      ),
    },
    "sequences-6": {
      problem: tex`Eine geometrische Reihe hat $a_1 = 6$ und die unendliche Summe $24$. Bestimme $r$ und dann das kleinste $n$ mit $S_n > 23{,}9$.`,
      hint: "Der erste Teil gibt dir r. Im zweiten steckt die Unbekannte oben im Exponenten – ein Fall für den Logarithmus.",
      answer: tex`$r = 0{,}75$ und $n = 20$`,
      solution: steps(
        tex`Unendliche Summe: $\dfrac{a_1}{1 - r} = 24$, also $\dfrac{6}{1 - r} = 24$ und $1 - r = 0{,}25$, das heißt $r = 0{,}75$.`,
        tex`Teilsumme: $S_n = 6\cdot\dfrac{1 - 0{,}75^n}{0{,}25} = 24\left(1 - 0{,}75^n\right)$.`,
        tex`Gefordert ist $24\left(1 - 0{,}75^n\right) > 23{,}9$, also $1 - 0{,}75^n > 0{,}99583$ und $0{,}75^n < 0{,}0041667$.`,
        tex`Logarithmieren. $\ln 0{,}75$ ist negativ, deshalb dreht sich das Ungleichheitszeichen um: $n > \dfrac{\ln 0{,}0041667}{\ln 0{,}75} = \dfrac{-5{,}4806}{-0{,}2877} = 19{,}05$.`,
        tex`$n$ ist eine ganze Zahl, also $n = 20$.`,
        tex`Probe: $0{,}75^{19} = 0{,}00423$, noch zu groß, und $0{,}75^{20} = 0{,}00317$, klein genug.`,
      ),
    },
  },
  differentiation: {
    "differentiation-1": {
      problem: tex`Leite $f(x) = 3x^4 - 5x + 2$ ab.`,
      hint: "Potenzregel auf jeden Summanden. Eine Konstante fällt weg.",
      answer: tex`$f'(x) = 12x^3 - 5$`,
      solution: steps(
        tex`Potenzregel Summand für Summand: $\dfrac{d}{dx}x^n = nx^{n-1}$.`,
        tex`$3x^4$ gibt $3\cdot 4x^3 = 12x^3$.`,
        tex`$-5x$ gibt $-5$, weil $x^1$ zu $1$ wird.`,
        tex`Die Konstante $2$ gibt $0$.`,
        tex`Also $f'(x) = 12x^3 - 5$.`,
      ),
    },
    "differentiation-2": {
      problem: tex`Bestimme die Tangente an $f(x) = x^2$ an der Stelle $x = 3$.`,
      hint: "Du brauchst zwei Zahlen: die Höhe der Kurve dort und ihre Steigung dort.",
      answer: tex`$y = 6x - 9$`,
      solution: steps(
        tex`Höhe: $f(3) = 3^2 = 9$.`,
        tex`Steigung: $f'(x) = 2x$, also $f'(3) = 6$.`,
        tex`Tangentenformel: $y = f(3) + f'(3)(x - 3) = 9 + 6(x - 3)$.`,
        tex`Ausmultiplizieren: $y = 6x - 18 + 9 = 6x - 9$.`,
      ),
    },
    "differentiation-3": {
      problem: tex`Leite $f(x) = x^2e^{3x}$ ab.`,
      hint: "Ein Produkt aus zwei Funktionen – und die zweite braucht für sich noch die Kettenregel.",
      answer: tex`$f'(x) = xe^{3x}(2 + 3x)$`,
      solution: steps(
        tex`Es ist ein Produkt, also $u = x^2$ und $v = e^{3x}$.`,
        tex`$u' = 2x$, und mit der Kettenregel $v' = 3e^{3x}$.`,
        tex`Produktregel: $f' = u'v + uv' = 2xe^{3x} + x^2\cdot 3e^{3x}$.`,
        tex`Den gemeinsamen Faktor $xe^{3x}$ ausklammern: $f'(x) = xe^{3x}(2 + 3x)$.`,
      ),
    },
    "differentiation-4": {
      problem: tex`Bestimme die Extrempunkte von $f(x) = x^3 - 6x^2 + 9x + 1$ und sag, welcher welcher ist.`,
      hint: "Erste Ableitung null setzen, dann sagt dir die zweite Ableitung die Form.",
      answer: tex`Hochpunkt $(1 \mid 5)$, Tiefpunkt $(3 \mid 1)$`,
      solution: steps(
        tex`Ableiten: $f'(x) = 3x^2 - 12x + 9 = 3\left(x^2 - 4x + 3\right) = 3(x - 1)(x - 3)$.`,
        tex`Null setzen: $x = 1$ oder $x = 3$.`,
        tex`Zweite Ableitung: $f''(x) = 6x - 12$.`,
        tex`$f''(1) = -6 < 0$, also ist $x = 1$ ein Hochpunkt; $f''(3) = 6 > 0$, also ist $x = 3$ ein Tiefpunkt.`,
        tex`Höhen: $f(1) = 1 - 6 + 9 + 1 = 5$ und $f(3) = 27 - 54 + 27 + 1 = 1$.`,
      ),
    },
    "differentiation-5": {
      problem: tex`Ein Rechteck hat seine Grundseite auf der $x$-Achse und seine beiden oberen Ecken auf der Kurve $y = 12 - x^2$. Bestimme den größtmöglichen Flächeninhalt.`,
      hint: "Nenn die obere rechte Ecke (x | y). Schreib die Fläche so hin, dass nur noch x drin vorkommt, bevor du ableitest.",
      answer: tex`$32$ Flächeneinheiten`,
      solution: steps(
        tex`Aus Symmetriegründen liegen die oberen Ecken bei $(-x \mid y)$ und $(x \mid y)$ mit $y = 12 - x^2$. Die Breite ist also $2x$, die Höhe $y$.`,
        tex`Fläche als Funktion von $x$ allein: $A(x) = 2x\left(12 - x^2\right) = 24x - 2x^3$.`,
        tex`Ableiten und null setzen: $A'(x) = 24 - 6x^2 = 0$, also $x^2 = 4$ und $x = 2$ (eine Breite ist nicht negativ).`,
        tex`Maximum bestätigen: $A''(x) = -12x$, und $A''(2) = -24 < 0$.`,
        tex`Fläche: $A(2) = 2\cdot 2\cdot(12 - 4) = 4\cdot 8 = 32$.`,
      ),
    },
    "differentiation-6": {
      problem: tex`Bestimme für $f(x) = \dfrac{\ln x}{x}$ mit $x > 0$ das Maximum und zeig, dass die Kurve bei $x = e^{3/2}$ einen Wendepunkt hat.`,
      hint: "Quotientenregel für die erste Ableitung. Für die zweite ist es einfacher, die erste als Produkt mit negativer Potenz zu schreiben.",
      answer: tex`Maximum bei $\left(e \mid \tfrac{1}{e}\right)$; $f''$ ist bei $x = e^{3/2}$ null und wechselt dort das Vorzeichen`,
      solution: steps(
        tex`Quotientenregel: $f'(x) = \dfrac{\tfrac{1}{x}\cdot x - \ln x\cdot 1}{x^2} = \dfrac{1 - \ln x}{x^2}$.`,
        tex`Ein Bruch ist null, wenn sein Zähler null ist: $1 - \ln x = 0$, also $\ln x = 1$ und $x = e$.`,
        tex`Höhe dort: $f(e) = \dfrac{\ln e}{e} = \dfrac{1}{e}$.`,
        tex`Für die zweite Ableitung schreib $f'(x) = (1 - \ln x)x^{-2}$ und nimm die Produktregel: $f''(x) = -\tfrac{1}{x}x^{-2} + (1 - \ln x)\left(-2x^{-3}\right)$.`,
        tex`Aufräumen: $f''(x) = \dfrac{-1 - 2(1 - \ln x)}{x^3} = \dfrac{2\ln x - 3}{x^3}$.`,
        tex`Bei $x = e$ ist das $\dfrac{2 - 3}{e^3} < 0$ – das bestätigt das Maximum.`,
        tex`$f''$ ist null, wenn $2\ln x = 3$, also bei $x = e^{3/2}$. Da $x^3 > 0$ ist, hängt das Vorzeichen von $f''$ nur an $2\ln x - 3$, und das wechselt dort von negativ zu positiv. Also ein Wendepunkt.`,
      ),
    },
  },
  integration: {
    "integration-1": {
      problem: tex`Bestimme $\displaystyle\int \left(4x^3 - 6x + 1\right)dx$.`,
      hint: "Potenzregel rückwärts: Exponenten um eins erhöhen, durch den neuen Exponenten teilen. Das + C nicht vergessen.",
      answer: tex`$x^4 - 3x^2 + x + C$`,
      solution: steps(
        tex`Summand für Summand mit $\displaystyle\int x^n dx = \dfrac{x^{n+1}}{n + 1}$.`,
        tex`$4x^3$ gibt $\dfrac{4x^4}{4} = x^4$.`,
        tex`$-6x$ gibt $-\dfrac{6x^2}{2} = -3x^2$, und $1$ gibt $x$.`,
        tex`Also $x^4 - 3x^2 + x + C$. Probe durch Ableiten: $4x^3 - 6x + 1$.`,
      ),
    },
    "integration-2": {
      problem: tex`Berechne $\displaystyle\int_1^3 2x\,dx$.`,
      hint: "Stammfunktion bilden, dann oberer Wert minus unterer Wert. Beim bestimmten Integral kein + C.",
      answer: tex`$8$`,
      solution: steps(
        tex`Eine Stammfunktion von $2x$ ist $x^2$.`,
        tex`Hauptsatz: $\displaystyle\int_1^3 2x\,dx = \left[x^2\right]_1^3 = 3^2 - 1^2$.`,
        tex`Also ist der Wert $9 - 1 = 8$.`,
      ),
    },
    "integration-3": {
      problem: tex`Berechne $\displaystyle\int_0^1 2x\left(x^2 + 1\right)^3 dx$ mit Substitution.`,
      hint: tex`Setz $u = x^2 + 1$ – dann ist $2x$ genau $\dfrac{du}{dx}$. Die Grenzen mitändern.`,
      answer: tex`$\dfrac{15}{4} = 3{,}75$`,
      solution: steps(
        tex`Substituiere $u = x^2 + 1$, dann ist $\dfrac{du}{dx} = 2x$ und $du = 2x\,dx$.`,
        tex`Grenzen mitändern: $x = 0$ gibt $u = 1$, und $x = 1$ gibt $u = 2$.`,
        tex`Das Integral wird zu $\displaystyle\int_1^2 u^3 du$.`,
        tex`Integrieren: $\left[\dfrac{u^4}{4}\right]_1^2 = \dfrac{16}{4} - \dfrac{1}{4} = \dfrac{15}{4}$.`,
        tex`Als Dezimalzahl $3{,}75$.`,
      ),
    },
    "integration-4": {
      problem: tex`Bestimme $\displaystyle\int x\cos x\,dx$.`,
      hint: "Partielle Integration. Nimm als u den Teil, der beim Ableiten einfacher wird.",
      answer: tex`$x\sin x + \cos x + C$`,
      solution: steps(
        tex`Partiell mit $u = x$ und $v' = \cos x$, also $u' = 1$ und $v = \sin x$.`,
        tex`$\displaystyle\int uv'dx = uv - \int u'v\,dx = x\sin x - \int \sin x\,dx$.`,
        tex`Und $\displaystyle\int\sin x\,dx = -\cos x$, die beiden Minuszeichen geben also $+\cos x$.`,
        tex`Ergebnis: $x\sin x + \cos x + C$.`,
        tex`Probe durch Ableiten: $\sin x + x\cos x - \sin x = x\cos x$.`,
      ),
    },
    "integration-5": {
      problem: tex`Bestimme die Fläche zwischen $y = x^2$ und $y = 2x + 3$.`,
      hint: "Die Grenzen sind nicht gegeben: Such erst die Schnittstellen und überleg, welche Kurve dazwischen oben liegt.",
      answer: tex`$\dfrac{32}{3}$ Flächeneinheiten`,
      solution: steps(
        tex`Schnittstellen: $x^2 = 2x + 3$, also $x^2 - 2x - 3 = 0$ und $(x - 3)(x + 1) = 0$, das gibt $x = -1$ und $x = 3$.`,
        tex`Dazwischen liegt die Gerade oben – teste $x = 0$: die Gerade gibt $3$, die Parabel $0$.`,
        tex`Die Fläche ist also $\displaystyle\int_{-1}^{3}\left(2x + 3 - x^2\right)dx$.`,
        tex`Stammfunktion: $x^2 + 3x - \dfrac{x^3}{3}$.`,
        tex`Bei $x = 3$: $9 + 9 - 9 = 9$. Bei $x = -1$: $1 - 3 + \tfrac{1}{3} = -\tfrac{5}{3}$.`,
        tex`Subtrahieren: $9 - \left(-\tfrac{5}{3}\right) = \dfrac{32}{3}$.`,
      ),
    },
    "integration-6": {
      problem: tex`Die Fläche unter $y = \sqrt{x}$ von $x = 0$ bis $x = 4$ rotiert um die $x$-Achse. Bestimme das Volumen des Körpers und den Mittelwert von $y$ auf diesem Intervall.`,
      hint: tex`Zwei verschiedene Formeln auf derselben Fläche. Beim Volumen macht das Quadrieren von $\sqrt{x}$ die Sache leicht, beim Mittelwert bleibt die Wurzel stehen.`,
      answer: tex`Volumen $8\pi$; Mittelwert $\dfrac{4}{3}$`,
      solution: steps(
        tex`Rotationsvolumen: $V = \pi\displaystyle\int_0^4 \left(\sqrt{x}\right)^2 dx = \pi\int_0^4 x\,dx$.`,
        tex`Integrieren: $\pi\left[\dfrac{x^2}{2}\right]_0^4 = \pi\cdot\dfrac{16}{2} = 8\pi$.`,
        tex`Mittelwert: $\bar f = \dfrac{1}{4 - 0}\displaystyle\int_0^4 x^{1/2}dx$.`,
        tex`Integrieren: $\displaystyle\int_0^4 x^{1/2}dx = \left[\dfrac{2}{3}x^{3/2}\right]_0^4 = \dfrac{2}{3}\cdot 8 = \dfrac{16}{3}$.`,
        tex`Also $\bar f = \dfrac{1}{4}\cdot\dfrac{16}{3} = \dfrac{4}{3}$.`,
        tex`Plausibel? $y$ läuft auf dem Intervall von $0$ bis $2$, und $\tfrac{4}{3}$ liegt dazwischen – über der Mitte, weil die Kurve am Anfang steil steigt.`,
      ),
    },
  },
  vectors: {
    "vectors-1": {
      problem: tex`Bestimme den Betrag von $\vec a = \begin{pmatrix} 2 \\ -1 \\ 2 \end{pmatrix}$.`,
      hint: "Jede Komponente quadrieren, addieren, Wurzel ziehen. Das Minus verschwindet beim Quadrieren.",
      answer: tex`$|\vec a| = 3$`,
      solution: steps(
        tex`Betrag: $|\vec a| = \sqrt{a_1^2 + a_2^2 + a_3^2}$.`,
        tex`Zahlen einsetzen: $\sqrt{2^2 + (-1)^2 + 2^2} = \sqrt{4 + 1 + 4}$.`,
        tex`Also $|\vec a| = \sqrt{9} = 3$.`,
      ),
    },
    "vectors-2": {
      problem: tex`Bestimme $\vec a\cdot\vec b$ für $\vec a = \begin{pmatrix} 1 \\ 2 \\ 3 \end{pmatrix}$ und $\vec b = \begin{pmatrix} 4 \\ -1 \\ 2 \end{pmatrix}$.`,
      hint: "Passende Komponenten multiplizieren und die drei Ergebnisse addieren. Raus kommt eine Zahl, kein Vektor.",
      answer: tex`$8$`,
      solution: steps(
        tex`Skalarprodukt: $\vec a\cdot\vec b = a_1b_1 + a_2b_2 + a_3b_3$.`,
        tex`Zahlen einsetzen: $1\cdot 4 + 2\cdot(-1) + 3\cdot 2 = 4 - 2 + 6$.`,
        tex`Also $\vec a\cdot\vec b = 8$.`,
      ),
    },
    "vectors-3": {
      problem: tex`Bestimme den Winkel zwischen $\vec a = \begin{pmatrix} 1 \\ 2 \\ 2 \end{pmatrix}$ und $\vec b = \begin{pmatrix} 3 \\ 0 \\ 4 \end{pmatrix}$.`,
      hint: "Skalarprodukt und beide Beträge, dann in die Kosinusformel.",
      answer: tex`$\theta = 42{,}8^\circ$`,
      solution: steps(
        tex`Skalarprodukt: $\vec a\cdot\vec b = 1\cdot 3 + 2\cdot 0 + 2\cdot 4 = 11$.`,
        tex`Beträge: $|\vec a| = \sqrt{1 + 4 + 4} = 3$ und $|\vec b| = \sqrt{9 + 0 + 16} = 5$.`,
        tex`Kosinusformel: $\cos\theta = \dfrac{11}{3\cdot 5} = \dfrac{11}{15} = 0{,}7333$.`,
        tex`Also $\theta = \cos^{-1}(0{,}7333) = 42{,}8^\circ$.`,
      ),
    },
    "vectors-4": {
      problem: tex`Stell die Geradengleichung durch $A(1 \mid 0 \mid 2)$ und $B(3 \mid 4 \mid -2)$ auf und prüfe, ob $C(5 \mid 8 \mid -6)$ auf ihr liegt.`,
      hint: "Der Richtungsvektor ist B − A. Für C bestimmst du λ aus der ersten Zeile und prüfst, ob es auch in den anderen passt.",
      answer: tex`$\vec x = \begin{pmatrix} 1 \\ 0 \\ 2 \end{pmatrix} + \lambda\begin{pmatrix} 2 \\ 4 \\ -4 \end{pmatrix}$; ja, $C$ liegt bei $\lambda = 2$ darauf`,
      solution: steps(
        tex`Richtungsvektor: $\overrightarrow{AB} = \vec b - \vec a = \begin{pmatrix} 3 - 1 \\ 4 - 0 \\ -2 - 2 \end{pmatrix} = \begin{pmatrix} 2 \\ 4 \\ -4 \end{pmatrix}$.`,
        tex`Gerade durch $A$: $\vec x = \begin{pmatrix} 1 \\ 0 \\ 2 \end{pmatrix} + \lambda\begin{pmatrix} 2 \\ 4 \\ -4 \end{pmatrix}$.`,
        tex`$C$ zeilenweise prüfen. Erste Zeile: $1 + 2\lambda = 5$, also $\lambda = 2$.`,
        tex`Zweite Zeile mit $\lambda = 2$: $0 + 4\cdot 2 = 8$ – passt.`,
        tex`Dritte Zeile: $2 - 4\cdot 2 = -6$ – passt auch. Dasselbe $\lambda$ funktioniert in allen drei Zeilen, also liegt $C$ auf der Geraden.`,
      ),
    },
    "vectors-5": {
      problem: tex`Die Punkte $A(1 \mid 0 \mid 0)$, $B(0 \mid 2 \mid 0)$ und $C(0 \mid 0 \mid 3)$ spannen eine Ebene auf. Bestimme ihre Koordinatenform und den Abstand des Ursprungs von ihr.`,
      hint: "Zwei Vektoren in der Ebene geben dir über das Kreuzprodukt einen Normalenvektor. Die Koordinatenform folgt dann aus dem Normalenvektor und einem Punkt.",
      answer: tex`$6x_1 + 3x_2 + 2x_3 = 6$, und der Abstand ist $\dfrac{6}{7}$`,
      solution: steps(
        tex`Zwei Vektoren in der Ebene: $\overrightarrow{AB} = \begin{pmatrix} -1 \\ 2 \\ 0 \end{pmatrix}$ und $\overrightarrow{AC} = \begin{pmatrix} -1 \\ 0 \\ 3 \end{pmatrix}$.`,
        tex`Kreuzprodukt für den Normalenvektor: $\vec n = \overrightarrow{AB}\times\overrightarrow{AC} = \begin{pmatrix} 2\cdot 3 - 0\cdot 0 \\ 0\cdot(-1) - (-1)\cdot 3 \\ (-1)\cdot 0 - 2\cdot(-1) \end{pmatrix} = \begin{pmatrix} 6 \\ 3 \\ 2 \end{pmatrix}$.`,
        tex`Die rechte Seite ist $d = \vec n\cdot\vec a = 6\cdot 1 + 3\cdot 0 + 2\cdot 0 = 6$, die Ebene also $6x_1 + 3x_2 + 2x_3 = 6$.`,
        tex`Probe mit $C(0 \mid 0 \mid 3)$: $2\cdot 3 = 6$ – passt.`,
        tex`Abstand des Ursprungs: $|\vec n| = \sqrt{36 + 9 + 4} = \sqrt{49} = 7$, der Abstand ist also $\dfrac{|0 + 0 + 0 - 6|}{7} = \dfrac{6}{7}$.`,
      ),
    },
    "vectors-6": {
      problem: tex`Bestimme den Winkel zwischen der Geraden $\vec x = \begin{pmatrix} 1 \\ 1 \\ 1 \end{pmatrix} + \lambda\begin{pmatrix} 2 \\ -1 \\ 2 \end{pmatrix}$ und der Ebene $x_1 + 2x_2 + 2x_3 = 5$.`,
      hint: "Die Formel nimmt den Normalenvektor der Ebene, nicht die Ebene selbst – deshalb steht da ein Sinus und kein Kosinus.",
      answer: tex`$\varphi = 26{,}4^\circ$`,
      solution: steps(
        tex`Richtungsvektor der Geraden: $\vec u = \begin{pmatrix} 2 \\ -1 \\ 2 \end{pmatrix}$. Normalenvektor der Ebene: $\vec n = \begin{pmatrix} 1 \\ 2 \\ 2 \end{pmatrix}$.`,
        tex`Skalarprodukt: $\vec u\cdot\vec n = 2 - 2 + 4 = 4$.`,
        tex`Beträge: $|\vec u| = \sqrt{4 + 1 + 4} = 3$ und $|\vec n| = \sqrt{1 + 4 + 4} = 3$.`,
        tex`Der Winkel zur Ebene läuft über den Sinus: $\sin\varphi = \dfrac{|\vec u\cdot\vec n|}{|\vec u||\vec n|} = \dfrac{4}{9} = 0{,}4444$.`,
        tex`Also $\varphi = \sin^{-1}(0{,}4444) = 26{,}4^\circ$.`,
        tex`Mit dem Kosinus wären hier $63{,}6^\circ$ rausgekommen – der Winkel zum Normalenvektor, und genau das ist der übliche Fehler.`,
      ),
    },
  },
  probability: {
    "probability-1": {
      problem: tex`In einem Beutel sind 4 rote und 6 blaue Kugeln. Bestimme die Wahrscheinlichkeit, dass eine gezogene Kugel rot ist, und dass zwei ohne Zurücklegen gezogene beide rot sind.`,
      hint: "Beim zweiten Zug sind sowohl die roten als auch die gesamten Kugeln um eins weniger geworden.",
      answer: tex`$P(\text{rot}) = 0{,}4$ und $P(\text{beide rot}) = \dfrac{2}{15} = 0{,}133$`,
      solution: steps(
        tex`Ein Zug: $P(\text{rot}) = \dfrac{4}{10} = 0{,}4$.`,
        tex`Bei zweien ist die erste mit Wahrscheinlichkeit $\dfrac{4}{10}$ rot.`,
        tex`Ohne Zurücklegen sind dann nur noch 3 rote von 9 Kugeln übrig, die zweite ist also mit $\dfrac{3}{9}$ rot.`,
        tex`Multiplizieren: $\dfrac{4}{10}\cdot\dfrac{3}{9} = \dfrac{12}{90} = \dfrac{2}{15} = 0{,}133$.`,
      ),
    },
    "probability-2": {
      problem: tex`$X$ ist binomialverteilt mit $n = 10$ und $p = 0{,}3$. Bestimme $P(X = 3)$.`,
      hint: "Direkt in die Formel der Binomialverteilung. Die Exponenten müssen zusammen 10 ergeben.",
      answer: tex`$P(X = 3) = 0{,}267$`,
      solution: steps(
        tex`Formel: $P(X = k) = \binom{n}{k}p^k(1 - p)^{n-k}$.`,
        tex`Mit $n = 10$, $k = 3$ und $p = 0{,}3$: $P(X = 3) = \binom{10}{3}(0{,}3)^3(0{,}7)^7$.`,
        tex`Die Teile ausrechnen: $\binom{10}{3} = 120$, $(0{,}3)^3 = 0{,}027$ und $(0{,}7)^7 = 0{,}08235$.`,
        tex`Multiplizieren: $120\cdot 0{,}027\cdot 0{,}08235 = 0{,}267$.`,
      ),
    },
    "probability-3": {
      problem: tex`2 % der Menschen haben eine bestimmte Krankheit. Ein Test erkennt sie bei 95 % der Erkrankten, schlägt aber auch bei 4 % der Gesunden an. Jemand wird positiv getestet. Wie wahrscheinlich ist es, dass die Person die Krankheit hat?`,
      hint: "Rechne erst aus, wie wahrscheinlich ein positiver Test überhaupt ist – richtig positive und falsch positive zusammen –, und dann mit Bayes weiter.",
      answer: tex`$0{,}326$, also rund 33 %`,
      solution: steps(
        tex`Schreib $A$ für „krank“ und $B$ für „Test positiv“. Gegeben sind $P(A) = 0{,}02$, $P(B\mid A) = 0{,}95$ und $P(B\mid\bar A) = 0{,}04$.`,
        tex`Ein positiver Test entsteht auf zwei Wegen: $P(B) = 0{,}02\cdot 0{,}95 + 0{,}98\cdot 0{,}04$.`,
        tex`Also $P(B) = 0{,}019 + 0{,}0392 = 0{,}0582$.`,
        tex`Satz von Bayes: $P(A\mid B) = \dfrac{P(B\mid A)P(A)}{P(B)} = \dfrac{0{,}019}{0{,}0582} = 0{,}326$.`,
        tex`Überraschend, aber richtig: die Krankheit ist selten, deshalb kommen die 4 % falsch Positiven aus einer viel größeren Gruppe und sind in der Überzahl.`,
      ),
    },
    "probability-4": {
      problem: tex`Eine Zufallsgröße $X$ nimmt den Wert $0$ mit Wahrscheinlichkeit $0{,}2$ an, $1$ mit $0{,}5$ und $2$ mit $0{,}3$. Bestimme $E(X)$, $\operatorname{Var}(X)$ und $\sigma$.`,
      hint: tex`Für die Varianz ist $E\left(X^2\right) - \mu^2$ weniger Arbeit als die Variante mit den quadrierten Abweichungen.`,
      answer: tex`$E(X) = 1{,}1$, $\operatorname{Var}(X) = 0{,}49$, $\sigma = 0{,}7$`,
      solution: steps(
        tex`Erwartungswert: $E(X) = 0\cdot 0{,}2 + 1\cdot 0{,}5 + 2\cdot 0{,}3 = 0 + 0{,}5 + 0{,}6 = 1{,}1$.`,
        tex`Jetzt der Mittelwert der Quadrate: $E\left(X^2\right) = 0\cdot 0{,}2 + 1\cdot 0{,}5 + 4\cdot 0{,}3 = 1{,}7$.`,
        tex`Varianz: $\operatorname{Var}(X) = E\left(X^2\right) - \mu^2 = 1{,}7 - 1{,}1^2 = 1{,}7 - 1{,}21 = 0{,}49$.`,
        tex`Standardabweichung: $\sigma = \sqrt{0{,}49} = 0{,}7$.`,
      ),
    },
    "probability-5": {
      problem: tex`Eine Maschine produziert 5 % Ausschuss. Bestimme die Wahrscheinlichkeit, dass in einer Kiste mit 40 Teilen mindestens eines defekt ist, und dann die kleinste Kistengröße $n$, bei der diese Wahrscheinlichkeit über $0{,}9$ liegt.`,
      hint: "„Mindestens eines“ rechnest du viel leichter über 1 minus die Wahrscheinlichkeit für keines aus. Im zweiten Teil steht n oben im Exponenten.",
      answer: tex`$P = 0{,}871$ bei 40, und $n = 45$`,
      solution: steps(
        tex`„Mindestens eines“ ist das Gegenereignis zu „keines“: $P(X \ge 1) = 1 - P(X = 0)$.`,
        tex`Für $n = 40$: $P(X = 0) = \binom{40}{0}(0{,}05)^0(0{,}95)^{40} = 0{,}95^{40} = 0{,}1285$.`,
        tex`Also $P(X \ge 1) = 1 - 0{,}1285 = 0{,}871$.`,
        tex`Zum zweiten Teil: $1 - 0{,}95^n > 0{,}9$, also $0{,}95^n < 0{,}1$.`,
        tex`Logarithmieren; $\ln 0{,}95$ ist negativ, deshalb dreht sich das Ungleichheitszeichen um: $n > \dfrac{\ln 0{,}1}{\ln 0{,}95} = \dfrac{-2{,}3026}{-0{,}0513} = 44{,}89$.`,
        tex`Also $n = 45$. Probe: $0{,}95^{44} = 0{,}1047$, knapp zu groß, und $0{,}95^{45} = 0{,}0994$, knapp klein genug.`,
      ),
    },
    "probability-6": {
      problem: tex`Eine faire Münze wird $400$-mal geworfen. Bestimme Erwartungswert und Standardabweichung der Anzahl Kopf, gib den Bereich an, in dem rund 95,4 % der Ergebnisse liegen, und sag, ob $235$ Kopf überraschend wäre.`,
      hint: "Erst Erwartungswert und Varianz der Binomialverteilung. Dann die Sigma-Regeln, die hier gelten, weil 400 Würfe die Verteilung fast normal machen.",
      answer: tex`$\mu = 200$, $\sigma = 10$; rund 95,4 % liegen zwischen $180$ und $220$; $235$ ist $3{,}5\sigma$ entfernt, also ja, sehr überraschend`,
      solution: steps(
        tex`Binomialverteilt mit $n = 400$ und $p = 0{,}5$: $\mu = np = 400\cdot 0{,}5 = 200$.`,
        tex`Varianz: $\sigma^2 = np(1 - p) = 400\cdot 0{,}5\cdot 0{,}5 = 100$, also $\sigma = 10$.`,
        tex`Nach den Sigma-Regeln liegen rund 95,4 % der Ergebnisse innerhalb von $2\sigma$ um den Erwartungswert: von $200 - 20 = 180$ bis $200 + 20 = 220$.`,
        tex`$235$ standardisieren: $Z = \dfrac{235 - 200}{10} = 3{,}5$.`,
        tex`Das liegt jenseits von $3\sigma$, und rund 99,7 % aller Ergebnisse liegen innerhalb von $3\sigma$. Weniger als $0{,}3\ \%$ fallen raus, und davon nur die Hälfte nach oben.`,
        tex`$235$-mal Kopf wäre bei einer fairen Münze also eine echte Überraschung.`,
      ),
    },
  },
};
