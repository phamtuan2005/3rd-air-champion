import type { SheetTranslation } from "../types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
// Where German schools use different symbols (U for voltage, D for the spring
// constant, v₀ for the initial velocity, g and b for the lens equation), the
// German entry overrides the LaTeX so the sheet matches the student's textbook.
const tex = String.raw;

export const PHYSICS_DE: SheetTranslation = {
  kinematics: {
    name: "Bewegung (Kinematik)",
    description: "Geschwindigkeit, Beschleunigung, Bewegungsgleichungen und Würfe.",
    formulas: {
      "Average velocity": { name: "Durchschnittsgeschwindigkeit" },
      Acceleration: { name: "Beschleunigung" },
      "Equations of constant acceleration": {
        name: "Gleichmäßig beschleunigte Bewegung",
        latex: tex`v = v_0 + at \qquad s = v_0 t + \tfrac{1}{2}at^2 \qquad v^2 = v_0^2 + 2as \qquad s = \tfrac{1}{2}(v_0 + v)\,t`,
        symbols: tex`$v_0$ Anfangsgeschwindigkeit, $v$ Endgeschwindigkeit (m/s), $a$ Beschleunigung (m/s²), $s$ Weg (m), $t$ Zeit (s)`,
        note: "Nur bei konstanter Beschleunigung. Leg eine positive Richtung fest und bleib dabei: Beim Wurf nach oben ist a = −g.",
      },
      "Projectile components": {
        name: "Schiefer Wurf in Komponenten",
        latex: tex`x = v_0\cos\theta\; t \qquad y = v_0\sin\theta\; t - \tfrac{1}{2}gt^2`,
        note: "Horizontale und vertikale Bewegung sind unabhängig; nur die Zeit verbindet sie. Ohne Luftwiderstand.",
      },
      "Range on level ground": {
        name: "Wurfweite auf ebenem Boden",
        latex: tex`s_\text{W} = \frac{v_0^2 \sin 2\theta}{g}`,
        note: tex`Am größten bei $\theta = 45^\circ$.`,
      },
      "Maximum height": { name: "Maximale Wurfhöhe", latex: tex`h = \frac{v_0^2 \sin^2\theta}{2g}` },
    },
  },
  forces: {
    name: "Kräfte und Impuls",
    description: "Newtonsche Gesetze, Gewichtskraft, Reibung, Federn, Impuls, Druck und Drehmomente.",
    formulas: {
      "Newton's second law": {
        name: "Zweites Newtonsches Gesetz",
        symbols: tex`$F$ resultierende Kraft (N), $m$ Masse (kg), $a$ Beschleunigung (m/s²)`,
      },
      Weight: {
        name: "Gewichtskraft",
        latex: tex`F_\text{G} = mg`,
        symbols: tex`$g = 9{,}81\ \text{N/kg}$ nahe der Erdoberfläche`,
      },
      Friction: {
        name: "Reibungskraft",
        latex: tex`F_\text{R} \le \mu\,F_\text{N}`,
        symbols: tex`$\mu = \mu_\text{H}$ Haftreibungszahl, $F_\text{N}$ Normalkraft`,
        note: tex`Gleichheit gilt genau an der Grenze zum Rutschen. Sobald der Körper gleitet, ist $F_\text{R} = \mu_\text{G}\,F_\text{N}$ mit $\mu_\text{G} < \mu_\text{H}$.`,
      },
      "Hooke's law": {
        name: "Hookesches Gesetz",
        latex: tex`F = D\,s`,
        symbols: tex`$D$ Federkonstante (N/m), $s$ Auslenkung (m). Englische Bücher schreiben $F = kx$.`,
        note: "Nur bis zur Proportionalitätsgrenze.",
      },
      Momentum: { name: "Impuls" },
      Impulse: { name: "Kraftstoß", latex: tex`F\,\Delta t = \Delta p = m v - m v_0` },
      "Conservation of momentum": {
        name: "Impulserhaltung",
        note: "Gilt immer in einem abgeschlossenen System. Die kinetische Energie bleibt nur beim elastischen Stoß erhalten.",
      },
      Density: { name: "Dichte" },
      Pressure: { name: "Druck", symbols: tex`1 Pa = 1 N/m²` },
      "Pressure in a fluid": { name: "Schweredruck in Flüssigkeiten" },
      "Upthrust (Archimedes)": { name: "Auftrieb (Archimedes)", latex: tex`F_\text{A} = \rho_\text{Fl}\,V_\text{verdrängt}\,g` },
      "Moment of a force": { name: "Drehmoment", symbols: tex`$d$ senkrechter Abstand der Wirkungslinie vom Drehpunkt` },
      Equilibrium: { name: "Gleichgewicht" },
    },
  },
  energy: {
    name: "Arbeit, Energie und Leistung",
    description: "Arbeit, kinetische und potentielle Energie, Leistung und Wirkungsgrad.",
    formulas: {
      "Work done": { name: "Arbeit", symbols: tex`$\theta$ Winkel zwischen Kraft und Weg` },
      "Kinetic energy": { name: "Kinetische Energie", latex: tex`E_\text{kin} = \tfrac{1}{2}mv^2` },
      "Gravitational potential energy": {
        name: "Potentielle Energie (Lageenergie)",
        latex: tex`\Delta E_\text{pot} = mg\,\Delta h`,
        note: tex`Nur nahe der Erdoberfläche, wo $g$ konstant ist.`,
      },
      "Elastic potential energy": { name: "Spannenergie", latex: tex`E_\text{Spann} = \tfrac{1}{2}D s^2` },
      Power: { name: "Leistung" },
      Efficiency: {
        name: "Wirkungsgrad",
        latex: tex`\eta = \frac{\text{nutzbare Energie}}{\text{zugeführte Energie}} = \frac{P_\text{ab}}{P_\text{zu}}`,
      },
      "Conservation of energy (no friction)": { name: "Energieerhaltung (ohne Reibung)" },
    },
  },
  "circular-gravitation": {
    name: "Kreisbewegung und Gravitation",
    description: "Winkelgeschwindigkeit, Zentripetalkraft, Gravitationsgesetz und Umlaufbahnen.",
    formulas: {
      "Angular speed": { name: "Winkelgeschwindigkeit" },
      "Centripetal acceleration": { name: "Zentripetalbeschleunigung" },
      "Centripetal force": {
        name: "Zentripetalkraft",
        note: "Keine zusätzliche Kraft: Sie ist die Resultierende der wirklichen Kräfte (Seilkraft, Gravitation, Reibung), die zum Mittelpunkt zeigt.",
      },
      "Newton's law of gravitation": { name: "Gravitationsgesetz", symbols: tex`$r$ Abstand der Massenmittelpunkte` },
      "Gravitational field strength": {
        name: "Gravitationsfeldstärke",
        symbols: tex`$M$ Masse des Zentralkörpers (Planet, Stern), $r$ Abstand von seinem Mittelpunkt`,
      },
      "Gravitational potential energy (far from Earth)": {
        name: "Potentielle Energie im Gravitationsfeld",
        latex: tex`E_\text{pot} = -\frac{GMm}{r}`,
        symbols: tex`$M$ Masse des Zentralkörpers, $m$ Masse des Körpers, $r$ Abstand vom Mittelpunkt`,
        note: tex`Gilt überall außerhalb des Zentralkörpers, nicht nur weit weg. Im Unendlichen ist sie null, also ist sie immer negativ.`,
      },
      "Orbital speed": { name: "Bahngeschwindigkeit", symbols: tex`$M$ Masse des Zentralkörpers, $r$ Bahnradius` },
      "Escape velocity": { name: "Fluchtgeschwindigkeit", symbols: tex`$M$ Masse des Zentralkörpers, $r$ Abstand von seinem Mittelpunkt` },
      "Kepler's third law": { name: "Drittes Keplersches Gesetz", symbols: tex`$M$ Masse des Zentralkörpers, $r$ Bahnradius` },
    },
  },
  "oscillations-waves": {
    name: "Schwingungen und Wellen",
    description: "Harmonische Schwingung, Ausbreitungsgeschwindigkeit, Interferenz, stehende Wellen und Doppler-Effekt.",
    formulas: {
      "Period and frequency": { name: "Periodendauer und Frequenz" },
      "Simple harmonic motion": {
        name: "Harmonische Schwingung",
        latex: tex`a = -\omega^2 y \qquad y = \hat y\sin(\omega t + \varphi)`,
        symbols: tex`$\hat y$ Amplitude, $\varphi$ Phase bei $t = 0$`,
      },
      "Maximum speed and acceleration": {
        name: "Maximale Geschwindigkeit und Beschleunigung",
        latex: tex`v_\text{max} = \hat y\,\omega \qquad a_\text{max} = \hat y\,\omega^2`,
      },
      "Mass on a spring": { name: "Federpendel", latex: tex`T = 2\pi\sqrt{\frac{m}{D}}` },
      "Simple pendulum": { name: "Fadenpendel", note: tex`Nur für kleine Auslenkungen (unter etwa $10^\circ$).` },
      "Energy of an oscillator": {
        name: "Energie einer Schwingung",
        latex: tex`E = \tfrac{1}{2}D\hat y^2 = \tfrac{1}{2}m\omega^2 \hat y^2`,
      },
      "Wave equation": { name: "Grundgleichung der Wellen", symbols: tex`$c$ Ausbreitungsgeschwindigkeit, $\lambda$ Wellenlänge` },
      "Wave on a string": { name: "Welle auf einer Saite", symbols: tex`$F$ Spannkraft, $\mu$ Masse pro Länge (kg/m)` },
      "Standing waves": {
        name: "Stehende Wellen",
        latex: tex`L = n\,\frac{\lambda}{2} \ \ \text{(Saite, offene Pfeife)} \qquad L = (2n - 1)\,\frac{\lambda}{4} \ \ \text{(einseitig geschlossene Pfeife)}`,
        symbols: tex`$n = 1, 2, 3, \ldots$`,
      },
      "Double slit and grating maxima": {
        name: "Maxima am Doppelspalt und Gitter",
        symbols: tex`$d$ Spaltabstand (Gitterkonstante), $n$ Ordnung des Maximums. Bei $N$ Spalten pro Meter ist $d = 1/N$.`,
      },
      "Fringe spacing": {
        name: "Abstand benachbarter Maxima",
        symbols: tex`$L$ Abstand zwischen Spalt und Schirm`,
        note: tex`Nur für kleine Winkel, wenn $L \gg d$.`,
      },
      "Single slit minima": { name: "Minima am Einzelspalt", symbols: tex`$b$ Spaltbreite` },
      "Doppler effect (sound)": {
        name: "Doppler-Effekt (Schall)",
        latex: tex`f' = f\,\frac{c + v_\text{B}}{c - v_\text{Q}}`,
        symbols: tex`$v_\text{B}$ Geschwindigkeit des Beobachters, $v_\text{Q}$ der Quelle, jeweils positiv bei Bewegung aufeinander zu`,
      },
      "Sound intensity level": { name: "Schallpegel", symbols: tex`$I_0 = 10^{-12}\ \text{W/m}^2$` },
    },
  },
  thermal: {
    name: "Wärmelehre",
    description: "Erwärmen, Aggregatzustände, ideale Gase, Hauptsätze der Thermodynamik und Wärmestrahlung.",
    formulas: {
      "Kelvin and Celsius": {
        name: "Kelvin und Grad Celsius",
        latex: tex`T/\text{K} = \vartheta/{}^\circ\text{C} + 273.15`,
        symbols: tex`$\vartheta$ Celsius-Temperatur, $T$ absolute Temperatur`,
        note: "In den Gasgesetzen immer Kelvin verwenden.",
      },
      "Specific heat capacity": {
        name: "Spezifische Wärmekapazität",
        symbols: tex`$c$ spezifische Wärmekapazität (J/(kg·K)); Wasser: $4180$`,
      },
      "Specific latent heat": {
        name: "Spezifische Umwandlungswärme",
        note: "Während der Zustandsänderung bleibt die Temperatur konstant.",
      },
      "Ideal gas law": {
        name: "Zustandsgleichung idealer Gase",
        symbols: tex`$n$ Stoffmenge (mol), $N$ Teilchenzahl, $R$ Gaskonstante, $k$ Boltzmann-Konstante`,
      },
      "Combined gas law": { name: "Allgemeine Gasgleichung", note: "Für eine feste Gasmenge." },
      "Kinetic theory": { name: "Kinetische Gastheorie" },
      "Mean kinetic energy of a particle": { name: "Mittlere kinetische Energie eines Teilchens" },
      "First law of thermodynamics": {
        name: "Erster Hauptsatz der Thermodynamik",
        symbols: tex`$Q$ dem Gas zugeführte Wärme, $W$ am Gas verrichtete Arbeit`,
        note: tex`Manche Kurse schreiben $\Delta U = Q - W$, dann ist $W$ die vom Gas verrichtete Arbeit. Gleiche Physik, anderes Vorzeichen.`,
      },
      "Work done by a gas at constant pressure": { name: "Volumenarbeit bei konstantem Druck" },
      "Maximum (Carnot) efficiency": { name: "Maximaler Wirkungsgrad (Carnot)" },
      "Stefan–Boltzmann law": {
        name: "Stefan-Boltzmann-Gesetz",
        note: tex`Für einen schwarzen Körper. Eine echte Oberfläche strahlt nur das $\varepsilon$-Fache ab, $P = \varepsilon\sigma A T^4$, mit dem Emissionsgrad $0 \le \varepsilon \le 1$. $T$ in Kelvin.`,
      },
      "Wien's displacement law": { name: "Wiensches Verschiebungsgesetz" },
    },
  },
  electricity: {
    name: "Stromkreise",
    description: "Ladung, Stromstärke, Spannung, Widerstand und Leistung. Spannung heißt hier U, wie in deutschen Schulbüchern; englische Bücher schreiben V.",
    formulas: {
      Current: { name: "Stromstärke" },
      "Voltage (potential difference)": { name: "Spannung", latex: tex`U = \frac{W}{Q}` },
      "Resistance (Ohm's law)": {
        name: "Widerstand (Ohmsches Gesetz)",
        latex: tex`R = \frac{U}{I}`,
        note: tex`Das Ohmsche Gesetz im engeren Sinn sagt: $R$ ist konstant. Das gilt für Metalle bei konstanter Temperatur, nicht für Glühlampen oder Dioden.`,
      },
      "Electrical power": { name: "Elektrische Leistung", latex: tex`P = UI = I^2R = \frac{U^2}{R}` },
      "Electrical energy": { name: "Elektrische Energie", latex: tex`E = UIt`, symbols: tex`1 kWh = $3{,}6 \cdot 10^6$ J` },
      Resistivity: {
        name: "Spezifischer Widerstand",
        symbols: tex`$\rho$ spezifischer Widerstand (Ω·m), $l$ Länge, $A$ Querschnittsfläche`,
      },
      "Resistors in series": { name: "Reihenschaltung von Widerständen" },
      "Resistors in parallel": { name: "Parallelschaltung von Widerständen" },
      "Kirchhoff's laws": {
        name: "Kirchhoffsche Regeln",
        latex: tex`\sum I_\text{zu} = \sum I_\text{ab} \qquad \sum U_0 = \sum IR \ \text{in jeder Masche}`,
      },
      "EMF and internal resistance": {
        name: "Quellenspannung und Innenwiderstand",
        latex: tex`U_0 = I(R + R_\text{i}) \qquad U_\text{Kl} = U_0 - IR_\text{i}`,
      },
      "Potential divider": { name: "Spannungsteiler", latex: tex`U_\text{aus} = U_\text{ein}\,\frac{R_2}{R_1 + R_2}` },
      "Alternating current: r.m.s. values": {
        name: "Wechselstrom: Effektivwerte",
        latex: tex`U_\text{eff} = \frac{\hat U}{\sqrt 2} \qquad I_\text{eff} = \frac{\hat I}{\sqrt 2}`,
        note: "Nur für sinusförmigen Wechselstrom.",
      },
    },
  },
  fields: {
    name: "Elektrische und magnetische Felder",
    description: "Coulombsches Gesetz, Kondensatoren, Kräfte auf Ladungen und Ströme, elektromagnetische Induktion.",
    formulas: {
      "Coulomb's law": { name: "Coulombsches Gesetz" },
      "Electric field strength": {
        name: "Elektrische Feldstärke",
        latex: tex`E = \frac{F}{q} \qquad E = \frac{Q}{4\pi\varepsilon_0 r^2}\ \text{(Punktladung)}`,
        symbols: tex`$q$ kleine Probeladung, auf die die Kraft wirkt, $Q$ felderzeugende Ladung`,
      },
      "Uniform field between plates": { name: "Homogenes Feld im Plattenkondensator", latex: tex`E = \frac{U}{d}` },
      "Electric potential of a point charge": {
        name: "Elektrisches Potential einer Punktladung",
        latex: tex`\varphi = \frac{Q}{4\pi\varepsilon_0 r}`,
      },
      "Energy gained by a charge": {
        name: "Energie einer beschleunigten Ladung",
        latex: tex`\Delta E = qU \qquad \tfrac{1}{2}mv^2 = qU`,
        note: tex`Aus der Ruhe; $1\ \text{eV} = 1{,}602 \cdot 10^{-19}$ J.`,
      },
      Capacitance: { name: "Kapazität", latex: tex`C = \frac{Q}{U}` },
      "Parallel-plate capacitor": { name: "Plattenkondensator" },
      "Energy stored in a capacitor": {
        name: "Energie im Kondensator",
        latex: tex`E = \tfrac{1}{2}QU = \tfrac{1}{2}CU^2 = \frac{Q^2}{2C}`,
      },
      "Capacitors in parallel and in series": {
        name: "Parallel- und Reihenschaltung von Kondensatoren",
        note: "Genau umgekehrt wie bei Widerständen.",
      },
      "Charging and discharging": {
        name: "Laden und Entladen",
        latex: tex`Q = Q_0\,e^{-t/RC}\ \text{(Entladen)} \qquad U = U_0\left(1 - e^{-t/RC}\right)\ \text{(Laden)}`,
        symbols: tex`$\tau = RC$ Zeitkonstante`,
      },
      "Force on a current in a magnetic field": {
        name: "Kraft auf einen stromdurchflossenen Leiter",
        symbols: tex`$l$ Länge des Leiters im Feld, $\theta$ Winkel zwischen Leiter und $B$`,
      },
      "Force on a moving charge": { name: "Lorentzkraft", symbols: tex`$\theta$ Winkel zwischen $v$ und $B$` },
      "Radius of a charged particle's path": { name: "Bahnradius eines geladenen Teilchens" },
      "Field of a long straight wire": { name: "Magnetfeld eines langen geraden Leiters" },
      "Field inside a solenoid": { name: "Magnetfeld in einer langen Spule" },
      "Magnetic flux": { name: "Magnetischer Fluss", symbols: tex`$\theta$ Winkel zwischen $B$ und der Flächennormalen, nicht der Fläche selbst` },
      "Faraday's and Lenz's law": {
        name: "Induktionsgesetz und Lenzsche Regel",
        latex: tex`U_\text{ind} = -N\,\frac{\Delta\Phi}{\Delta t}`,
        note: "Das Minuszeichen ist die Lenzsche Regel: Der Induktionsstrom wirkt seiner Ursache entgegen.",
      },
      "Ideal transformer": {
        name: "Idealer Transformator",
        latex: tex`\frac{U_\text{s}}{U_\text{p}} = \frac{N_\text{s}}{N_\text{p}} = \frac{I_\text{p}}{I_\text{s}}`,
      },
    },
  },
  optics: {
    name: "Optik",
    description: "Brechung, Totalreflexion und dünne Linsen.",
    formulas: {
      "Refractive index": { name: "Brechzahl" },
      "Snell's law": { name: "Brechungsgesetz (Snellius)", note: "Winkel werden zum Lot gemessen, nicht zur Oberfläche." },
      "Critical angle": {
        name: "Grenzwinkel der Totalreflexion",
        latex: tex`\sin\theta_\text{g} = \frac{n_2}{n_1}`,
        note: tex`Nur beim Übergang ins optisch dünnere Medium, $n_1 > n_2$.`,
      },
      "Thin lens equation": {
        name: "Linsengleichung",
        latex: tex`\frac{1}{f} = \frac{1}{g} + \frac{1}{b}`,
        symbols: tex`$g$ Gegenstandsweite, $b$ Bildweite, $f$ Brennweite. Englische Bücher schreiben $u$ und $v$.`,
        note: "Reelle Bilder haben eine positive Bildweite, virtuelle eine negative.",
      },
      Magnification: { name: "Abbildungsmaßstab", latex: tex`\frac{B}{G} = \frac{b}{g}` },
      "Power of a lens": {
        name: "Brechkraft",
        latex: tex`D = \frac{1}{f}`,
        symbols: tex`$f$ in Metern ergibt $D$ in Dioptrien (dpt)`,
      },
    },
  },
  quantum: {
    name: "Quanten- und Atomphysik",
    description: "Photonen, Photoeffekt, Materiewellen und Energieniveaus.",
    formulas: {
      "Photon energy": { name: "Energie eines Photons" },
      "Photoelectric effect": {
        name: "Photoeffekt",
        latex: tex`hf = W_\text{A} + E_\text{kin,max}`,
        symbols: tex`$W_\text{A}$ Austrittsarbeit (in englischen Büchern $\phi$)`,
        note: "Helleres Licht löst mehr Elektronen aus, nicht schnellere: Nur die Frequenz bestimmt die maximale Energie.",
      },
      "Threshold frequency": { name: "Grenzfrequenz", latex: tex`f_\text{G} = \frac{W_\text{A}}{h}` },
      "Stopping voltage": { name: "Gegenspannung", latex: tex`eU_\text{G} = E_\text{kin,max}` },
      "de Broglie wavelength": { name: "De-Broglie-Wellenlänge" },
      "Photon momentum": { name: "Impuls eines Photons" },
      "Transition between energy levels": { name: "Übergang zwischen Energieniveaus" },
      "Hydrogen energy levels": { name: "Energieniveaus des Wasserstoffatoms" },
      "Hydrogen spectral lines": {
        name: "Spektrallinien des Wasserstoffs",
        symbols: tex`$R_\text{H} = 1{,}097 \cdot 10^{7}\ \text{m}^{-1}$, $n_2 > n_1$`,
      },
      "Heisenberg uncertainty principle": { name: "Heisenbergsche Unschärferelation" },
    },
  },
  nuclear: {
    name: "Kernphysik",
    description: "Radioaktiver Zerfall, Halbwertszeit, Absorption und Bindungsenergie.",
    formulas: {
      "Alpha decay": { name: "Alphazerfall" },
      "Beta-minus decay": { name: "Beta-minus-Zerfall" },
      "Decay law": { name: "Zerfallsgesetz", symbols: tex`$\lambda$ Zerfallskonstante (1/s)` },
      Activity: { name: "Aktivität", symbols: tex`1 Bq = 1 Zerfall pro Sekunde` },
      "Half-life": { name: "Halbwertszeit" },
      "Absorption of radiation": { name: "Absorption von Strahlung", symbols: tex`$\mu$ Schwächungskoeffizient, $x$ Dicke` },
      "Mass defect": { name: "Massendefekt", latex: tex`\Delta m = Z m_\text{p} + (A - Z)\,m_\text{n} - m_\text{Kern}` },
      "Mass–energy equivalence": {
        name: "Äquivalenz von Masse und Energie",
        symbols: tex`$1\ \text{u} \approx 931{,}5\ \text{MeV}/c^2$`,
      },
    },
  },
  relativity: {
    name: "Spezielle Relativitätstheorie",
    description: "Lorentzfaktor, Zeitdilatation, Längenkontraktion und relativistische Energie.",
    formulas: {
      "Lorentz factor": { name: "Lorentzfaktor" },
      "Time dilation": { name: "Zeitdilatation", symbols: tex`$\Delta t_0$ Eigenzeit, gemessen im Ruhesystem der Uhr` },
      "Length contraction": { name: "Längenkontraktion", symbols: tex`$L_0$ Eigenlänge, gemessen im Ruhesystem des Körpers` },
      "Rest energy": { name: "Ruheenergie" },
      "Total and kinetic energy": {
        name: "Gesamtenergie und kinetische Energie",
        latex: tex`E = \gamma mc^2 \qquad E_\text{kin} = (\gamma - 1)\,mc^2`,
      },
      "Energy and momentum": { name: "Energie-Impuls-Beziehung" },
    },
  },
  constants: {
    name: "Konstanten",
    description: "Auf vier geltende Ziffern gerundet, genug für Schule und erstes Studienjahr.",
    formulas: {
      "Speed of light in vacuum": { name: "Lichtgeschwindigkeit im Vakuum" },
      "Gravitational constant": { name: "Gravitationskonstante" },
      "Acceleration of free fall": { name: "Fallbeschleunigung", note: "Normwert an der Erdoberfläche." },
      "Planck constant": { name: "Plancksches Wirkungsquantum" },
      "Elementary charge": { name: "Elementarladung" },
      "Electron mass": { name: "Elektronenmasse" },
      "Proton mass": { name: "Protonenmasse" },
      "Neutron mass": { name: "Neutronenmasse" },
      "Atomic mass unit": { name: "Atomare Masseneinheit" },
      "Permittivity of free space": { name: "Elektrische Feldkonstante" },
      "Permeability of free space": { name: "Magnetische Feldkonstante" },
      "Boltzmann constant": { name: "Boltzmann-Konstante" },
      "Avogadro constant": { name: "Avogadro-Konstante" },
      "Molar gas constant": { name: "Universelle Gaskonstante" },
      "Stefan–Boltzmann constant": { name: "Stefan-Boltzmann-Konstante" },
    },
  },
};
