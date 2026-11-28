import type { PracticeTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
const tex = String.raw;
const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n\n");

// The German physics set, keyed by problem id. Numbers are written the German
// way by hand, and every answer has to give the same values as the English —
// practice.test.ts compares them.
//
// Symbols follow the German formula sheet, which follows German schools: U for
// voltage, D for the spring constant, v₀ for the starting speed, F_G for weight,
// R_i for internal resistance, g and b for object and image distance, W_A for
// the work function, U_G for the stopping voltage. Symbols stay out of the
// answers where they would add digits (v₀, U₀) the English answer does not have.
export const PHYSICS_PRACTICE_DE: PracticeTranslation = {
  kinematics: {
    "kinematics-1": {
      problem: tex`Ein Auto beschleunigt gleichmäßig in $8$ s von $5$ m/s auf $25$ m/s. Bestimme seine Beschleunigung und die Strecke, die es dabei zurücklegt.`,
      hint: "Beschleunigung ist Geschwindigkeitsänderung durch Zeit. Für die Strecke reicht der Mittelwert der beiden Geschwindigkeiten mal die Zeit.",
      answer: tex`$a = 2{,}5$ m/s², Strecke $= 120$ m`,
      solution: steps(
        tex`Beschleunigung: $a = \dfrac{\Delta v}{\Delta t} = \dfrac{25 - 5}{8} = 2{,}5$ m/s².`,
        tex`Strecke bei konstanter Beschleunigung: $s = \tfrac{1}{2}(v_0 + v)\,t = \tfrac{1}{2}(5 + 25)\cdot 8$.`,
        tex`Also $s = 15\cdot 8 = 120$ m.`,
      ),
    },
    "kinematics-2": {
      problem: tex`Ein Stein fällt aus der Ruhe von einer $45$ m hohen Klippe. Wie lange braucht er bis unten? Luftwiderstand vernachlässigen, $g = 9{,}81$ m/s².`,
      hint: "Aus der Ruhe heißt v₀ = 0 – damit fällt ein Term im Weg-Zeit-Gesetz weg.",
      answer: tex`$t = 3{,}03$ s`,
      solution: steps(
        tex`Mit $v_0 = 0$: $s = \tfrac{1}{2}gt^2$.`,
        tex`Umstellen: $t = \sqrt{\dfrac{2s}{g}} = \sqrt{\dfrac{2\cdot 45}{9{,}81}} = \sqrt{9{,}174}$.`,
        tex`Also $t = 3{,}03$ s.`,
      ),
    },
    "kinematics-3": {
      problem: tex`Ein Ball wird mit $15$ m/s senkrecht nach oben geworfen. Wie hoch steigt er, und nach welcher Zeit landet er wieder in der Hand? $g = 9{,}81$ m/s².`,
      hint: "Ganz oben ist die Geschwindigkeit für einen Moment null. Hoch und runter dauern gleich lang.",
      answer: tex`Höhe $11{,}5$ m, zurück nach $3{,}06$ s`,
      solution: steps(
        tex`Nach oben positiv, also $a = -9{,}81$ m/s². Ganz oben ist $v = 0$.`,
        tex`Höhe aus $v^2 = v_0^2 + 2as$: $0 = 15^2 - 2\cdot 9{,}81\cdot s$, also $s = \dfrac{225}{19{,}62} = 11{,}5$ m.`,
        tex`Zeit bis oben aus $v = v_0 + at$: $0 = 15 - 9{,}81\,t$, also $t = 1{,}53$ s.`,
        tex`Runter dauert genauso lang wie hoch, also ist er nach $2\cdot 1{,}53 = 3{,}06$ s zurück.`,
      ),
    },
    "kinematics-4": {
      problem: tex`Ein Auto fährt mit $30$ m/s, bremst und steht nach $60$ m. Bestimme die Bremsverzögerung und die Bremszeit.`,
      hint: "Anfangs- und Endgeschwindigkeit und Strecke kennst du, die Zeit nicht – nimm die Gleichung ohne t.",
      answer: tex`Verzögerung $7{,}5$ m/s², Bremszeit $4$ s`,
      solution: steps(
        tex`Aus $v^2 = v_0^2 + 2as$ mit $v = 0$: $0 = 30^2 + 2\cdot a\cdot 60$.`,
        tex`Also $a = -\dfrac{900}{120} = -7{,}5$ m/s². Das Minus heißt: es wird langsamer, also eine Verzögerung von $7{,}5$ m/s².`,
        tex`Zeit aus $v = v_0 + at$: $0 = 30 - 7{,}5\,t$, also $t = 4$ s.`,
        tex`Probe mit der Durchschnittsgeschwindigkeit: $\tfrac{1}{2}(30 + 0)\cdot 4 = 60$ m.`,
      ),
    },
    "kinematics-5": {
      problem: tex`Ein Ball wird mit $12$ m/s waagerecht von einer $20$ m hohen Klippe geworfen. Wie weit vom Fuß der Klippe landet er, und wie schnell und unter welchem Winkel zur Waagerechten trifft er auf? $g = 9{,}81$ m/s².`,
      hint: "Rechne die waagerechte und die senkrechte Bewegung getrennt – nur die Zeit verbindet sie. Senkrecht startet er bei null.",
      answer: tex`Landet $24{,}2$ m weit, mit $23{,}2$ m/s, $58{,}8^\circ$ unter der Waagerechten`,
      solution: steps(
        tex`Senkrecht startet er mit $0$ m/s, die Fallzeit kommt also aus $20 = \tfrac{1}{2}\cdot 9{,}81\,t^2$: $t = \sqrt{\dfrac{40}{9{,}81}} = 2{,}019$ s.`,
        tex`Waagerecht wird er nicht schneller: $x = 12\cdot 2{,}019 = 24{,}2$ m.`,
        tex`Senkrechte Geschwindigkeit beim Aufprall: $v_y = gt = 9{,}81\cdot 2{,}019 = 19{,}81$ m/s. Waagerecht sind es weiter $12$ m/s.`,
        tex`Geschwindigkeit: $v = \sqrt{12^2 + 19{,}81^2} = \sqrt{536{,}4} = 23{,}2$ m/s.`,
        tex`Winkel: $\tan\theta = \dfrac{19{,}81}{12} = 1{,}651$, also $\theta = 58{,}8^\circ$ unter der Waagerechten.`,
        tex`Probe mit Energie: $v^2 = 12^2 + 2\cdot 9{,}81\cdot 20 = 536{,}4$ – dasselbe.`,
      ),
    },
    "kinematics-6": {
      problem: tex`Auto $A$ fährt mit konstant $20$ m/s an einer Laterne vorbei. Genau in dem Moment fährt Auto $B$ an derselben Laterne aus dem Stand los, mit $2{,}5$ m/s². Wann und wie weit von der Laterne holt $B$ das Auto $A$ ein, und wie schnell ist $B$ dann?`,
      hint: "Schreib für jedes Auto die Entfernung von der Laterne als Funktion der Zeit. Einholen heißt: beide Entfernungen sind gleich.",
      answer: tex`Nach $16$ s, $320$ m von der Laterne, $B$ fährt dann $40$ m/s`,
      solution: steps(
        tex`Auto $A$ mit konstanter Geschwindigkeit: $s_A = 20\,t$.`,
        tex`Auto $B$ aus dem Stand: $s_B = \tfrac{1}{2}\cdot 2{,}5\,t^2 = 1{,}25\,t^2$.`,
        tex`Gleichsetzen: $20\,t = 1{,}25\,t^2$, also $t(1{,}25\,t - 20) = 0$. $t = 0$ ist der Start, die andere Lösung ist $t = 16$ s.`,
        tex`Strecke: $s = 20\cdot 16 = 320$ m.`,
        tex`Geschwindigkeit von $B$: $v = at = 2{,}5\cdot 16 = 40$ m/s – genau doppelt so schnell wie $A$, weil die Durchschnittsgeschwindigkeit von $B$ auf der Strecke gleich den $20$ m/s von $A$ sein muss.`,
      ),
    },
  },
  forces: {
    "forces-1": {
      problem: tex`Ein Auto mit $1200$ kg beschleunigt mit $1{,}5$ m/s². Wie groß ist die resultierende Kraft, und wie groß ist seine Gewichtskraft? $g = 9{,}81$ N/kg.`,
      hint: "Zwei verschiedene Formeln, in beiden steckt die Masse.",
      answer: tex`Resultierende Kraft $1800$ N, Gewichtskraft $11\,772$ N`,
      solution: steps(
        tex`Grundgleichung der Mechanik: $F = ma = 1200\cdot 1{,}5 = 1800$ N.`,
        tex`Gewichtskraft: $F_\text{G} = mg = 1200\cdot 9{,}81 = 11\,772$ N.`,
      ),
    },
    "forces-2": {
      problem: tex`Eine Kraft von $6$ N dehnt eine Feder um $4$ cm. Bestimme die Federkonstante.`,
      hint: "Hookesches Gesetz – aber die Dehnung muss in Metern rein.",
      answer: tex`$150$ N/m`,
      solution: steps(
        tex`Umrechnen: $4$ cm $= 0{,}04$ m.`,
        tex`Hookesches Gesetz $F = D\,s$ umgestellt: $D = \dfrac{F}{s} = \dfrac{6}{0{,}04} = 150$ N/m.`,
      ),
    },
    "forces-3": {
      problem: tex`Eine $20$ kg schwere Kiste wird mit einer waagerechten Kraft von $80$ N über den Boden gezogen. Die Reibungszahl ist $0{,}30$. Bestimme ihre Beschleunigung. $g = 9{,}81$ N/kg.`,
      hint: "Die Kiste rutscht, also wirkt die volle Reibungskraft. Beschleunigt wird sie von dem, was vom Zug übrig bleibt.",
      answer: tex`$a = 1{,}06$ m/s²`,
      solution: steps(
        tex`Auf ebenem Boden ist die Normalkraft gleich der Gewichtskraft: $F_\text{N} = 20\cdot 9{,}81 = 196{,}2$ N.`,
        tex`Gleitreibung: $F_\text{R} = \mu F_\text{N} = 0{,}30\cdot 196{,}2 = 58{,}86$ N.`,
        tex`Resultierende Kraft: $80 - 58{,}86 = 21{,}14$ N.`,
        tex`Beschleunigung: $a = \dfrac{21{,}14}{20} = 1{,}06$ m/s².`,
      ),
    },
    "forces-4": {
      problem: tex`Ein $1500$ kg schweres Auto fährt mit $12$ m/s auf ein stehendes $1000$ kg schweres Auto auf, und beide rutschen verhakt zusammen weiter. Bestimme ihre gemeinsame Geschwindigkeit und die kinetische Energie, die beim Aufprall verloren geht.`,
      hint: "Der Impuls bleibt bei jedem Stoß erhalten. Die kinetische Energie nicht, wenn die beiden aneinander hängen bleiben.",
      answer: tex`$7{,}2$ m/s, und $43\,200$ J kinetische Energie gehen verloren`,
      solution: steps(
        tex`Impuls vorher: $1500\cdot 12 + 1000\cdot 0 = 18\,000$ kg m/s.`,
        tex`Danach bewegen sich beide zusammen: $2500\,v = 18\,000$, also $v = 7{,}2$ m/s.`,
        tex`Kinetische Energie vorher: $\tfrac{1}{2}\cdot 1500\cdot 12^2 = 108\,000$ J.`,
        tex`Kinetische Energie nachher: $\tfrac{1}{2}\cdot 2500\cdot 7{,}2^2 = 64\,800$ J.`,
        tex`Verloren: $108\,000 - 64\,800 = 43\,200$ J – umgewandelt in Wärme, Schall und verbogenes Blech.`,
      ),
    },
    "forces-5": {
      problem: tex`Ein $5{,}0$ kg schwerer Klotz wird auf einer um $25^\circ$ geneigten Rampe losgelassen. Die Reibungszahl zwischen Klotz und Rampe ist $0{,}20$. Zeig, dass er rutscht, und bestimme seine Beschleunigung. $g = 9{,}81$ N/kg.`,
      hint: "Zerleg die Gewichtskraft in einen Anteil entlang der Rampe und einen senkrecht dazu. Nur der Anteil senkrecht zur Rampe bestimmt die Reibung.",
      answer: tex`Er rutscht; $a = 2{,}37$ m/s² die Rampe hinunter`,
      solution: steps(
        tex`Gewichtskraft: $F_\text{G} = 5{,}0\cdot 9{,}81 = 49{,}05$ N.`,
        tex`Hangabtriebskraft: $F_\text{G}\sin 25^\circ = 49{,}05\cdot 0{,}4226 = 20{,}73$ N. Normalkraft: $F_\text{G}\cos 25^\circ = 49{,}05\cdot 0{,}9063 = 44{,}45$ N.`,
        tex`Die größte Reibungskraft ist also $\mu F_\text{N} = 0{,}20\cdot 44{,}45 = 8{,}89$ N.`,
        tex`$20{,}73$ N Hangabtrieb schlagen $8{,}89$ N Reibung – der Klotz rutscht.`,
        tex`Resultierende Kraft: $20{,}73 - 8{,}89 = 11{,}84$ N, also $a = \dfrac{11{,}84}{5{,}0} = 2{,}37$ m/s².`,
        tex`Rechnest du mit Buchstaben, kürzt sich die Masse raus: $a = g(\sin\theta - \mu\cos\theta)$. Ein schwererer Klotz wäre genauso schnell.`,
      ),
    },
    "forces-6": {
      problem: tex`Ein Holzklotz mit $0{,}0020$ m³ Volumen und der Dichte $600$ kg/m³ schwimmt in Wasser mit der Dichte $1000$ kg/m³. Welcher Anteil liegt unter Wasser, und welche zusätzliche Kraft nach unten drückt ihn gerade ganz unter? $g = 9{,}81$ N/kg.`,
      hint: "Schwimmen heißt: Auftrieb gleich Gewichtskraft. Ganz untergetaucht wird der Auftrieb größer – die Kraft von oben muss die Differenz ausgleichen.",
      answer: tex`$0{,}6$ liegen unter Wasser; zusätzlich $7{,}85$ N drücken ihn unter`,
      solution: steps(
        tex`Schwimmen: Auftrieb $=$ Gewichtskraft, also $\rho_\text{Wasser}V_\text{unter}\,g = \rho_\text{Holz}V\,g$.`,
        tex`$g$ kürzt sich: $\dfrac{V_\text{unter}}{V} = \dfrac{600}{1000} = 0{,}6$.`,
        tex`Ganz untergetaucht ist der Auftrieb $1000\cdot 0{,}0020\cdot 9{,}81 = 19{,}62$ N, die Gewichtskraft $600\cdot 0{,}0020\cdot 9{,}81 = 11{,}77$ N.`,
        tex`Die zusätzliche Kraft muss die Differenz liefern: $19{,}62 - 11{,}77 = 7{,}85$ N.`,
      ),
    },
  },
  energy: {
    "energy-1": {
      problem: tex`Bestimme die kinetische Energie eines $0{,}50$ kg schweren Balls, der mit $8{,}0$ m/s fliegt.`,
      hint: "Erst die Geschwindigkeit quadrieren, dann multiplizieren.",
      answer: tex`$16$ J`,
      solution: steps(
        tex`Kinetische Energie: $E_\text{kin} = \tfrac{1}{2}mv^2$.`,
        tex`Zahlen einsetzen: $\tfrac{1}{2}\cdot 0{,}50\cdot 8{,}0^2 = 0{,}25\cdot 64 = 16$ J.`,
      ),
    },
    "energy-2": {
      problem: tex`Ein Motor hebt eine $50$ kg schwere Last in $20$ s gleichmäßig um $12$ m an. Bestimme die Hubarbeit und die nutzbare Leistung des Motors. $g = 9{,}81$ N/kg.`,
      hint: "Bei gleichmäßiger Geschwindigkeit ist die Hubkraft gleich der Gewichtskraft. Leistung ist Arbeit pro Sekunde.",
      answer: tex`Arbeit $5886$ J, Leistung $294$ W`,
      solution: steps(
        tex`Die Hubarbeit ist der Gewinn an Lageenergie: $W = mg\,\Delta h = 50\cdot 9{,}81\cdot 12 = 5886$ J.`,
        tex`Leistung: $P = \dfrac{W}{t} = \dfrac{5886}{20} = 294$ W.`,
      ),
    },
    "energy-3": {
      problem: tex`Ein Achterbahnwagen startet aus der Ruhe oben auf einem $35$ m hohen Hügel. Wie schnell ist er ohne Reibung, wenn er noch $10$ m über dem Boden ist? $g = 9{,}81$ m/s².`,
      hint: "Es zählt nur, wie viel Höhe er verloren hat – nicht, wie die Strecke dazwischen aussieht.",
      answer: tex`$22{,}1$ m/s`,
      solution: steps(
        tex`Er ist $35 - 10 = 25$ m tiefer.`,
        tex`Verlorene Lageenergie wird kinetische Energie: $mg\cdot 25 = \tfrac{1}{2}mv^2$.`,
        tex`Die Masse kürzt sich: $v = \sqrt{2\cdot 9{,}81\cdot 25} = \sqrt{490{,}5} = 22{,}1$ m/s.`,
      ),
    },
    "energy-4": {
      problem: tex`Der Motor eines Krans nimmt $2{,}0$ kW elektrische Leistung auf und hebt eine $150$ kg schwere Kiste mit konstant $1{,}2$ m/s. Bestimme den Wirkungsgrad des Motors. $g = 9{,}81$ N/kg.`,
      hint: tex`Bei konstanter Geschwindigkeit ist die abgegebene Leistung Kraft mal Geschwindigkeit, $P = Fv$.`,
      answer: tex`$88{,}3$ %`,
      solution: steps(
        tex`Hubkraft bei konstanter Geschwindigkeit $=$ Gewichtskraft $= 150\cdot 9{,}81 = 1471{,}5$ N.`,
        tex`Abgegebene Leistung: $P_\text{ab} = Fv = 1471{,}5\cdot 1{,}2 = 1765{,}8$ W.`,
        tex`Wirkungsgrad: $\eta = \dfrac{1765{,}8}{2000} = 0{,}883$, also 88,3 %.`,
      ),
    },
    "energy-5": {
      problem: tex`Eine Spielzeugkanone hat eine Feder mit $D = 800$ N/m, die um $0{,}15$ m zusammengedrückt ist. Sie schießt einen $0{,}20$ kg schweren Ball senkrecht nach oben. Wie hoch über seinem Startpunkt steigt der Ball, und wie schnell ist er, wenn er die Feder $0{,}15$ m weiter oben verlässt? $g = 9{,}81$ m/s², Luftwiderstand vernachlässigen.`,
      hint: "Die ganze Spannenergie wird am Ende zu Höhe. Aber solange die Feder noch drückt, steigt der Ball schon – beim Verlassen der Feder steckt ein Teil der Energie schon in Höhe.",
      answer: tex`Steigt $4{,}59$ m; verlässt die Feder mit $9{,}33$ m/s`,
      solution: steps(
        tex`Gespeicherte Energie: $E_\text{Spann} = \tfrac{1}{2}Ds^2 = \tfrac{1}{2}\cdot 800\cdot 0{,}15^2 = 9{,}0$ J.`,
        tex`Ganz oben ist alles Lageenergie: $0{,}20\cdot 9{,}81\cdot h = 9{,}0$, also $h = \dfrac{9{,}0}{1{,}962} = 4{,}59$ m.`,
        tex`Beim Verlassen der Feder ist der Ball schon $0{,}15$ m gestiegen, das hat $0{,}20\cdot 9{,}81\cdot 0{,}15 = 0{,}294$ J gekostet.`,
        tex`Der Rest ist kinetisch: $\tfrac{1}{2}\cdot 0{,}20\cdot v^2 = 9{,}0 - 0{,}294 = 8{,}706$ J.`,
        tex`Also $v = \sqrt{\dfrac{8{,}706}{0{,}10}} = \sqrt{87{,}06} = 9{,}33$ m/s.`,
      ),
    },
    "energy-6": {
      problem: tex`Der Motor eines $1000$ kg schweren Autos liefert konstant $30$ kW. Auf ebener Straße betragen die Fahrwiderstände zusammen $600$ N, egal wie schnell es fährt. Wie hoch ist die Höchstgeschwindigkeit, und wie stark beschleunigt das Auto bei $20$ m/s?`,
      hint: tex`$P = Fv$ liefert dir die Antriebskraft bei jeder Geschwindigkeit. Bei Höchstgeschwindigkeit beschleunigt das Auto nicht mehr.`,
      answer: tex`Höchstgeschwindigkeit $50$ m/s; Beschleunigung $0{,}9$ m/s² bei $20$ m/s`,
      solution: steps(
        tex`Bei Höchstgeschwindigkeit hält die Antriebskraft den Widerständen gerade die Waage: $F = 600$ N.`,
        tex`Aus $P = Fv$: $v = \dfrac{30\,000}{600} = 50$ m/s.`,
        tex`Bei $20$ m/s ist die Antriebskraft größer: $F = \dfrac{30\,000}{20} = 1500$ N.`,
        tex`Resultierende Kraft: $1500 - 600 = 900$ N, also $a = \dfrac{900}{1000} = 0{,}9$ m/s².`,
      ),
    },
  },
  "circular-gravitation": {
    "circular-gravitation-1": {
      problem: tex`Ein $0{,}30$ kg schwerer Stein an einer Schnur wird mit $4{,}0$ m/s auf einer waagerechten Kreisbahn mit $0{,}80$ m Radius herumgeschleudert. Wie groß ist die Kraft in der Schnur, wenn du die Schwerkraft vernachlässigst?`,
      hint: "Die Schnurkraft ist genau das, was die Zentripetalkraft liefert.",
      answer: tex`$6{,}0$ N`,
      solution: steps(
        tex`Die Schnur zieht zur Mitte, ihre Kraft ist also die Zentripetalkraft: $F = \dfrac{mv^2}{r}$.`,
        tex`Zahlen einsetzen: $F = \dfrac{0{,}30\cdot 4{,}0^2}{0{,}80} = \dfrac{4{,}8}{0{,}80} = 6{,}0$ N.`,
      ),
    },
    "circular-gravitation-2": {
      problem: tex`Ein Rad dreht sich mit $120$ Umdrehungen pro Minute. Bestimme seine Umlaufdauer und seine Winkelgeschwindigkeit.`,
      hint: "Rechne Umdrehungen pro Minute erst in Umdrehungen pro Sekunde um.",
      answer: tex`Umlaufdauer $0{,}5$ s, Winkelgeschwindigkeit $4\pi = 12{,}6$ rad/s`,
      solution: steps(
        tex`Frequenz: $f = \dfrac{120}{60} = 2$ Umdrehungen pro Sekunde.`,
        tex`Umlaufdauer: $T = \dfrac{1}{f} = 0{,}5$ s.`,
        tex`Winkelgeschwindigkeit: $\omega = 2\pi f = 4\pi = 12{,}6$ rad/s.`,
      ),
    },
    "circular-gravitation-3": {
      problem: tex`Bestimme die Gravitationsfeldstärke $400$ km über der Erdoberfläche. Erdmasse $5{,}97\cdot 10^{24}$ kg, Erdradius $6{,}37\cdot 10^{6}$ m, $G = 6{,}674\cdot 10^{-11}$ N m²/kg².`,
      hint: "Das r in der Formel zählt ab dem Erdmittelpunkt, nicht ab dem Boden.",
      answer: tex`$8{,}69$ N/kg`,
      solution: steps(
        tex`Abstand vom Mittelpunkt: $r = 6{,}37\cdot 10^{6} + 0{,}40\cdot 10^{6} = 6{,}77\cdot 10^{6}$ m.`,
        tex`Feldstärke: $g = \dfrac{GM}{r^2} = \dfrac{6{,}674\cdot 10^{-11}\cdot 5{,}97\cdot 10^{24}}{\left(6{,}77\cdot 10^{6}\right)^2}$.`,
        tex`Zähler: $3{,}984\cdot 10^{14}$. Nenner: $4{,}583\cdot 10^{13}$. Also $g = 8{,}69$ N/kg.`,
        tex`Plausibel? Nur rund 11 % weniger als am Boden – Astronauten schweben, weil sie im freien Fall sind – nicht, weil es dort keine Schwerkraft gäbe.`,
      ),
    },
    "circular-gravitation-4": {
      problem: tex`Ein Auto fährt über eine Buckelbrücke, die oben wie ein Kreisbogen mit $20$ m Radius geformt ist. Wie schnell darf es höchstens über den höchsten Punkt fahren, ohne dass die Räder abheben? $g = 9{,}81$ m/s².`,
      hint: "Oben ist Gewichtskraft minus Normalkraft die Zentripetalkraft. Die Räder heben ab, wenn die Normalkraft auf null fällt.",
      answer: tex`$14{,}0$ m/s`,
      solution: steps(
        tex`Am höchsten Punkt: $mg - F_\text{N} = \dfrac{mv^2}{r}$.`,
        tex`An der Grenze drückt die Straße mit $F_\text{N} = 0$, die Gewichtskraft allein liefert die Zentripetalkraft: $mg = \dfrac{mv^2}{r}$.`,
        tex`Die Masse kürzt sich: $v = \sqrt{gr} = \sqrt{9{,}81\cdot 20} = \sqrt{196{,}2} = 14{,}0$ m/s.`,
      ),
    },
    "circular-gravitation-5": {
      problem: tex`Ein geostationärer Satellit umkreist die Erde einmal in $24$ Stunden. Bestimme den Bahnradius, seine Höhe über der Oberfläche und seine Geschwindigkeit. $GM_\text{Erde} = 3{,}984\cdot 10^{14}$ m³/s², Erdradius $6{,}37\cdot 10^{6}$ m.`,
      hint: "Die Gravitation ist die Zentripetalkraft. Schreib die Geschwindigkeit über die Umlaufdauer – dann steht der Radius hoch drei da.",
      answer: tex`Radius $4{,}22\cdot 10^{7}$ m, Höhe $3{,}59\cdot 10^{7}$ m, Geschwindigkeit $3070$ m/s`,
      solution: steps(
        tex`Umlaufdauer in Sekunden: $T = 24\cdot 3600 = 86\,400$ s.`,
        tex`Gravitation liefert die Zentripetalkraft, das ergibt das dritte Keplersche Gesetz: $r^3 = \dfrac{GMT^2}{4\pi^2}$.`,
        tex`Zahlen einsetzen: $r^3 = \dfrac{3{,}984\cdot 10^{14}\cdot 86\,400^2}{4\pi^2} = 7{,}533\cdot 10^{22}$ m³.`,
        tex`Dritte Wurzel: $r = 4{,}223\cdot 10^{7}$ m.`,
        tex`Höhe über der Oberfläche: $4{,}223\cdot 10^{7} - 0{,}637\cdot 10^{7} = 3{,}586\cdot 10^{7}$ m, rund $35\,900$ km.`,
        tex`Geschwindigkeit: $v = \dfrac{2\pi r}{T} = \dfrac{2\pi\cdot 4{,}223\cdot 10^{7}}{86\,400} = 3070$ m/s.`,
      ),
    },
    "circular-gravitation-6": {
      problem: tex`Ein Satellit kreist $6{,}77\cdot 10^{6}$ m vom Erdmittelpunkt entfernt. Um wie viel müsste seine Geschwindigkeit steigen, damit er der Erde ganz entkommt? $GM_\text{Erde} = 3{,}984\cdot 10^{14}$ m³/s².`,
      hint: "Leg die beiden Geschwindigkeitsformeln nebeneinander: sie unterscheiden sich nur um einen Faktor unter der Wurzel.",
      answer: tex`Um $3180$ m/s, von $7670$ m/s auf $10\,850$ m/s`,
      solution: steps(
        tex`Bahngeschwindigkeit: $v = \sqrt{\dfrac{GM}{r}} = \sqrt{\dfrac{3{,}984\cdot 10^{14}}{6{,}77\cdot 10^{6}}} = \sqrt{5{,}885\cdot 10^{7}} = 7670$ m/s.`,
        tex`Fluchtgeschwindigkeit von derselben Stelle: $v_\text{F} = \sqrt{\dfrac{2GM}{r}} = \sqrt{2}\cdot 7670 = 10\,850$ m/s.`,
        tex`Zunahme: $10\,850 - 7670 = 3180$ m/s.`,
        tex`Als Verhältnis gilt das für jede Kreisbahn: zum Entkommen braucht es immer das $\sqrt{2}$-Fache der Bahngeschwindigkeit, rund 41 % mehr.`,
      ),
    },
  },
  "oscillations-waves": {
    "oscillations-waves-1": {
      problem: tex`Eine Schallwelle mit $440$ Hz läuft mit $340$ m/s durch Luft. Bestimme ihre Wellenlänge.`,
      hint: "Grundgleichung der Wellenlehre, nach der Wellenlänge umgestellt.",
      answer: tex`$0{,}773$ m`,
      solution: steps(
        tex`Grundgleichung: $c = f\lambda$, also $\lambda = \dfrac{c}{f}$.`,
        tex`Zahlen einsetzen: $\lambda = \dfrac{340}{440} = 0{,}773$ m.`,
      ),
    },
    "oscillations-waves-2": {
      problem: tex`Bestimme die Schwingungsdauer eines $0{,}80$ m langen Fadenpendels. $g = 9{,}81$ m/s².`,
      hint: "Direkt in die Pendelformel. Die Masse kommt darin nicht vor.",
      answer: tex`$1{,}79$ s`,
      solution: steps(
        tex`Fadenpendel: $T = 2\pi\sqrt{\dfrac{l}{g}}$.`,
        tex`Zahlen einsetzen: $T = 2\pi\sqrt{\dfrac{0{,}80}{9{,}81}} = 2\pi\cdot 0{,}2856 = 1{,}79$ s.`,
      ),
    },
    "oscillations-waves-3": {
      problem: tex`Ein $0{,}50$ kg schwerer Körper an einer Feder mit $D = 200$ N/m schwingt mit $5{,}0$ cm Amplitude. Bestimme Schwingungsdauer, maximale Geschwindigkeit und maximale Beschleunigung.`,
      hint: "Alles läuft über die Kreisfrequenz ω. Die zuerst.",
      answer: tex`Schwingungsdauer $0{,}314$ s, maximale Geschwindigkeit $1{,}0$ m/s, maximale Beschleunigung $20$ m/s²`,
      solution: steps(
        tex`Aus $T = 2\pi\sqrt{\dfrac{m}{D}}$ folgt $\omega = \sqrt{\dfrac{D}{m}} = \sqrt{\dfrac{200}{0{,}50}} = 20$ rad/s.`,
        tex`Schwingungsdauer: $T = \dfrac{2\pi}{\omega} = \dfrac{2\pi}{20} = 0{,}314$ s.`,
        tex`Maximale Geschwindigkeit, in der Mitte: $v_\text{max} = \hat y\,\omega = 0{,}050\cdot 20 = 1{,}0$ m/s.`,
        tex`Maximale Beschleunigung, an den Umkehrpunkten: $a_\text{max} = \hat y\,\omega^2 = 0{,}050\cdot 400 = 20$ m/s².`,
      ),
    },
    "oscillations-waves-4": {
      problem: tex`Gelbes Licht mit $589$ nm fällt auf ein Gitter mit $600$ Strichen pro Millimeter. Unter welchem Winkel liegt das Maximum 1. Ordnung, und welche Ordnung ist die höchste, die du sehen kannst?`,
      hint: "Die Gitterkonstante ist eins durch Striche pro Meter. Kein Winkel hat einen Sinus über 1.",
      answer: tex`Erste Ordnung bei $20{,}7^\circ$; höchste Ordnung $2$`,
      solution: steps(
        tex`Striche pro Meter: $600\,000$, also $d = \dfrac{1}{600\,000} = 1{,}667\cdot 10^{-6}$ m.`,
        tex`1. Ordnung: $\sin\theta = \dfrac{\lambda}{d} = \dfrac{589\cdot 10^{-9}}{1{,}667\cdot 10^{-6}} = 0{,}3534$, also $\theta = 20{,}7^\circ$.`,
        tex`Höchste Ordnung: $\sin\theta \le 1$ verlangt $n \le \dfrac{d}{\lambda} = \dfrac{1{,}667\cdot 10^{-6}}{589\cdot 10^{-9}} = 2{,}83$.`,
        tex`Ordnungen sind ganze Zahlen, die höchste ist also $n = 2$.`,
      ),
    },
    "oscillations-waves-5": {
      problem: tex`Eine $0{,}65$ m lange Gitarrensaite hat eine Masse von $1{,}2$ g pro Meter und steht unter einer Spannkraft von $80$ N. Bestimme die Frequenz ihres Grundtons und dann die Spannkraft, mit der sie auf $220$ Hz gestimmt wäre.`,
      hint: "Die Spannkraft bestimmt die Wellengeschwindigkeit, die Länge die Wellenlänge des Grundtons. Für den neuen Ton rechnest du von der nötigen Geschwindigkeit zurück.",
      answer: tex`Grundton $199$ Hz; mit $98{,}2$ N klingt sie auf $220$ Hz`,
      solution: steps(
        tex`Wellengeschwindigkeit: $c = \sqrt{\dfrac{F}{\mu}} = \sqrt{\dfrac{80}{0{,}0012}} = \sqrt{66\,667} = 258{,}2$ m/s.`,
        tex`Beim Grundton passt eine halbe Wellenlänge auf die Saite: $\lambda = 2L = 1{,}30$ m.`,
        tex`Frequenz: $f = \dfrac{c}{\lambda} = \dfrac{258{,}2}{1{,}30} = 199$ Hz.`,
        tex`Für $220$ Hz bei gleicher Wellenlänge braucht es $c = 220\cdot 1{,}30 = 286$ m/s.`,
        tex`Spannkraft: $F = \mu c^2 = 0{,}0012\cdot 286^2 = 98{,}2$ N.`,
      ),
    },
    "oscillations-waves-6": {
      problem: tex`Die Sirene eines Krankenwagens tönt mit $700$ Hz, der Wagen fährt $25$ m/s. Die Schallgeschwindigkeit ist $340$ m/s. Welche Frequenz hört jemand am Straßenrand, wenn der Wagen auf ihn zufährt, und welche, wenn er wegfährt? Bei welcher Geschwindigkeit klänge die herankommende Sirene 10 % höher, als sie wirklich ist?`,
      hint: "Beim Wegfahren zählt die Geschwindigkeit der Quelle in der Formel negativ. Für den letzten Teil setzt du f′/f = 1,1 und löst nach der Geschwindigkeit auf.",
      answer: tex`$756$ Hz beim Heranfahren, $652$ Hz beim Wegfahren; $30{,}9$ m/s`,
      solution: steps(
        tex`Der Beobachter steht still, also $v_\text{B} = 0$ und $f' = f\,\dfrac{c}{c - v_\text{Q}}$.`,
        tex`Heranfahren: $f' = 700\cdot\dfrac{340}{340 - 25} = 700\cdot\dfrac{340}{315} = 756$ Hz.`,
        tex`Wegfahren, $v_\text{Q} = -25$ m/s: $f' = 700\cdot\dfrac{340}{365} = 652$ Hz.`,
        tex`10 % höher heißt $\dfrac{340}{340 - v_\text{Q}} = 1{,}1$, also $340 - v_\text{Q} = \dfrac{340}{1{,}1} = 309{,}1$.`,
        tex`Also $v_\text{Q} = 30{,}9$ m/s.`,
      ),
    },
  },
  thermal: {
    "thermal-1": {
      problem: tex`Wie viel Energie braucht man, um $2{,}0$ kg Wasser von $20$ °C auf $80$ °C zu erwärmen? Die spezifische Wärmekapazität von Wasser ist $4180$ J/(kg K).`,
      hint: "Eine Temperaturdifferenz ist in °C und in K gleich groß.",
      answer: tex`$501\,600$ J, rund $502$ kJ`,
      solution: steps(
        tex`Temperaturänderung: $\Delta T = 80 - 20 = 60$ K.`,
        tex`Energie: $Q = mc\,\Delta T = 2{,}0\cdot 4180\cdot 60 = 501\,600$ J.`,
      ),
    },
    "thermal-2": {
      problem: tex`$0{,}50$ mol eines idealen Gases sind bei $300$ K in einem Behälter mit $0{,}010$ m³ Volumen. Wie groß ist der Druck? $R = 8{,}314$ J/(mol K).`,
      hint: "Allgemeine Gasgleichung, nach p umgestellt. Die Einheiten sind schon SI.",
      answer: tex`$124\,710$ Pa, rund $1{,}25\cdot 10^{5}$ Pa`,
      solution: steps(
        tex`Allgemeine Gasgleichung: $pV = nRT$, also $p = \dfrac{nRT}{V}$.`,
        tex`Zahlen einsetzen: $p = \dfrac{0{,}50\cdot 8{,}314\cdot 300}{0{,}010} = 124\,710$ Pa.`,
      ),
    },
    "thermal-3": {
      problem: tex`$0{,}30$ kg Wasser mit $80$ °C werden in $0{,}50$ kg Wasser mit $20$ °C gegossen. Welche Mischtemperatur stellt sich ein, wenn keine Wärme an die Umgebung verloren geht?`,
      hint: "Die Wärme, die das heiße Wasser abgibt, nimmt das kalte auf. Beide landen bei derselben unbekannten Temperatur.",
      answer: tex`$42{,}5$ °C`,
      solution: steps(
        tex`Nenn die Mischtemperatur $T$. Abgegebene Wärme des heißen Wassers: $0{,}30\cdot c\cdot(80 - T)$.`,
        tex`Aufgenommene Wärme des kalten Wassers: $0{,}50\cdot c\cdot(T - 20)$.`,
        tex`Gleichsetzen, $c$ kürzt sich: $0{,}30(80 - T) = 0{,}50(T - 20)$.`,
        tex`Ausmultiplizieren: $24 - 0{,}30T = 0{,}50T - 10$, also $34 = 0{,}80T$ und $T = 42{,}5$ °C.`,
      ),
    },
    "thermal-4": {
      problem: tex`Ein Autoreifen hat bei $10$ °C einen Druck von $2{,}2\cdot 10^{5}$ Pa. Nach langer Fahrt ist er $40$ °C warm. Wie groß ist der Druck jetzt, wenn sich das Volumen nicht geändert hat?`,
      hint: "Die Gasgesetze brauchen Temperaturen in Kelvin – mit °C bekämst du das Vierfache des Anfangsdrucks.",
      answer: tex`$2{,}43\cdot 10^{5}$ Pa`,
      solution: steps(
        tex`In Kelvin: $T_1 = 283{,}15$ K und $T_2 = 313{,}15$ K.`,
        tex`Bei festem Volumen wird die Zustandsgleichung zu $\dfrac{p_1}{T_1} = \dfrac{p_2}{T_2}$.`,
        tex`Also $p_2 = 2{,}2\cdot 10^{5}\cdot\dfrac{313{,}15}{283{,}15} = 2{,}43\cdot 10^{5}$ Pa.`,
        tex`Mit °C käme $2{,}2\cdot 10^{5}\cdot\tfrac{40}{10}$ raus, der vierfache Druck – das hielte kein Reifen aus.`,
      ),
    },
    "thermal-5": {
      problem: tex`$0{,}050$ kg Eis mit $0$ °C fallen in $0{,}40$ kg Wasser mit $30$ °C. Welche Endtemperatur stellt sich ein? Die spezifische Schmelzwärme von Eis ist $334\,000$ J/kg, die spezifische Wärmekapazität von Wasser $4180$ J/(kg K).`,
      hint: "Prüf zuerst, ob das ganze Eis überhaupt schmelzen kann. Wenn ja, erwärmt sich das Schmelzwasser danach ab 0 °C wie ganz normales Wasser.",
      answer: tex`$17{,}8$ °C`,
      solution: steps(
        tex`Das ganze Eis zu schmelzen braucht $Q = mL = 0{,}050\cdot 334\,000 = 16\,700$ J.`,
        tex`Das Wasser bis $0$ °C abzukühlen würde $0{,}40\cdot 4180\cdot 30 = 50\,160$ J liefern – mehr als genug. Das Eis schmilzt also komplett.`,
        tex`Nenn die Endtemperatur $T$. Aufgenommene Wärme: $16\,700 + 0{,}050\cdot 4180\cdot T$ (schmelzen, dann Schmelzwasser erwärmen).`,
        tex`Abgegebene Wärme: $0{,}40\cdot 4180\cdot(30 - T)$.`,
        tex`Gleichsetzen: $16\,700 + 209\,T = 50\,160 - 1672\,T$, also $1881\,T = 33\,460$ und $T = 17{,}8$ °C.`,
      ),
    },
    "thermal-6": {
      problem: tex`Eine Wärmekraftmaschine arbeitet zwischen einem heißen Reservoir mit $500$ K und einem kalten mit $300$ K. Pro Zyklus nimmt sie $2000$ J Wärme auf und verrichtet $600$ J Arbeit. Bestimme den maximal möglichen Wirkungsgrad, den tatsächlichen Wirkungsgrad und die Wärme, die sie pro Zyklus an das kalte Reservoir abgibt. Wie kalt müsste das kalte Reservoir sein, damit der maximale Wirkungsgrad 50 % erreicht?`,
      hint: "Energie bleibt erhalten: Wärme, die nicht zu Arbeit wird, geht an die kalte Seite. Die Carnot-Grenze hängt nur von den beiden Temperaturen ab.",
      answer: tex`Maximal 40 %, tatsächlich 30 %, $1400$ J pro Zyklus an die kalte Seite; die kalte Seite müsste $250$ K haben`,
      solution: steps(
        tex`Carnot-Grenze: $\eta_\text{max} = 1 - \dfrac{300}{500} = 0{,}40$, also 40 %.`,
        tex`Tatsächlicher Wirkungsgrad: $\eta = \dfrac{600}{2000} = 0{,}30$, also 30 %.`,
        tex`Energieerhaltung: Wärme an die kalte Seite $= 2000 - 600 = 1400$ J pro Zyklus.`,
        tex`Für 50 %: $1 - \dfrac{T_\text{k}}{500} = 0{,}50$, also $T_\text{k} = 250$ K.`,
      ),
    },
  },
  electricity: {
    "electricity-1": {
      problem: tex`Durch einen $6{,}0$ Ω-Widerstand fließen $1{,}5$ A. Bestimme die Spannung am Widerstand und die Leistung, die er abgibt.`,
      hint: "Ohmsches Gesetz für die Spannung, dann irgendeine Form der Leistungsformel.",
      answer: tex`$9{,}0$ V und $13{,}5$ W`,
      solution: steps(
        tex`Spannung: $U = RI = 6{,}0\cdot 1{,}5 = 9{,}0$ V.`,
        tex`Leistung: $P = UI = 9{,}0\cdot 1{,}5 = 13{,}5$ W.`,
        tex`Probe mit $P = I^2R = 2{,}25\cdot 6{,}0 = 13{,}5$ W.`,
      ),
    },
    "electricity-2": {
      problem: tex`Bestimme den Gesamtwiderstand von $4{,}0$ Ω und $12$ Ω, erst in Reihe und dann parallel geschaltet.`,
      hint: "Parallel addierst du die Kehrwerte – und vergiss nicht, das Ergebnis am Ende wieder umzudrehen.",
      answer: tex`$16$ Ω in Reihe, $3{,}0$ Ω parallel`,
      solution: steps(
        tex`Reihe: $R = 4{,}0 + 12 = 16$ Ω.`,
        tex`Parallel: $\dfrac{1}{R} = \dfrac{1}{4{,}0} + \dfrac{1}{12} = \dfrac{3}{12} + \dfrac{1}{12} = \dfrac{4}{12}$.`,
        tex`Umdrehen: $R = 3{,}0$ Ω. Kleiner als jeder einzelne Widerstand, wie immer bei einer Parallelschaltung.`,
      ),
    },
    "electricity-3": {
      problem: tex`Ein Wasserkocher mit $2{,}0$ kW läuft $3{,}0$ Minuten an $230$ V Netzspannung. Bestimme die Stromstärke, den Widerstand des Wasserkochers und die Energie, die er verbraucht.`,
      hint: "Alles hier steckt in einer Form der Leistungsformel. Für Joule die Zeit in Sekunden.",
      answer: tex`$8{,}70$ A, $26{,}45$ Ω, $360\,000$ J`,
      solution: steps(
        tex`Stromstärke: $I = \dfrac{P}{U} = \dfrac{2000}{230} = 8{,}70$ A.`,
        tex`Widerstand: $R = \dfrac{U^2}{P} = \dfrac{230^2}{2000} = 26{,}45$ Ω.`,
        tex`Energie: $E = Pt = 2000\cdot 180 = 360\,000$ J, das sind $0{,}1$ kWh.`,
      ),
    },
    "electricity-4": {
      problem: tex`Eine Batterie mit $9{,}0$ V Quellenspannung und $0{,}50$ Ω Innenwiderstand ist an eine $4{,}0$ Ω-Lampe angeschlossen. Bestimme die Stromstärke, die Spannung an der Lampe und die Leistung, die in der Batterie verloren geht.`,
      hint: "Der Innenwiderstand liegt in Reihe mit der Lampe – der Strom muss durch beide.",
      answer: tex`$2{,}0$ A, $8{,}0$ V an der Lampe, $2{,}0$ W Verlust`,
      solution: steps(
        tex`Gesamtwiderstand: $4{,}0 + 0{,}50 = 4{,}5$ Ω.`,
        tex`Stromstärke: $I = \dfrac{U_0}{R + R_\text{i}} = \dfrac{9{,}0}{4{,}5} = 2{,}0$ A.`,
        tex`Klemmenspannung: $U_0 - IR_\text{i} = 9{,}0 - 2{,}0\cdot 0{,}50 = 8{,}0$ V – das bekommt die Lampe.`,
        tex`Verlust in der Batterie: $I^2R_\text{i} = 2{,}0^2\cdot 0{,}50 = 2{,}0$ W.`,
      ),
    },
    "electricity-5": {
      problem: tex`Ein Spannungsteiler aus $2{,}0$ kΩ und $4{,}0$ kΩ liegt an $12$ V, abgegriffen wird über dem $4{,}0$ kΩ-Widerstand. Bestimme die Ausgangsspannung. Dann wird ein Gerät mit $4{,}0$ kΩ an den Ausgang angeschlossen. Wie groß ist die Ausgangsspannung jetzt?`,
      hint: "Mit angeschlossenem Gerät liegt das Gerät parallel zum unteren Widerstand. Fass die beiden erst zusammen und nimm dann nochmal die Spannungsteiler-Formel.",
      answer: tex`$8{,}0$ V ohne Gerät, $6{,}0$ V mit Gerät`,
      solution: steps(
        tex`Unbelastet: $U_\text{aus} = 12\cdot\dfrac{4{,}0}{2{,}0 + 4{,}0} = 8{,}0$ V.`,
        tex`Gerät ($4{,}0$ kΩ) parallel zum $4{,}0$ kΩ-Widerstand: $\dfrac{1}{R} = \dfrac{1}{4{,}0} + \dfrac{1}{4{,}0}$, also $R = 2{,}0$ kΩ.`,
        tex`Der Teiler ist jetzt $2{,}0$ kΩ über $2{,}0$ kΩ: $U_\text{aus} = 12\cdot\dfrac{2{,}0}{2{,}0 + 2{,}0} = 6{,}0$ V.`,
        tex`Deshalb liefert ein Spannungsteiler nur dann die geplante Spannung, wenn das angeschlossene Gerät einen viel größeren Widerstand hat als der Teiler selbst.`,
      ),
    },
    "electricity-6": {
      problem: tex`Ein Kupferkabel ist $20$ m lang und hat einen Querschnitt von $1{,}5$ mm². Der spezifische Widerstand von Kupfer ist $1{,}7\cdot 10^{-8}$ Ω m. Durch das Kabel fließen $10$ A zu einem Heizlüfter. Bestimme den Widerstand des Kabels, die Spannung, die entlang des Kabels verloren geht, und die Leistung, die es als Wärme verschwendet.`,
      hint: "mm² sauber in m² umrechnen: 1 mm² sind 10⁻⁶ m², nicht 10⁻³.",
      answer: tex`$0{,}227$ Ω, $2{,}27$ V Verlust, $22{,}7$ W verschwendet`,
      solution: steps(
        tex`Querschnitt in m²: $1{,}5$ mm² $= 1{,}5\cdot 10^{-6}$ m².`,
        tex`Widerstand: $R = \dfrac{\rho l}{A} = \dfrac{1{,}7\cdot 10^{-8}\cdot 20}{1{,}5\cdot 10^{-6}} = 0{,}227$ Ω.`,
        tex`Spannungsverlust: $U = RI = 0{,}227\cdot 10 = 2{,}27$ V.`,
        tex`Verlustleistung: $P = I^2R = 100\cdot 0{,}227 = 22{,}7$ W.`,
        tex`Doppelter Querschnitt halbiert das – deshalb bekommen starke Geräte dicke Kabel.`,
      ),
    },
  },
  fields: {
    "fields-1": {
      problem: tex`Zwei parallele Platten sind $5{,}0$ cm voneinander entfernt, zwischen ihnen liegen $300$ V. Bestimme die Feldstärke zwischen den Platten und die Kraft auf ein Elektron dort. Die Ladung des Elektrons ist $1{,}602\cdot 10^{-19}$ C.`,
      hint: "Plattenabstand in Metern. Kraft ist Feldstärke mal Ladung.",
      answer: tex`$6000$ V/m, und eine Kraft von $9{,}61\cdot 10^{-16}$ N`,
      solution: steps(
        tex`Feldstärke: $E = \dfrac{U}{d} = \dfrac{300}{0{,}050} = 6000$ V/m.`,
        tex`Kraft: $F = Eq = 6000\cdot 1{,}602\cdot 10^{-19} = 9{,}61\cdot 10^{-16}$ N.`,
      ),
    },
    "fields-2": {
      problem: tex`Ein Kondensator mit $470$ μF wird auf $12$ V aufgeladen. Bestimme seine Ladung und die gespeicherte Energie.`,
      hint: "1 μF sind 10⁻⁶ F.",
      answer: tex`$5{,}64\cdot 10^{-3}$ C und $0{,}0338$ J`,
      solution: steps(
        tex`Ladung: $Q = CU = 470\cdot 10^{-6}\cdot 12 = 5{,}64\cdot 10^{-3}$ C.`,
        tex`Energie: $E = \tfrac{1}{2}CU^2 = \tfrac{1}{2}\cdot 470\cdot 10^{-6}\cdot 144 = 0{,}0338$ J.`,
      ),
    },
    "fields-3": {
      problem: tex`Ein Elektron startet aus der Ruhe und wird mit $2000$ V beschleunigt. Wie schnell ist es am Ende? Masse des Elektrons $9{,}109\cdot 10^{-31}$ kg, Ladung $1{,}602\cdot 10^{-19}$ C.`,
      hint: "Die Energie, die es gewinnt, qU, wird komplett zu kinetischer Energie.",
      answer: tex`$2{,}65\cdot 10^{7}$ m/s`,
      solution: steps(
        tex`Gewonnene Energie wird kinetisch: $\tfrac{1}{2}mv^2 = qU$.`,
        tex`Umstellen: $v = \sqrt{\dfrac{2qU}{m}} = \sqrt{\dfrac{2\cdot 1{,}602\cdot 10^{-19}\cdot 2000}{9{,}109\cdot 10^{-31}}}$.`,
        tex`Also $v = \sqrt{7{,}035\cdot 10^{14}} = 2{,}65\cdot 10^{7}$ m/s.`,
        tex`Das sind rund 9 % der Lichtgeschwindigkeit – noch langsam genug, dass die klassische Formel gut passt.`,
      ),
    },
    "fields-4": {
      problem: tex`Ein waagerechter Draht ist $0{,}25$ m lang, hat $5{,}0$ g Masse und liegt senkrecht zu einem waagerechten Magnetfeld mit $0{,}12$ T. Welcher Strom muss fließen, damit die magnetische Kraft ihn gegen die Schwerkraft in der Schwebe hält? $g = 9{,}81$ N/kg.`,
      hint: "In der Schwebe heißt: magnetische Kraft gleich Gewichtskraft. Masse in Kilogramm.",
      answer: tex`$1{,}64$ A`,
      solution: steps(
        tex`Gewichtskraft: $mg = 0{,}0050\cdot 9{,}81 = 0{,}04905$ N.`,
        tex`Senkrecht zum Feld ist $\sin\theta = 1$, die Kraft also $F = BIl$.`,
        tex`Gleich der Gewichtskraft setzen: $I = \dfrac{mg}{Bl} = \dfrac{0{,}04905}{0{,}12\cdot 0{,}25} = 1{,}64$ A.`,
      ),
    },
    "fields-5": {
      problem: tex`Das Elektron aus der vorigen Aufgabe, nach $2000$ V mit $2{,}65\cdot 10^{7}$ m/s unterwegs, fliegt senkrecht in ein Magnetfeld mit $1{,}0$ mT. Bestimme den Radius seiner Kreisbahn. $m = 9{,}109\cdot 10^{-31}$ kg, $q = 1{,}602\cdot 10^{-19}$ C.`,
      hint: "Die Lorentzkraft steht immer senkrecht zur Bewegung, sie ist also eine Zentripetalkraft. Sie ändert die Richtung, nie den Betrag der Geschwindigkeit.",
      answer: tex`$0{,}151$ m, rund $15$ cm`,
      solution: steps(
        tex`Die Lorentzkraft liefert die Zentripetalkraft: $qvB = \dfrac{mv^2}{r}$, also $r = \dfrac{mv}{qB}$.`,
        tex`Feld in Tesla: $1{,}0$ mT $= 1{,}0\cdot 10^{-3}$ T.`,
        tex`Zahlen einsetzen: $r = \dfrac{9{,}109\cdot 10^{-31}\cdot 2{,}65\cdot 10^{7}}{1{,}602\cdot 10^{-19}\cdot 1{,}0\cdot 10^{-3}} = \dfrac{2{,}414\cdot 10^{-23}}{1{,}602\cdot 10^{-22}}$.`,
        tex`Also $r = 0{,}151$ m.`,
        tex`So ein schwaches Feld reicht schon, um den Strahl zu einem Kreis zu biegen, den du im Fadenstrahlrohr in der Schule sehen kannst.`,
      ),
    },
    "fields-6": {
      problem: tex`Ein $100$ μF-Kondensator, auf $12$ V geladen, entlädt sich über einen $47$ kΩ-Widerstand. Bestimme die Zeitkonstante, die Spannung nach $10$ s und die Zeit, bis die Spannung auf $3{,}0$ V gefallen ist.`,
      hint: "Die Spannung am Kondensator ist proportional zu seiner Ladung und fällt deshalb genauso exponentiell. Um die Zeit aus dem Exponenten zu holen, logarithmierst du.",
      answer: tex`Zeitkonstante $4{,}7$ s; $1{,}43$ V nach $10$ s; $6{,}52$ s bis $3{,}0$ V`,
      solution: steps(
        tex`Zeitkonstante: $\tau = RC = 47\,000\cdot 100\cdot 10^{-6} = 4{,}7$ s.`,
        tex`Wegen $U = Q/C$ fällt die Spannung wie die Ladung: $U = U_0e^{-t/RC}$.`,
        tex`Nach $10$ s: $U = 12\cdot e^{-10/4{,}7} = 12\cdot 0{,}1191 = 1{,}43$ V.`,
        tex`Bis $3{,}0$ V: $e^{-t/4{,}7} = \dfrac{3{,}0}{12} = 0{,}25$, also $t = 4{,}7\cdot\ln 4 = 4{,}7\cdot 1{,}386 = 6{,}52$ s.`,
        tex`Das sind zwei Halbwertszeiten ($12 \to 6 \to 3$ V), jede $\tau\ln 2 = 3{,}26$ s.`,
      ),
    },
  },
  optics: {
    "optics-1": {
      problem: tex`Licht trifft aus Luft unter $40^\circ$ zum Lot auf einen Glasblock. Die Brechzahl von Glas ist $1{,}50$, die von Luft $1{,}00$. Bestimme den Brechungswinkel.`,
      hint: "Brechungsgesetz. Winkel zum Lot.",
      answer: tex`$25{,}4^\circ$`,
      solution: steps(
        tex`Brechungsgesetz: $1{,}00\cdot\sin 40^\circ = 1{,}50\cdot\sin\theta_2$.`,
        tex`Also $\sin\theta_2 = \dfrac{0{,}6428}{1{,}50} = 0{,}4285$.`,
        tex`Damit $\theta_2 = 25{,}4^\circ$ – zum Lot hin gebrochen, weil das Licht ins optisch dichtere Medium geht.`,
      ),
    },
    "optics-2": {
      problem: tex`Wasser hat die Brechzahl $1{,}33$. Wie schnell ist Licht in Wasser? Die Lichtgeschwindigkeit im Vakuum ist $2{,}998\cdot 10^{8}$ m/s.`,
      hint: "Die Brechzahl sagt, wie viel mal langsamer das Licht im Material ist.",
      answer: tex`$2{,}25\cdot 10^{8}$ m/s`,
      solution: steps(
        tex`Aus $n = \dfrac{c}{v}$: $v = \dfrac{c}{n}$.`,
        tex`Also $v = \dfrac{2{,}998\cdot 10^{8}}{1{,}33} = 2{,}25\cdot 10^{8}$ m/s.`,
      ),
    },
    "optics-3": {
      problem: tex`Bestimme den Grenzwinkel der Totalreflexion für Licht, das von Glas ($n = 1{,}50$) in Luft übergeht. Wird ein Strahl im Glas, der unter $45^\circ$ zum Lot auf die Oberfläche trifft, totalreflektiert?`,
      hint: "Totalreflexion gibt es, wenn der Einfallswinkel größer ist als der Grenzwinkel.",
      answer: tex`Grenzwinkel $41{,}8^\circ$; ja, der Strahl unter $45^\circ$ wird totalreflektiert`,
      solution: steps(
        tex`Grenzwinkel: $\sin\theta_\text{g} = \dfrac{n_2}{n_1} = \dfrac{1{,}00}{1{,}50} = 0{,}6667$.`,
        tex`Also $\theta_\text{g} = 41{,}8^\circ$.`,
        tex`$45^\circ$ ist mehr als $41{,}8^\circ$, es kommt also kein gebrochener Strahl raus: das Licht wird totalreflektiert.`,
      ),
    },
    "optics-4": {
      problem: tex`Ein Gegenstand steht $15$ cm vor einer Sammellinse mit $10$ cm Brennweite. Wo entsteht das Bild, wie viel mal größer ist es, und ist es reell oder virtuell?`,
      hint: "Linsengleichung für die Bildweite, dann der Abbildungsmaßstab aus den beiden Weiten.",
      answer: tex`$30$ cm hinter der Linse, $2$-mal so groß, reell und umgedreht`,
      solution: steps(
        tex`Linsengleichung: $\dfrac{1}{b} = \dfrac{1}{f} - \dfrac{1}{g} = \dfrac{1}{10} - \dfrac{1}{15} = \dfrac{3 - 2}{30} = \dfrac{1}{30}$.`,
        tex`Also $b = 30$ cm. Positiv, das Bild ist reell und liegt auf der anderen Seite der Linse.`,
        tex`Abbildungsmaßstab: $\dfrac{B}{G} = \dfrac{b}{g} = \dfrac{30}{15} = 2$.`,
        tex`Ein reelles Bild einer einzelnen Linse steht immer auf dem Kopf.`,
      ),
    },
    "optics-5": {
      problem: tex`Eine Sammellinse mit $10$ cm Brennweite wird als Lupe benutzt, der Gegenstand ist $6{,}0$ cm von der Linse entfernt. Wo entsteht das Bild, und wie viel mal größer als der Gegenstand ist das Bild? Wo muss der Gegenstand stehen, damit die Vergrößerung $4$ beträgt?`,
      hint: "Innerhalb der Brennweite wird die Bildweite negativ: das Bild ist virtuell und liegt auf der Seite des Gegenstands. Für Vergrößerung 4 schreibst du die Bildweite als −4 mal die Gegenstandsweite.",
      answer: tex`Bild $15$ cm von der Linse auf der Gegenstandsseite (virtuell), $2{,}5$-fach vergrößert; für Vergrößerung $4$ muss der Gegenstand bei $7{,}5$ cm stehen`,
      solution: steps(
        tex`Linsengleichung: $\dfrac{1}{b} = \dfrac{1}{10} - \dfrac{1}{6{,}0} = \dfrac{3 - 5}{30} = -\dfrac{2}{30}$, also $b = -15$ cm.`,
        tex`Negativ heißt virtuell: das Bild liegt $15$ cm von der Linse auf derselben Seite wie der Gegenstand.`,
        tex`Vergrößerung: $\dfrac{|b|}{g} = \dfrac{15}{6{,}0} = 2{,}5$.`,
        tex`Für $4$-fach liegt das virtuelle Bild bei $b = -4g$: $\dfrac{1}{10} = \dfrac{1}{g} - \dfrac{1}{4g} = \dfrac{3}{4g}$.`,
        tex`Also $4g = 30$ und $g = 7{,}5$ cm – näher am Brennpunkt heißt stärker vergrößert.`,
      ),
    },
    "optics-6": {
      problem: tex`Eine Glasfaser hat einen Kern mit der Brechzahl $1{,}50$ und einen Mantel mit $1{,}40$. Bestimme den Grenzwinkel an der Grenze zwischen Kern und Mantel. Unter welchem größten Winkel zur Faserachse darf Licht aus Luft auf die flache Stirnfläche fallen und trotzdem im Kern gefangen bleiben?`,
      hint: "Ein Strahl, der unter einem Winkel zur Achse läuft, trifft die Kernwand unter 90° minus diesem Winkel zum Lot der Wand. Rechne vom Grenzwinkel zurück bis zur Stirnfläche.",
      answer: tex`Grenzwinkel $69{,}0^\circ$; Licht bis $32{,}6^\circ$ zur Achse bleibt gefangen`,
      solution: steps(
        tex`Grenzwinkel an der Grenzfläche: $\sin\theta_\text{g} = \dfrac{1{,}40}{1{,}50} = 0{,}9333$, also $\theta_\text{g} = 68{,}96^\circ$, rund $69{,}0^\circ$.`,
        tex`Im Kern trifft ein Strahl, der unter $\theta_r$ zur Achse läuft, die Wand unter $90^\circ - \theta_r$ zum Lot.`,
        tex`Er bleibt gefangen, wenn $90^\circ - \theta_r \ge 68{,}96^\circ$, also $\theta_r \le 21{,}04^\circ$.`,
        tex`Brechungsgesetz an der Stirnfläche, aus Luft: $\sin\theta_\text{Luft} = 1{,}50\cdot\sin 21{,}04^\circ = 1{,}50\cdot 0{,}3590 = 0{,}5385$. (Dasselbe ohne Runden: $\sin\theta_\text{Luft} = \sqrt{1{,}50^2 - 1{,}40^2} = 0{,}5385$.)`,
        tex`Also $\theta_\text{Luft} = 32{,}6^\circ$. Alles, was steiler kommt, geht in den Mantel verloren.`,
      ),
    },
  },
  quantum: {
    "quantum-1": {
      problem: tex`Bestimme die Energie eines Photons grünen Lichts mit $500$ nm Wellenlänge, in Joule und in Elektronvolt. $h = 6{,}626\cdot 10^{-34}$ J s, $c = 2{,}998\cdot 10^{8}$ m/s, $1$ eV $= 1{,}602\cdot 10^{-19}$ J.`,
      hint: "Wellenlänge in Metern. Für Elektronvolt teilst du die Joule durch die Größe eines Elektronvolts.",
      answer: tex`$3{,}97\cdot 10^{-19}$ J, das sind $2{,}48$ eV`,
      solution: steps(
        tex`Photonenenergie: $E = \dfrac{hc}{\lambda} = \dfrac{6{,}626\cdot 10^{-34}\cdot 2{,}998\cdot 10^{8}}{500\cdot 10^{-9}}$.`,
        tex`Also $E = \dfrac{1{,}986\cdot 10^{-25}}{5{,}00\cdot 10^{-7}} = 3{,}97\cdot 10^{-19}$ J.`,
        tex`In Elektronvolt: $\dfrac{3{,}97\cdot 10^{-19}}{1{,}602\cdot 10^{-19}} = 2{,}48$ eV.`,
      ),
    },
    "quantum-2": {
      problem: tex`Bestimme die De-Broglie-Wellenlänge eines Elektrons mit $1{,}0\cdot 10^{6}$ m/s. $h = 6{,}626\cdot 10^{-34}$ J s, $m = 9{,}109\cdot 10^{-31}$ kg.`,
      hint: "Erst den Impuls, dann die Planck-Konstante durch den Impuls.",
      answer: tex`$7{,}27\cdot 10^{-10}$ m`,
      solution: steps(
        tex`Impuls: $p = mv = 9{,}109\cdot 10^{-31}\cdot 1{,}0\cdot 10^{6} = 9{,}109\cdot 10^{-25}$ kg m/s.`,
        tex`Wellenlänge: $\lambda = \dfrac{h}{p} = \dfrac{6{,}626\cdot 10^{-34}}{9{,}109\cdot 10^{-25}} = 7{,}27\cdot 10^{-10}$ m.`,
        tex`Ungefähr der Abstand der Atome in einem Kristall – deshalb werden Elektronen an Kristallen gebeugt.`,
      ),
    },
    "quantum-3": {
      problem: tex`Licht mit $400$ nm fällt auf Natrium, dessen Austrittsarbeit $2{,}28$ eV beträgt. Bestimme die maximale kinetische Energie der ausgelösten Elektronen und die Gegenspannung. $hc = 1{,}986\cdot 10^{-25}$ J m, $1$ eV $= 1{,}602\cdot 10^{-19}$ J.`,
      hint: "Rechne durchgehend in Elektronvolt – dann ist die Gegenspannung in Volt dieselbe Zahl wie die Energie in eV.",
      answer: tex`$0{,}82$ eV, und eine Gegenspannung von $0{,}82$ V`,
      solution: steps(
        tex`Photonenenergie: $E = \dfrac{1{,}986\cdot 10^{-25}}{400\cdot 10^{-9}} = 4{,}965\cdot 10^{-19}$ J $= 3{,}10$ eV.`,
        tex`Einstein-Gleichung: $E_\text{kin,max} = hf - W_\text{A} = 3{,}10 - 2{,}28 = 0{,}82$ eV.`,
        tex`Gegenspannung: $eU_\text{G} = E_\text{kin,max}$, für $0{,}82$ eV braucht es also $0{,}82$ V.`,
      ),
    },
    "quantum-4": {
      problem: tex`Ein Elektron im Wasserstoffatom fällt vom Niveau $n = 3$ auf $n = 2$. Bestimme die Energie des ausgesandten Photons und seine Wellenlänge. $E_n = -\dfrac{13{,}6\text{ eV}}{n^2}$, $hc = 1{,}986\cdot 10^{-25}$ J m, $1$ eV $= 1{,}602\cdot 10^{-19}$ J.`,
      hint: "Beide Energieniveaus bestimmen, Differenz bilden, dann die Energie in eine Wellenlänge umrechnen.",
      answer: tex`$1{,}89$ eV, Wellenlänge $656$ nm`,
      solution: steps(
        tex`Niveaus: $E_3 = -\dfrac{13{,}6}{9} = -1{,}511$ eV und $E_2 = -\dfrac{13{,}6}{4} = -3{,}400$ eV.`,
        tex`Photonenenergie: $E_3 - E_2 = -1{,}511 - (-3{,}400) = 1{,}889$ eV $= 3{,}026\cdot 10^{-19}$ J.`,
        tex`Wellenlänge: $\lambda = \dfrac{hc}{E} = \dfrac{1{,}986\cdot 10^{-25}}{3{,}026\cdot 10^{-19}} = 6{,}56\cdot 10^{-7}$ m $= 656$ nm.`,
        tex`Das ist die rote Linie im Wasserstoffspektrum.`,
      ),
    },
    "quantum-5": {
      problem: tex`Ultraviolettes Licht mit $250$ nm fällt auf ein unbekanntes Metall, die Gegenspannung beträgt $2{,}10$ V. Bestimme die Austrittsarbeit des Metalls und seine Grenzfrequenz. $hc = 1{,}986\cdot 10^{-25}$ J m, $h = 6{,}626\cdot 10^{-34}$ J s, $1$ eV $= 1{,}602\cdot 10^{-19}$ J.`,
      hint: "Die Gegenspannung verrät dir die maximale kinetische Energie. Photonenenergie minus das ist, was das Metall zurückbehalten hat.",
      answer: tex`Austrittsarbeit $2{,}86$ eV; Grenzfrequenz $6{,}91\cdot 10^{14}$ Hz`,
      solution: steps(
        tex`Photonenenergie: $E = \dfrac{1{,}986\cdot 10^{-25}}{250\cdot 10^{-9}} = 7{,}944\cdot 10^{-19}$ J $= 4{,}96$ eV.`,
        tex`Aus der Gegenspannung: $E_\text{kin,max} = 2{,}10$ eV.`,
        tex`Austrittsarbeit: $W_\text{A} = 4{,}96 - 2{,}10 = 2{,}86$ eV $= 4{,}58\cdot 10^{-19}$ J.`,
        tex`Grenzfrequenz: $f_\text{G} = \dfrac{W_\text{A}}{h} = \dfrac{4{,}58\cdot 10^{-19}}{6{,}626\cdot 10^{-34}} = 6{,}91\cdot 10^{14}$ Hz.`,
        tex`Plausibel? Diese Frequenz ist violettes Licht – rotes Licht löst aus diesem Metall also gar nichts aus.`,
      ),
    },
    "quantum-6": {
      problem: tex`Mit welcher Spannung müssen Elektronen aus der Ruhe beschleunigt werden, damit ihre De-Broglie-Wellenlänge $0{,}10$ nm beträgt – ungefähr richtig für Beugung am Kristall? $h = 6{,}626\cdot 10^{-34}$ J s, $m = 9{,}109\cdot 10^{-31}$ kg, $e = 1{,}602\cdot 10^{-19}$ C.`,
      hint: "Aus der Wellenlänge den Impuls, aus dem Impuls über E = p²/(2m) die kinetische Energie, daraus die Spannung.",
      answer: tex`$150$ V`,
      solution: steps(
        tex`Impuls: $p = \dfrac{h}{\lambda} = \dfrac{6{,}626\cdot 10^{-34}}{1{,}0\cdot 10^{-10}} = 6{,}626\cdot 10^{-24}$ kg m/s.`,
        tex`Kinetische Energie: $E_\text{kin} = \dfrac{p^2}{2m} = \dfrac{\left(6{,}626\cdot 10^{-24}\right)^2}{2\cdot 9{,}109\cdot 10^{-31}} = 2{,}410\cdot 10^{-17}$ J.`,
        tex`Spannung: $U = \dfrac{E_\text{kin}}{e} = \dfrac{2{,}410\cdot 10^{-17}}{1{,}602\cdot 10^{-19}} = 150$ V.`,
        tex`Eine ziemlich kleine Spannung – so haben Davisson und Germer zum ersten Mal Elektronenbeugung gesehen.`,
      ),
    },
  },
  nuclear: {
    "nuclear-1": {
      problem: tex`Iod-131 hat eine Halbwertszeit von $8$ Tagen. Welcher Anteil einer Probe ist nach $24$ Tagen noch übrig?`,
      hint: "Zähl erst die Halbwertszeiten.",
      answer: tex`$\tfrac{1}{8}$, also 12,5 %`,
      solution: steps(
        tex`Anzahl der Halbwertszeiten: $\dfrac{24}{8} = 3$.`,
        tex`Jede halbiert den Rest: $\left(\tfrac{1}{2}\right)^3 = \tfrac{1}{8}$.`,
        tex`Übrig ist also $\tfrac{1}{8}$, das sind 12,5 %.`,
      ),
    },
    "nuclear-2": {
      problem: tex`Radium-226 mit der Ordnungszahl $88$ zerfällt durch Alphazerfall. Bestimme Massenzahl und Ordnungszahl des Kerns, der dabei entsteht.`,
      hint: "Ein Alphateilchen ist ein Heliumkern: 4 Nukleonen, davon 2 Protonen.",
      answer: tex`Massenzahl $222$, Ordnungszahl $86$ (Radon)`,
      solution: steps(
        tex`Beim Alphazerfall gehen $4$ Nukleonen und $2$ Protonen weg.`,
        tex`Massenzahl: $226 - 4 = 222$. Ordnungszahl: $88 - 2 = 86$.`,
        tex`Element $86$ ist Radon.`,
      ),
    },
    "nuclear-3": {
      problem: tex`Eine radioaktive Probe hat eine Halbwertszeit von $30$ Minuten und anfangs eine Aktivität von $8000$ Bq. Wie groß ist ihre Aktivität nach $2$ Stunden, und wie viele unzerfallene Kerne waren es am Anfang?`,
      hint: "Für die Zahl der Kerne brauchst du die Zerfallskonstante – pro Sekunde, weil ein Becquerel ein Zerfall pro Sekunde ist.",
      answer: tex`$500$ Bq nach $2$ Stunden; $2{,}08\cdot 10^{7}$ Kerne am Anfang`,
      solution: steps(
        tex`Zwei Stunden sind $4$ Halbwertszeiten, die Aktivität ist also $8000\cdot\left(\tfrac{1}{2}\right)^4 = 500$ Bq.`,
        tex`Zerfallskonstante: $\lambda = \dfrac{\ln 2}{t_{1/2}} = \dfrac{0{,}6931}{1800} = 3{,}851\cdot 10^{-4}$ pro Sekunde.`,
        tex`Aus $A = \lambda N$: $N_0 = \dfrac{8000}{3{,}851\cdot 10^{-4}} = 2{,}08\cdot 10^{7}$ Kerne.`,
      ),
    },
    "nuclear-4": {
      problem: tex`Blei hat für eine bestimmte Gammastrahlung einen Absorptionskoeffizienten von $0{,}80$ pro cm. Welche Bleidicke halbiert die Intensität, und welche senkt sie auf 1 %?`,
      hint: "Setz I/I₀ auf den gewünschten Anteil und nimm auf beiden Seiten den natürlichen Logarithmus.",
      answer: tex`$0{,}87$ cm halbieren sie; $5{,}76$ cm senken sie auf 1 %`,
      solution: steps(
        tex`Aus $I = I_0e^{-\mu x}$: $x = \dfrac{\ln(I_0/I)}{\mu}$.`,
        tex`Halbieren: $x = \dfrac{\ln 2}{0{,}80} = \dfrac{0{,}6931}{0{,}80} = 0{,}87$ cm.`,
        tex`Auf 1 %: $x = \dfrac{\ln 100}{0{,}80} = \dfrac{4{,}605}{0{,}80} = 5{,}76$ cm.`,
        tex`Keine Dicke hält Gammastrahlung komplett ab – jede Schicht nimmt nur einen Anteil weg.`,
      ),
    },
    "nuclear-5": {
      problem: tex`Bestimme die Bindungsenergie eines Helium-4-Kerns, insgesamt und pro Nukleon. Massen: Proton $1{,}007276$ u, Neutron $1{,}008665$ u, Helium-4-Kern $4{,}001506$ u. $1$ u $= 931{,}5$ MeV/c².`,
      hint: "Addier die Massen der einzelnen Protonen und Neutronen und vergleich mit dem Kern. Die fehlende Masse ist die Bindungsenergie.",
      answer: tex`$28{,}3$ MeV insgesamt, $7{,}07$ MeV pro Nukleon`,
      solution: steps(
        tex`Helium-4 hat $2$ Protonen und $2$ Neutronen: $2\cdot 1{,}007276 + 2\cdot 1{,}008665 = 4{,}031882$ u.`,
        tex`Massendefekt: $\Delta m = 4{,}031882 - 4{,}001506 = 0{,}030376$ u.`,
        tex`Bindungsenergie: $E = 0{,}030376\cdot 931{,}5 = 28{,}295$ MeV, rund $28{,}3$ MeV.`,
        tex`Pro Nukleon: $\dfrac{28{,}295}{4} = 7{,}07$ MeV.`,
        tex`Für so einen leichten Kern ist das ungewöhnlich viel – deshalb kommen Alphateilchen als ein Stück aus schweren Kernen.`,
      ),
    },
    "nuclear-6": {
      problem: tex`Ein Stück Holz aus einer Ausgrabung zeigt 30 % der C-14-Aktivität von lebendem Holz. Die Halbwertszeit von C-14 ist $5730$ Jahre. Wie alt ist das Holz?`,
      hint: "Nimm das Zerfallsgesetz mit der Halbwertszeit im Exponenten und logarithmiere, um die Zeit rauszuholen.",
      answer: tex`Rund $9950$ Jahre`,
      solution: steps(
        tex`Die Aktivität fällt wie die Zahl der Kerne: $\dfrac{A}{A_0} = \left(\tfrac{1}{2}\right)^{t/5730} = 0{,}30$.`,
        tex`Logarithmieren: $\dfrac{t}{5730}\ln\tfrac{1}{2} = \ln 0{,}30$.`,
        tex`Also $t = 5730\cdot\dfrac{\ln 0{,}30}{\ln 0{,}5} = 5730\cdot\dfrac{-1{,}204}{-0{,}6931} = 5730\cdot 1{,}737$.`,
        tex`Das sind $t = 9950$ Jahre.`,
        tex`Plausibel? Eine Halbwertszeit ließe 50 % übrig, zwei ließen 25 %. $30$ % liegt näher an zwei, und $9950$ Jahre liegen näher an $11\,460$ als an $5730$.`,
      ),
    },
  },
  relativity: {
    "relativity-1": {
      problem: tex`Bestimme den Lorentzfaktor für etwas, das sich mit $0{,}60\,c$ bewegt.`,
      hint: "v/c ist 0,60, also ist v²/c² gleich 0,36.",
      answer: tex`$\gamma = 1{,}25$`,
      solution: steps(
        tex`Lorentzfaktor: $\gamma = \dfrac{1}{\sqrt{1 - v^2/c^2}} = \dfrac{1}{\sqrt{1 - 0{,}36}}$.`,
        tex`Also $\gamma = \dfrac{1}{\sqrt{0{,}64}} = \dfrac{1}{0{,}8} = 1{,}25$.`,
      ),
    },
    "relativity-2": {
      problem: tex`Bestimme die Ruheenergie von $1{,}0$ g Materie. $c = 2{,}998\cdot 10^{8}$ m/s.`,
      hint: "Masse in Kilogramm.",
      answer: tex`$8{,}99\cdot 10^{13}$ J`,
      solution: steps(
        tex`Masse: $1{,}0$ g $= 1{,}0\cdot 10^{-3}$ kg.`,
        tex`Ruheenergie: $E_0 = mc^2 = 1{,}0\cdot 10^{-3}\cdot\left(2{,}998\cdot 10^{8}\right)^2 = 8{,}99\cdot 10^{13}$ J.`,
        tex`Ungefähr so viel, wie ein großes Kraftwerk unter Volllast an einem ganzen Tag liefert.`,
      ),
    },
    "relativity-3": {
      problem: tex`Myonen leben in Ruhe im Mittel $2{,}2$ μs. Myonen, die hoch in der Atmosphäre entstehen, fliegen mit $0{,}98\,c$. Wie lange leben sie, vom Boden aus gemessen, und wie weit kommen sie in dieser Zeit im Mittel? $c = 2{,}998\cdot 10^{8}$ m/s.`,
      hint: "Die 2,2 μs sind die Eigenzeit, gemessen im Ruhesystem des Myons. Vom Boden aus ist sie um γ gedehnt.",
      answer: tex`$11{,}1$ μs, und $3{,}25$ km`,
      solution: steps(
        tex`Lorentzfaktor: $\gamma = \dfrac{1}{\sqrt{1 - 0{,}98^2}} = \dfrac{1}{\sqrt{0{,}0396}} = 5{,}025$.`,
        tex`Lebensdauer vom Boden aus: $\Delta t = \gamma\,\Delta t_0 = 5{,}025\cdot 2{,}2 = 11{,}06$ μs.`,
        tex`Strecke: $0{,}98\cdot 2{,}998\cdot 10^{8}\cdot 11{,}06\cdot 10^{-6} = 3250$ m, also $3{,}25$ km.`,
        tex`Ohne Zeitdilatation kämen sie nur rund $650$ m weit, und fast keins erreichte den Boden – tun sie aber.`,
      ),
    },
    "relativity-4": {
      problem: tex`Ein Raumschiff ist in Ruhe gemessen $100$ m lang. Wie lang misst es ein Beobachter, an dem es mit $0{,}80\,c$ vorbeifliegt?`,
      hint: "100 m ist die Eigenlänge. Bewegte Körper sind in Bewegungsrichtung kürzer.",
      answer: tex`$60$ m`,
      solution: steps(
        tex`Lorentzfaktor: $\gamma = \dfrac{1}{\sqrt{1 - 0{,}64}} = \dfrac{1}{0{,}6} = 1{,}667$.`,
        tex`Längenkontraktion: $L = \dfrac{L_0}{\gamma} = 100\cdot 0{,}6 = 60$ m.`,
      ),
    },
    "relativity-5": {
      problem: tex`Ein Elektron wird auf eine kinetische Energie von $1{,}00$ MeV beschleunigt. Seine Ruheenergie ist $0{,}511$ MeV. Bestimme seinen Lorentzfaktor, seine Geschwindigkeit als Bruchteil von $c$ und seinen Impuls in MeV/c.`,
      hint: tex`Die kinetische Energie ist $(\gamma - 1)mc^2$, daraus folgt γ direkt. Für den Impuls nimmst du die Gesamtenergie in $E^2 = (pc)^2 + (mc^2)^2$.`,
      answer: tex`$\gamma = 2{,}96$, Geschwindigkeit $0{,}941\,c$, Impuls $1{,}42$ MeV/c`,
      solution: steps(
        tex`Aus $E_\text{kin} = (\gamma - 1)mc^2$: $\gamma = 1 + \dfrac{1{,}00}{0{,}511} = 2{,}957$.`,
        tex`Geschwindigkeit: $\dfrac{v}{c} = \sqrt{1 - \dfrac{1}{\gamma^2}} = \sqrt{1 - 0{,}1144} = 0{,}941$.`,
        tex`Gesamtenergie: $E = \gamma mc^2 = 2{,}957\cdot 0{,}511 = 1{,}511$ MeV.`,
        tex`Impuls: $pc = \sqrt{1{,}511^2 - 0{,}511^2} = \sqrt{2{,}283 - 0{,}261} = 1{,}42$ MeV, also $p = 1{,}42$ MeV/c.`,
        tex`Die klassische Formel hätte $v = \sqrt{2E_\text{kin}/m}$ geliefert, fast $2c$ – unmöglich, und genau darum geht's.`,
      ),
    },
    "relativity-6": {
      problem: tex`Ein Raumschiff fliegt mit $0{,}95\,c$ zu einem Stern, der von der Erde aus gemessen $20$ Lichtjahre entfernt ist. Wie lange dauert die Reise nach Erdzeit, und wie lange nach der Uhr im Schiff? Wie weit ist der Stern, im Schiff gemessen, entfernt?`,
      hint: "Uhren und Strecken der Erde sind der einfache Teil. Fürs Schiff schrumpfst du entweder die Zeit oder die Strecke – beides muss zusammenpassen.",
      answer: tex`$21{,}1$ Jahre nach Erdzeit, $6{,}57$ Jahre nach Schiffszeit; im Schiff gemessen $6{,}24$ Lichtjahre`,
      solution: steps(
        tex`Erdzeit: $\dfrac{20\ \text{Lj}}{0{,}95\,c} = 21{,}05$ Jahre.`,
        tex`Lorentzfaktor: $\gamma = \dfrac{1}{\sqrt{1 - 0{,}9025}} = \dfrac{1}{\sqrt{0{,}0975}} = 3{,}203$.`,
        tex`Die Schiffsuhr ruht im Schiff, sie misst also die Eigenzeit: $\dfrac{21{,}05}{3{,}203} = 6{,}57$ Jahre.`,
        tex`Im Schiff ist die Strecke verkürzt: $\dfrac{20}{3{,}203} = 6{,}24$ Lichtjahre.`,
        tex`Probe, ob beide Sichtweisen zusammenpassen: $6{,}244$ Lichtjahre mit $0{,}95\,c$ dauern $\dfrac{6{,}244}{0{,}95} = 6{,}57$ Jahre.`,
      ),
    },
  },
};
