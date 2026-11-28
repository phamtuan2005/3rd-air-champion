import type { PracticeTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
const tex = String.raw;
const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n\n");

// The German engineering set, keyed by problem id. Numbers are written the
// German way by hand, and every answer has to give the same values as the
// English — practice.test.ts compares them.
//
// Symbols follow the German engineering formula sheet, which keeps the
// international ones here: mu for dynamic viscosity (not eta, which some German
// textbooks use), nu for kinematic, k for thermal conductivity, gamma for the
// adiabatic index. So nothing in this set needs a symbol override, unlike the
// physics set with its U and D.
export const ENGINEERING_PRACTICE_DE: PracticeTranslation = {
  units: {
    "units-1": {
      problem: tex`Eine Prozessleitung fördert $18$ t/h einer Flüssigkeit bei einem Überdruck von $2{,}5$ bar. Gib den Massenstrom in kg/s und den Druck in Pa an.`,
      hint: "Eine Tonne sind 10³ kg, eine Stunde 3600 s. Beim Druck: ein bar ist genau 10⁵ Pa.",
      answer: tex`$\dot m = 5$ kg/s, $p = 2{,}5 \times 10^{5}$ Pa`,
      solution: steps(
        tex`Masse: $18$ t $= 18 \times 10^{3}$ kg.`,
        tex`Zeit: $1$ h $= 3600$ s.`,
        tex`Also $\dot m = \dfrac{18 \times 10^{3}}{3600} = 5$ kg/s.`,
        tex`Druck: $2{,}5$ bar $\times\ 10^{5}$ Pa/bar $= 2{,}5 \times 10^{5}$ Pa.`,
        "Das ist ein Überdruck, also das, was ein Manometer an der Leitung anzeigt. Sobald ein Gasgesetz ins Spiel kommt, brauchst du stattdessen den Absolutdruck.",
      ),
    },
    "units-2": {
      problem: tex`Ein Rohr in einem Wärmeübertrager hat einen Querschnitt von $314$ mm², und durch ihn sollen $240$ L/min laufen. Rechne beides in SI-Basiseinheiten um.`,
      hint: "Ein Vorsatz an einer quadrierten Einheit wird mitquadriert – 1 mm² ist nicht 10⁻³ m². Ein Liter ist 10⁻³ m³.",
      answer: tex`$A = 3{,}14 \times 10^{-4}$ m², $\dot V = 4{,}0 \times 10^{-3}$ m³/s`,
      solution: steps(
        tex`$1$ mm $= 10^{-3}$ m, also $1$ mm² $= \left(10^{-3}\right)^{2}$ m² $= 10^{-6}$ m².`,
        tex`Querschnitt: $314 \times 10^{-6} = 3{,}14 \times 10^{-4}$ m².`,
        tex`Volumen: $240$ L $= 240 \times 10^{-3}$ m³ $= 0{,}24$ m³.`,
        tex`Pro Sekunde: $\dfrac{0{,}24}{60} = 4{,}0 \times 10^{-3}$ m³/s.`,
        "Das Mitquadrieren ist die Stelle, an der es schiefgeht: Vergisst du es hier, schreibst du 314 mm² als 0,314 m² – eine tausendmal zu große Fläche.",
      ),
    },
    "units-3": {
      problem: tex`Zeig über die Dimensionen, dass die Reynolds-Zahl $\mathrm{Re} = \dfrac{\rho v d}{\mu}$ einheitenlos ist. Die dynamische Viskosität $\mu$ wird in Pa·s gemessen.`,
      hint: "Schreib jede Größe in M, L und T. Bei der Viskosität zerlegst du das Pascal erst in Basiseinheiten.",
      answer: tex`Alles kürzt sich weg: $[\mathrm{Re}] = M^{0}L^{0}T^{0} = 1$`,
      solution: steps(
        tex`Dichte: $[\rho] = M\,L^{-3}$. Geschwindigkeit: $[v] = L\,T^{-1}$. Durchmesser: $[d] = L$.`,
        tex`Viskosität: Pa·s $=$ N/m²·s, und N $=$ kg·m/s², also Pa·s $=$ kg/(m·s), das heißt $[\mu] = M\,L^{-1}T^{-1}$.`,
        tex`Zähler: $[\rho v d] = M\,L^{-3} \cdot L\,T^{-1} \cdot L = M\,L^{-1}T^{-1}$.`,
        tex`Teilen: $\dfrac{M\,L^{-1}T^{-1}}{M\,L^{-1}T^{-1}} = 1$.`,
        "Genau deshalb kommt bei einer Reynolds-Zahl immer dieselbe Zahl heraus, egal wer sie ausrechnet – solange alle vier Größen aus einem einheitlichen Einheitensystem kommen.",
      ),
    },
    "units-4": {
      problem: tex`Eine Umwälzpumpe nimmt $7{,}5$ kW auf und läuft durchgehend. Wie viel Energie braucht sie an einem Tag – in kWh und in MJ?`,
      hint: "kWh sind einfach Kilowatt mal Stunden. Eine kWh sind 3,6 × 10⁶ J.",
      answer: tex`$180$ kWh, das sind $648$ MJ`,
      solution: steps(
        tex`Energie $=$ Leistung $\times$ Zeit $= 7{,}5 \times 24 = 180$ kWh.`,
        tex`In Joule: $180 \times 3{,}6 \times 10^{6} = 6{,}48 \times 10^{8}$ J.`,
        tex`Und $6{,}48 \times 10^{8}$ J $= 648$ MJ.`,
        "Kurz gegenchecken lohnt sich in beide Richtungen: Ein Megajoule ist wenig gegen einen ganzen Tag Pumpenbetrieb, eine dreistellige Zahl in MJ passt also.",
      ),
    },
    "units-5": {
      problem: tex`Bei langsamer Rohrströmung soll der Druckverlust pro Meter nur von Viskosität, mittlerer Geschwindigkeit und Innendurchmesser abhängen: $\dfrac{\Delta p}{L} = k\,\mu^{a} v^{b} d^{c}$, mit $k$ als reiner Zahl. Bestimme $a$, $b$ und $c$ über die Dimensionen.`,
      hint: "Schreib alles in M, L und T und vergleich dann die Potenzen von M, von T und zuletzt von L. Über M bekommst du sofort einen Exponenten.",
      answer: tex`$a = 1$, $b = 1$, $c = -2$, der Druckverlust pro Meter ist also proportional zu $\mu v / d^{2}$`,
      solution: steps(
        tex`Linke Seite: $[\Delta p] = M\,L^{-1}T^{-2}$, also $\left[\Delta p / L\right] = M\,L^{-2}T^{-2}$.`,
        tex`Rechte Seite: $[\mu]^{a}[v]^{b}[d]^{c} = \left(M\,L^{-1}T^{-1}\right)^{a}\left(L\,T^{-1}\right)^{b}L^{c} = M^{a}\,L^{-a+b+c}\,T^{-a-b}$.`,
        tex`Potenzen von $M$: $a = 1$.`,
        tex`Potenzen von $T$: $-a-b = -2$, mit $a = 1$ also $b = 1$.`,
        tex`Potenzen von $L$: $-a+b+c = -2$, also $-1+1+c = -2$ und damit $c = -2$.`,
        tex`Gegenprobe mit der Formelsammlung: Hagen-Poiseuille umgestellt ist $\Delta p / L = 32\,\mu v / d^{2}$ – dieselbe Form, und die reine Zahl $k$ entpuppt sich als $32$.`,
        "Das k kann dir die Dimensionsanalyse nicht liefern – das kann keine Methode, die nur mit Einheiten arbeitet. Was du geschenkt bekommst, ist die Form der Formel, und die reicht, um eine falsch erinnerte zu entlarven.",
      ),
    },
    "units-6": {
      problem: tex`Ein Reaktor wird mit $288$ kg/h Methanol gefahren, molare Masse $32{,}0$ g/mol. Bestimme den Stoffmengenstrom in mol/s. Welchen Volumenstrom hätte dieser Strom verdampft als ideales Gas bei $1{,}5$ bar absolut und $350$ K? $R = 8{,}314$ J/(mol·K).`,
      hint: "Rechne erst auf Gramm pro Sekunde um, bevor du durch die molare Masse teilst. Beim Gas stellst du pV = nRT um und setzt auf beide Seiten einen Punkt.",
      answer: tex`$\dot n = 2{,}5$ mol/s und $\dot V = 4{,}85 \times 10^{-2}$ m³/s, also rund $48{,}5$ L/s`,
      solution: steps(
        tex`Massenstrom: $\dfrac{288 \times 10^{3}}{3600} = 80$ g/s.`,
        tex`Stoffmengenstrom: $\dot n = \dfrac{80}{32{,}0} = 2{,}5$ mol/s.`,
        tex`Das Gasgesetz gilt genauso als Strom: $p\dot V = \dot n R T$.`,
        tex`Also $\dot V = \dfrac{\dot n R T}{p} = \dfrac{2{,}5 \times 8{,}314 \times 350}{1{,}5 \times 10^{5}}$.`,
        tex`Zähler: $2{,}5 \times 8{,}314 \times 350 = 7274{,}75$. Geteilt durch $1{,}5 \times 10^{5}$: $\dot V = 4{,}85 \times 10^{-2}$ m³/s.`,
        "Im Gasgesetz immer der Absolutdruck. Wären die 1,5 bar ein Überdruck, läge der Absolutdruck bei rund 2,5 bar und der echte Volumenstrom bei nur drei Fünfteln davon: 2,91 × 10⁻² m³/s.",
      ),
    },
  },
  fluids: {
    "fluids-1": {
      problem: tex`Ein belüfteter Lagertank enthält eine Flüssigkeit der Dichte $1200$ kg/m³, Füllhöhe $4{,}0$ m. Der Luftdruck beträgt $101{,}3$ kPa. Bestimme Über- und Absolutdruck am Bodenauslass. $g = 9{,}81$ m/s².`,
      hint: "Der Überdruck ist der ρgh-Anteil allein. Beim Absolutdruck kommt die Luft dazu, die auf die Oberfläche drückt.",
      answer: tex`Überdruck $47{,}1$ kPa, Absolutdruck $148{,}4$ kPa`,
      solution: steps(
        tex`Überdruck: $\rho g h = 1200 \times 9{,}81 \times 4{,}0 = 47088$ Pa.`,
        tex`Das sind $47{,}1$ kPa.`,
        tex`Absolut: $101{,}3 + 47{,}1 = 148{,}4$ kPa.`,
        "Der Tank ist belüftet, an der Oberfläche herrscht also wirklich Luftdruck. Schließt du ihn und setzt den Gasraum unter Druck, ändert sich nur der p₀-Term – der ρgh-Anteil bleibt, wie er ist.",
      ),
    },
    "fluids-2": {
      problem: tex`Eine Leitung mit $50$ mm Innendurchmesser führt $4{,}0$ L/s. Bestimme die mittlere Strömungsgeschwindigkeit. Die Leitung verengt sich anschließend auf $25$ mm – wie schnell strömt es dort?`,
      hint: "Geschwindigkeit ist Volumenstrom durch Querschnitt. Halber Durchmesser heißt nicht halbe Fläche.",
      answer: tex`$v_1 = 2{,}04$ m/s und $v_2 = 8{,}15$ m/s`,
      solution: steps(
        tex`Querschnitt der $50$-mm-Leitung: $A_1 = \pi r^{2} = \pi \left(0{,}025\right)^{2} = 1{,}963 \times 10^{-3}$ m².`,
        tex`Volumenstrom: $4{,}0$ L/s $= 4{,}0 \times 10^{-3}$ m³/s.`,
        tex`Also $v_1 = \dfrac{4{,}0 \times 10^{-3}}{1{,}963 \times 10^{-3}} = 2{,}04$ m/s.`,
        tex`Halber Durchmesser heißt Viertelfläche, und die Kontinuitätsgleichung $A_1 v_1 = A_2 v_2$ vervierfacht dann die Geschwindigkeit.`,
        tex`Also $v_2 = 4 \times 2{,}037 = 8{,}15$ m/s.`,
        "Viermal so schnell bei halbem Durchmesser – das ist die Zahl zum Mitnehmen: Rohrauslegung reagiert viel empfindlicher, als man denkt.",
      ),
    },
    "fluids-3": {
      problem: tex`Wasser strömt mit $2{,}0$ m/s durch eine Leitung mit $50$ mm Innendurchmesser. Nimm $\rho = 1000$ kg/m³ und $\mu = 1{,}0 \times 10^{-3}$ Pa·s. Bestimme die Reynolds-Zahl und sag, ob die Strömung laminar oder turbulent ist. Unterhalb welcher Geschwindigkeit wäre sie laminar?`,
      hint: "Re = ρvd/μ mit d als Innendurchmesser. Die Formelsammlung setzt die Grenze im Rohr bei etwa 2300 an.",
      answer: tex`$\mathrm{Re} = 1{,}0 \times 10^{5}$, also turbulent; laminar wäre sie erst unterhalb von etwa $0{,}046$ m/s`,
      solution: steps(
        tex`$\mathrm{Re} = \dfrac{\rho v d}{\mu} = \dfrac{1000 \times 2{,}0 \times 0{,}050}{1{,}0 \times 10^{-3}}$.`,
        tex`Zähler: $1000 \times 2{,}0 \times 0{,}050 = 100$. Also $\mathrm{Re} = \dfrac{100}{1{,}0 \times 10^{-3}} = 1{,}0 \times 10^{5}$.`,
        tex`Deutlich über $4000$, die Strömung ist also turbulent.`,
        tex`Für laminar setzt du $\mathrm{Re} = 2300$ und löst nach der Geschwindigkeit auf: $v = \dfrac{2300\,\mu}{\rho d} = \dfrac{2300 \times 1{,}0 \times 10^{-3}}{1000 \times 0{,}050}$.`,
        tex`Also $v = \dfrac{2{,}3}{50} = 0{,}046$ m/s.`,
        "Deshalb ist eine echte Wasserleitung praktisch nie laminar: 46 mm/s sind ein Schleichen. Laminar bleiben die zähen Flüssigkeiten.",
      ),
    },
    "fluids-4": {
      problem: tex`Dasselbe Wasser läuft mit $2{,}0$ m/s durch $120$ m Rohr mit $50$ mm Innendurchmesser, Rohrreibungszahl $f = 0{,}020$ (Darcy). Bestimme die Verlusthöhe und den Druckverlust, den die Pumpe aufbringen muss. $g = 9{,}81$ m/s².`,
      hint: "Die Verlusthöhe kommt in Metern Flüssigkeitssäule heraus. Aus Metern machst du mit ρgh Pascal.",
      answer: tex`$h_\text{f} = 9{,}79$ m, ein Druckverlust von rund $96$ kPa`,
      solution: steps(
        tex`$h_\text{f} = f\,\dfrac{L}{d}\,\dfrac{v^{2}}{2g} = 0{,}020 \times \dfrac{120}{0{,}050} \times \dfrac{2{,}0^{2}}{2 \times 9{,}81}$.`,
        tex`Länge durch Durchmesser: $\dfrac{120}{0{,}050} = 2400$.`,
        tex`Geschwindigkeitshöhe: $\dfrac{4{,}0}{19{,}62} = 0{,}2039$ m.`,
        tex`Also $h_\text{f} = 0{,}020 \times 2400 \times 0{,}2039 = 9{,}79$ m.`,
        tex`Als Druck: $\Delta p = \rho g h_\text{f} = 1000 \times 9{,}81 \times 9{,}79 \approx 96$ kPa.`,
        "Schau vorher nach, für welche Reibungszahl dein Diagramm gezeichnet ist. Die Fanning-Zahl ist viermal kleiner, und in dieser Formel würde sie dein Ergebnis klammheimlich vierteln.",
      ),
    },
    "fluids-5": {
      problem: tex`Ein Venturirohr verengt eine Leitung von $100$ mm auf $50$ mm Halsdurchmesser. Die Flüssigkeit hat $\rho = 1000$ kg/m³, gemessen wird eine Druckdifferenz von $18$ kPa zwischen Leitung und Hals. Bestimme den Volumenstrom. Nimm das Venturirohr als reibungsfrei und waagerecht an.`,
      hint: "Bernoulli zwischen den beiden Stellen, und mit der Kontinuitätsgleichung wirst du eine der Geschwindigkeiten los. Waagerecht heißt: die ρgz-Terme fallen weg.",
      answer: tex`$v_2 = 6{,}20$ m/s, also $\dot V = 1{,}22 \times 10^{-2}$ m³/s, rund $12{,}2$ L/s`,
      solution: steps(
        tex`Querschnitte: $A_1 = \pi\left(0{,}050\right)^{2} = 7{,}854 \times 10^{-3}$ m², $A_2 = \pi\left(0{,}025\right)^{2} = 1{,}963 \times 10^{-3}$ m². Der Hals ist ein Viertel der Leitung.`,
        tex`Bernoulli waagerecht: $p_1 + \tfrac{1}{2}\rho v_1^{2} = p_2 + \tfrac{1}{2}\rho v_2^{2}$, also $\Delta p = \tfrac{1}{2}\rho\left(v_2^{2} - v_1^{2}\right)$.`,
        tex`Kontinuität: $v_1 = \dfrac{A_2}{A_1}v_2 = 0{,}25\,v_2$, damit $v_1^{2} = 0{,}0625\,v_2^{2}$.`,
        tex`Einsetzen: $\Delta p = \tfrac{1}{2}\rho v_2^{2}\left(1 - 0{,}0625\right) = \tfrac{1}{2}\rho v_2^{2} \times 0{,}9375$.`,
        tex`Umstellen: $v_2^{2} = \dfrac{2 \times 18000}{1000 \times 0{,}9375} = \dfrac{36000}{937{,}5} = 38{,}4$, also $v_2 = 6{,}20$ m/s.`,
        tex`Volumenstrom: $\dot V = A_2 v_2 = 1{,}963 \times 10^{-3} \times 6{,}20 = 1{,}22 \times 10^{-2}$ m³/s.`,
        "Würdest du den v₁-Term einfach weglassen statt einzusetzen, kämst du auf 6,00 m/s – rund 3 % zu wenig. Bei einem Messgerät, das jahrelang abgelesen wird, mittelt sich so ein Fehler nie heraus.",
      ),
    },
    "fluids-6": {
      problem: tex`Eine zähe Flüssigkeit mit $\mu = 0{,}80$ Pa·s und $\rho = 1260$ kg/m³ wird durch ein $15$ m langes Rohr mit $20$ mm Innendurchmesser gedrückt, Druckdifferenz $60$ kPa. Bestimme Volumenstrom und mittlere Geschwindigkeit – und prüf dann nach, ob die Formel überhaupt die richtige war.`,
      hint: "Die Formel mit der vierten Potenz gilt nur laminar, die Prüfung am Schluss ist also eine Reynolds-Zahl. Rechne sie aus und schau.",
      answer: tex`$\dot V = 1{,}96 \times 10^{-5}$ m³/s, mittlere Geschwindigkeit $0{,}0625$ m/s, und $\mathrm{Re} = 1{,}97$ – wirklich laminar`,
      solution: steps(
        tex`$\dot V = \dfrac{\pi\,\Delta p\,d^{4}}{128\,\mu\,L} = \dfrac{\pi \times 60000 \times \left(0{,}020\right)^{4}}{128 \times 0{,}80 \times 15}$.`,
        tex`Zähler: $\left(0{,}020\right)^{4} = 1{,}6 \times 10^{-7}$, und $\pi \times 60000 \times 1{,}6 \times 10^{-7} = 0{,}03016$.`,
        tex`Nenner: $128 \times 0{,}80 \times 15 = 1536$. Also $\dot V = \dfrac{0{,}03016}{1536} = 1{,}96 \times 10^{-5}$ m³/s.`,
        tex`Querschnitt: $A = \pi\left(0{,}010\right)^{2} = 3{,}142 \times 10^{-4}$ m², also $v = \dfrac{1{,}96 \times 10^{-5}}{3{,}142 \times 10^{-4}} = 0{,}0625$ m/s.`,
        tex`Probe: $\mathrm{Re} = \dfrac{\rho v d}{\mu} = \dfrac{1260 \times 0{,}0625 \times 0{,}020}{0{,}80} = 1{,}97$.`,
        tex`Weit unter $2300$, die Strömung ist also laminar und die Formel mit der vierten Potenz war die richtige Wahl.`,
        "Mach diese Probe immer zum Schluss. Die Formel spuckt eine überzeugend aussehende Zahl aus, egal ob die Strömung laminar ist, und der Rechnung selbst siehst du nie an, wann sie aufgehört hat zu gelten.",
      ),
    },
  },
  thermodynamics: {
    "thermodynamics-1": {
      problem: tex`Ein Erhitzer bringt $2{,}0$ kg/s Wasser von $20$ °C auf $80$ °C. Nimm $c = 4180$ J/(kg·K). Welche Leistung braucht er?`,
      hint: "Q = mcΔT funktioniert genauso als Strom: Setz einen Punkt auf die Masse, dann steht er auch auf der Wärme.",
      answer: tex`$\dot Q = 5{,}02 \times 10^{5}$ W, also rund $502$ kW`,
      solution: steps(
        tex`Temperaturhub: $80 - 20 = 60$ K. Eine Temperaturdifferenz ist in °C dieselbe Zahl wie in K, hier ist also nichts umzurechnen.`,
        tex`$\dot Q = \dot m\,c\,\Delta T = 2{,}0 \times 4180 \times 60$.`,
        tex`Also $\dot Q = 501600$ W $= 5{,}02 \times 10^{5}$ W, rund $502$ kW.`,
        "Nur eine Differenz darf in Celsius bleiben. Sobald eine Temperatur allein auftaucht – im Gasgesetz, im Carnot-Wirkungsgrad, im Strahlungsterm –, muss sie in Kelvin stehen.",
      ),
    },
    "thermodynamics-2": {
      problem: tex`Ein Behälter mit $0{,}50$ m³ enthält Stickstoff bei $3{,}0$ bar Überdruck und $27$ °C. Der Luftdruck beträgt $1{,}0$ bar. Wie viel Mol sind drin? $R = 8{,}314$ J/(mol·K).`,
      hint: "Das Gasgesetz will Absolutdruck und Kelvin. Beide gegebenen Zahlen musst du also erst geradeziehen.",
      answer: tex`$n = 80{,}2$ mol`,
      solution: steps(
        tex`Absolutdruck: $3{,}0 + 1{,}0 = 4{,}0$ bar $= 4{,}0 \times 10^{5}$ Pa.`,
        tex`Temperatur: $27 + 273 = 300$ K.`,
        tex`$n = \dfrac{pV}{RT} = \dfrac{4{,}0 \times 10^{5} \times 0{,}50}{8{,}314 \times 300}$.`,
        tex`Zähler: $2{,}0 \times 10^{5}$. Nenner: $2494$. Also $n = 80{,}2$ mol.`,
        "Mit dem Überdruck zu rechnen würde ein Viertel des Inhalts verschlucken, und mit Celsius statt Kelvin käme das Elffache heraus. Zieh beides zuerst gerade.",
      ),
    },
    "thermodynamics-3": {
      problem: tex`Ein Verdampfer nimmt $1{,}5$ kg Wasser von $90$ °C und macht daraus vollständig Dampf von $100$ °C. Nimm $c = 4180$ J/(kg·K) und eine spezifische Verdampfungswärme von $2{,}26 \times 10^{6}$ J/kg. Wie viel Wärme braucht das?`,
      hint: "Zwei Etappen, und sie brauchen verschiedene Formeln. Aufheizen ist mcΔT, das Verdampfen läuft bei fester Temperatur und ist mL.",
      answer: tex`$62{,}7$ kJ zum Aufheizen, $3{,}39$ MJ zum Verdampfen, zusammen $3{,}45$ MJ`,
      solution: steps(
        tex`Aufheizen von $90$ °C auf $100$ °C: $Q = mc\Delta T = 1{,}5 \times 4180 \times 10 = 62700$ J, also $62{,}7$ kJ.`,
        tex`Verdampfen bei $100$ °C: $Q = mL = 1{,}5 \times 2{,}26 \times 10^{6} = 3{,}39 \times 10^{6}$ J, also $3{,}39$ MJ.`,
        tex`Zusammen: $62{,}7$ kJ $+\ 3{,}39$ MJ $= 3{,}45$ MJ.`,
        "Schau dir die Aufteilung an: Das Verdampfen kostet über fünfzigmal so viel wie das Hinbringen. Dieses Verhältnis ist der Grund, warum die Energierechnung einer Anlage an den Verdampfern hängt und nicht an den Erhitzern.",
      ),
    },
    "thermodynamics-4": {
      problem: tex`Eine Behälterwand mit $12$ m² Fläche besteht aus $6$ mm Stahl ($k = 45$ W/(m·K)) mit $40$ mm Dämmung darauf ($k = 0{,}040$ W/(m·K)). Innen sind $150$ °C, außen $30$ °C. Bestimme den Wärmeverlust.`,
      hint: "Zwei Schichten in Reihe – ihre Wärmewiderstände addierst du wie Widerstände in einer Reihenschaltung.",
      answer: tex`$\dot Q = 1{,}44$ kW, und praktisch der ganze Widerstand steckt in der Dämmung`,
      solution: steps(
        tex`Stahl: $R = \dfrac{d}{kA} = \dfrac{0{,}006}{45 \times 12} = 1{,}11 \times 10^{-5}$ K/W.`,
        tex`Dämmung: $R = \dfrac{0{,}040}{0{,}040 \times 12} = 0{,}0833$ K/W.`,
        tex`In Reihe: $\sum R = 0{,}0833$ K/W – der Stahl steuert etwa ein Zehntausendstel bei und verschwindet in der Rundung.`,
        tex`Temperaturdifferenz: $150 - 30 = 120$ K.`,
        tex`$\dot Q = \dfrac{\Delta T}{\sum R} = \dfrac{120}{0{,}0833} = 1440$ W, also $1{,}44$ kW.`,
        "Der Stahl leitet tausendmal besser und ist ein Siebtel so dick – er könnte genauso gut nicht da sein. Gut zu wissen, bevor du einen Nachmittag in eine Schichtwandrechnung steckst, die der Dämmungsterm ohnehin entscheidet.",
      ),
    },
    "thermodynamics-5": {
      problem: tex`Ein Wärmeübertrager kühlt $3{,}0$ kg/s einer Prozessflüssigkeit ($c = 2500$ J/(kg·K)) von $120$ °C auf $45$ °C. Das Kühlwasser tritt mit $15$ °C ein und mit $35$ °C aus, $c = 4180$ J/(kg·K). Bestimme die Leistung und den nötigen Kühlwasserstrom.`,
      hint: "Die Wärme, die der Prozessstrom abgibt, nimmt das Wasser auf. Rechne die Leistung auf der Seite aus, die du vollständig kennst.",
      answer: tex`Leistung $562{,}5$ kW, Kühlwasser $6{,}73$ kg/s`,
      solution: steps(
        tex`Die Prozessseite ist vollständig gegeben, also fängst du dort an. Ihr Temperaturabfall ist $120 - 45 = 75$ K.`,
        tex`$\dot Q = \dot m\,c\,\Delta T = 3{,}0 \times 2500 \times 75 = 562500$ W, also $562{,}5$ kW.`,
        tex`Ohne Verluste an die Umgebung nimmt das Wasser alles davon auf, über einen Hub von $35 - 15 = 20$ K.`,
        tex`$\dot m_\text{Wasser} = \dfrac{\dot Q}{c\,\Delta T} = \dfrac{562500}{4180 \times 20}$.`,
        tex`Nenner: $83600$. Also $\dot m_\text{Wasser} = 6{,}73$ kg/s.`,
        "Was das Ergebnis dir nicht sagt: ob sich ein Übertrager dieser Größe überhaupt bauen lässt. Die Energiebilanz legt die Leistung fest, die Fläche hängt aber von den Temperaturdifferenzen entlang des Apparats ab – und das ist das Nächste, was du kennenlernst.",
      ),
    },
    "thermodynamics-6": {
      problem: tex`Luft in einem geschlossenen Zylinder wird mit einem Kolben adiabat von $1{,}0$ bar und $293$ K auf $6{,}0$ bar verdichtet. Nimm $\gamma = 1{,}40$ und $c_v = 718$ J/(kg·K). Bestimme die Endtemperatur und die am Gas verrichtete Arbeit pro Kilogramm.`,
      hint: "Kombinier pVᵞ = konstant mit dem Gasgesetz, dann bekommst du eine Beziehung zwischen p und T. Adiabat heißt: keine Wärme über die Systemgrenze, vom ersten Hauptsatz bleiben also nur zwei Terme.",
      answer: tex`$T_2 = 489$ K, also rund $216$ °C, und es gehen $141$ kJ/kg Arbeit hinein`,
      solution: steps(
        tex`Mit konstantem $pV^{\gamma}$ und $pV \propto T$ fällt beim Eliminieren von $V$ heraus: $\dfrac{T_2}{T_1} = \left(\dfrac{p_2}{p_1}\right)^{\left(\gamma - 1\right)/\gamma}$.`,
        tex`Der Exponent: $\dfrac{1{,}40 - 1}{1{,}40} = 0{,}2857$.`,
        tex`Druckverhältnis: $\dfrac{6{,}0}{1{,}0} = 6$, und $6^{0{,}2857} = 1{,}668$.`,
        tex`Also $T_2 = 293 \times 1{,}668 = 489$ K, das sind rund $216$ °C.`,
        tex`Adiabat heißt $Q = 0$, aus dem ersten Hauptsatz $\Delta U = Q - W$ wird also $\Delta U = -W$: Die innere Energie steigt genau um die am Gas verrichtete Arbeit.`,
        tex`Pro Kilogramm: $\Delta u = c_v\,\Delta T = 718 \times \left(489 - 293\right) = 718 \times 196 \approx 141$ kJ/kg.`,
        tex`Den Temperaturanstieg vergisst man beim Auslegen gern: Einmal von 1 auf 6 bar verdichtet, ist die Luft über 200 °C heiß – deshalb werden echte Verdichter mehrstufig gebaut, mit einem Kühler dazwischen. Ein durchströmter Verdichter bräuchte übrigens mehr Arbeit als dieser geschlossene Zylinder, nämlich $c_p\,\Delta T \approx 197$ kJ/kg, weil er das Gas auch noch hinein- und hinausschieben muss.`,
      ),
    },
  },
};
