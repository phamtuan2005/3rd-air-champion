import type { PracticeTopic } from "./types.js";

// See maths.ts for why String.raw, why steps() and why never a dollar sign
// before a brace.
const tex = String.raw;
const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n\n");

// Hand-written and worked through, like the other three sets.
//
// These problems are deliberately chemical-engineering shaped: process streams,
// tanks, pipe runs, exchangers and compressors, rather than the bridges and
// gearboxes a mechanical set would use. The formula sheet is shared with the
// rest of engineering, so nothing here needs a formula the sheet does not have
// — the point of the slant is the situation, not extra theory.
//
// Three topics of the eleven, chosen because they are where a chemical
// engineer's first year actually is: units and dimensions, fluid mechanics,
// and thermodynamics with heat transfer. The other eight sheet topics have no
// problems yet, which practiceSet() handles by leaving them out.
//
// Constants match the formula sheet, so a student checking against it gets the
// same numbers: g = 9.81 m/s², R = 8.314 J mol⁻¹ K⁻¹. Units sit outside the
// $...$ where they can, because practice.test.ts compares the numbers in each
// answer across the two languages and a unit inside the maths would add digits.
export const ENGINEERING_PRACTICE: PracticeTopic[] = [
  {
    id: "units",
    problems: [
      {
        id: "units-1",
        difficulty: "foundation",
        problem: tex`A process line carries $18$ t/h of a liquid at a gauge pressure of $2.5$ bar. Give the mass flow in kg/s and the pressure in Pa.`,
        hint: "A tonne is 10³ kg and an hour is 3600 s. For the pressure, one bar is exactly 10⁵ Pa.",
        answer: tex`$\dot m = 5$ kg/s, $p = 2.5 \times 10^{5}$ Pa`,
        solution: steps(
          tex`Mass: $18$ t $= 18 \times 10^{3}$ kg.`,
          tex`Time: $1$ h $= 3600$ s.`,
          tex`So $\dot m = \dfrac{18 \times 10^{3}}{3600} = 5$ kg/s.`,
          tex`Pressure: $2.5$ bar $\times\ 10^{5}$ Pa/bar $= 2.5 \times 10^{5}$ Pa.`,
          "This is a gauge pressure, so it is what a gauge on the line reads. Anything with a gas law in it would need the absolute pressure instead.",
        ),
      },
      {
        id: "units-2",
        difficulty: "foundation",
        problem: tex`A heat exchanger tube has a bore cross-section of $314$ mm², and the duty calls for $240$ L/min through it. Convert both to SI base units.`,
        hint: "A prefix on a squared unit gets squared as well — 1 mm² is not 10⁻³ m². A litre is 10⁻³ m³.",
        answer: tex`$A = 3.14 \times 10^{-4}$ m², $\dot V = 4.0 \times 10^{-3}$ m³/s`,
        solution: steps(
          tex`$1$ mm $= 10^{-3}$ m, so $1$ mm² $= \left(10^{-3}\right)^{2}$ m² $= 10^{-6}$ m².`,
          tex`Area: $314 \times 10^{-6} = 3.14 \times 10^{-4}$ m².`,
          tex`Volume: $240$ L $= 240 \times 10^{-3}$ m³ $= 0.24$ m³.`,
          tex`Per second: $\dfrac{0.24}{60} = 4.0 \times 10^{-3}$ m³/s.`,
          "Squaring the prefix is the slip worth watching for: forget it here and you'd write 314 mm² as 0.314 m², an area a thousand times too big.",
        ),
      },
      {
        id: "units-3",
        difficulty: "standard",
        problem: tex`Show from its dimensions that the Reynolds number $\mathrm{Re} = \dfrac{\rho v d}{\mu}$ has no units. Dynamic viscosity $\mu$ is measured in Pa s.`,
        hint: "Write each quantity in M, L and T. For the viscosity, unpick the pascal into base units first.",
        answer: tex`Every dimension cancels: $[\mathrm{Re}] = M^{0}L^{0}T^{0} = 1$`,
        solution: steps(
          tex`Density: $[\rho] = M\,L^{-3}$. Velocity: $[v] = L\,T^{-1}$. Diameter: $[d] = L$.`,
          tex`Viscosity: Pa s $=$ N m⁻² s, and N $=$ kg m s⁻², so Pa s $=$ kg m⁻¹ s⁻¹, giving $[\mu] = M\,L^{-1}T^{-1}$.`,
          tex`Top: $[\rho v d] = M\,L^{-3} \cdot L\,T^{-1} \cdot L = M\,L^{-1}T^{-1}$.`,
          tex`Divide: $\dfrac{M\,L^{-1}T^{-1}}{M\,L^{-1}T^{-1}} = 1$.`,
          "That is why a Reynolds number is the same figure whoever works it out — as long as all four quantities are in one consistent set of units.",
        ),
      },
      {
        id: "units-4",
        difficulty: "standard",
        problem: tex`A circulation pump draws $7.5$ kW and runs continuously. How much energy does it use in a day, in kWh and in MJ?`,
        hint: "kWh is just kilowatts times hours. One kWh is 3.6 × 10⁶ J.",
        answer: tex`$180$ kWh, which is $648$ MJ`,
        solution: steps(
          tex`Energy $=$ power $\times$ time $= 7.5 \times 24 = 180$ kWh.`,
          tex`In joules: $180 \times 3.6 \times 10^{6} = 6.48 \times 10^{8}$ J.`,
          tex`And $6.48 \times 10^{8}$ J $= 648$ MJ.`,
          "Worth a sanity check either way round: a megajoule is a small unit next to a day of pumping, so a three-figure answer in MJ is about right.",
        ),
      },
      {
        id: "units-5",
        difficulty: "advanced",
        problem: tex`For slow flow along a pipe, the pressure drop per metre is thought to depend only on the viscosity, the mean velocity and the bore: $\dfrac{\Delta p}{L} = k\,\mu^{a} v^{b} d^{c}$, with $k$ a pure number. Find $a$, $b$ and $c$ by dimensions.`,
        hint: "Put every quantity into M, L and T, then match the powers of M, of T and of L in turn. Matching M first pins one exponent immediately.",
        answer: tex`$a = 1$, $b = 1$, $c = -2$, so the pressure drop per metre goes as $\mu v / d^{2}$`,
        solution: steps(
          tex`Left side: $[\Delta p] = M\,L^{-1}T^{-2}$, so $\left[\Delta p / L\right] = M\,L^{-2}T^{-2}$.`,
          tex`Right side: $[\mu]^{a}[v]^{b}[d]^{c} = \left(M\,L^{-1}T^{-1}\right)^{a}\left(L\,T^{-1}\right)^{b}L^{c} = M^{a}\,L^{-a+b+c}\,T^{-a-b}$.`,
          tex`Powers of $M$: $a = 1$.`,
          tex`Powers of $T$: $-a-b = -2$, and with $a = 1$ that gives $b = 1$.`,
          tex`Powers of $L$: $-a+b+c = -2$, so $-1+1+c = -2$ and $c = -2$.`,
          tex`Check it against the sheet: Hagen-Poiseuille rearranged is $\Delta p / L = 32\,\mu v / d^{2}$, the same shape, with the pure number $k$ turning out to be $32$.`,
          "Dimensions cannot hand you k — no method based on units ever can. What they do give you for free is the shape of the formula, and that is enough to catch a misremembered one.",
        ),
      },
      {
        id: "units-6",
        difficulty: "advanced",
        problem: tex`A reactor is fed $288$ kg/h of methanol, molar mass $32.0$ g/mol. Find the molar flow in mol/s. If that stream were vaporised and fed as an ideal gas at $1.5$ bar (absolute) and $350$ K, what volume flow would it have? Use $R = 8.314$ J mol⁻¹ K⁻¹.`,
        hint: "Get to grams per second before dividing by the molar mass. For the gas, rearrange pV = nRT into a rate by putting a dot on both the amount and the volume.",
        answer: tex`$\dot n = 2.5$ mol/s and $\dot V = 4.85 \times 10^{-2}$ m³/s, about $48.5$ L/s`,
        solution: steps(
          tex`Mass flow: $\dfrac{288 \times 10^{3}}{3600} = 80$ g/s.`,
          tex`Molar flow: $\dot n = \dfrac{80}{32.0} = 2.5$ mol/s.`,
          tex`The gas law holds just as well as a rate: $p\dot V = \dot n R T$.`,
          tex`So $\dot V = \dfrac{\dot n R T}{p} = \dfrac{2.5 \times 8.314 \times 350}{1.5 \times 10^{5}}$.`,
          tex`Top: $2.5 \times 8.314 \times 350 = 7274.75$. Divide by $1.5 \times 10^{5}$: $\dot V = 4.85 \times 10^{-2}$ m³/s.`,
          "Absolute pressure in the gas law, always. If that 1.5 bar were a gauge reading, the absolute pressure would be about 2.5 bar and the real volume flow only three-fifths of this one: 2.91 × 10⁻² m³/s.",
        ),
      },
    ],
  },
  {
    id: "fluids",
    problems: [
      {
        id: "fluids-1",
        difficulty: "foundation",
        problem: tex`A vented storage tank holds a liquid of density $1200$ kg/m³ to a depth of $4.0$ m. Atmospheric pressure is $101.3$ kPa. Find the gauge and the absolute pressure at the bottom outlet. Use $g = 9.81$ m/s².`,
        hint: "Gauge pressure is the ρgh part on its own. Absolute adds the atmosphere pressing on the surface.",
        answer: tex`Gauge $47.1$ kPa, absolute $148.4$ kPa`,
        solution: steps(
          tex`Gauge: $\rho g h = 1200 \times 9.81 \times 4.0 = 47088$ Pa.`,
          tex`That is $47.1$ kPa.`,
          tex`Absolute: $101.3 + 47.1 = 148.4$ kPa.`,
          "The tank is vented, so the surface really is at atmospheric. Seal it and pressurise the headspace and only the p₀ term changes — the ρgh part does not care.",
        ),
      },
      {
        id: "fluids-2",
        difficulty: "foundation",
        problem: tex`A line of $50$ mm bore carries $4.0$ L/s. Find the mean velocity. The line then steps down to $25$ mm bore — what is the velocity there?`,
        hint: "Velocity is volume flow over cross-sectional area. Halving the diameter does not halve the area.",
        answer: tex`$v_1 = 2.04$ m/s and $v_2 = 8.15$ m/s`,
        solution: steps(
          tex`Area of the $50$ mm line: $A_1 = \pi r^{2} = \pi \left(0.025\right)^{2} = 1.963 \times 10^{-3}$ m².`,
          tex`Flow: $4.0$ L/s $= 4.0 \times 10^{-3}$ m³/s.`,
          tex`So $v_1 = \dfrac{4.0 \times 10^{-3}}{1.963 \times 10^{-3}} = 2.04$ m/s.`,
          tex`Halving the diameter quarters the area, and continuity $A_1 v_1 = A_2 v_2$ then multiplies the velocity by four.`,
          tex`So $v_2 = 4 \times 2.037 = 8.15$ m/s.`,
          "Velocity going up by four for a diameter going down by two is the thing to carry away: pipe sizing is far more sensitive than it looks.",
        ),
      },
      {
        id: "fluids-3",
        difficulty: "standard",
        problem: tex`Water flows at $2.0$ m/s along a $50$ mm bore line. Take $\rho = 1000$ kg/m³ and $\mu = 1.0 \times 10^{-3}$ Pa s. Find the Reynolds number and say whether the flow is laminar or turbulent. Below what velocity would it be laminar?`,
        hint: "Re = ρvd/μ with d the bore. The sheet puts the laminar limit in a pipe at about 2300.",
        answer: tex`$\mathrm{Re} = 1.0 \times 10^{5}$, so turbulent; it would only be laminar below about $0.046$ m/s`,
        solution: steps(
          tex`$\mathrm{Re} = \dfrac{\rho v d}{\mu} = \dfrac{1000 \times 2.0 \times 0.050}{1.0 \times 10^{-3}}$.`,
          tex`Top: $1000 \times 2.0 \times 0.050 = 100$. So $\mathrm{Re} = \dfrac{100}{1.0 \times 10^{-3}} = 1.0 \times 10^{5}$.`,
          tex`Well above $4000$, so the flow is turbulent.`,
          tex`For laminar flow set $\mathrm{Re} = 2300$ and solve for the velocity: $v = \dfrac{2300\,\mu}{\rho d} = \dfrac{2300 \times 1.0 \times 10^{-3}}{1000 \times 0.050}$.`,
          tex`So $v = \dfrac{2.3}{50} = 0.046$ m/s.`,
          "That is why laminar flow almost never turns up in a real water line: 46 mm/s is a crawl. It is the viscous liquids that stay laminar.",
        ),
      },
      {
        id: "fluids-4",
        difficulty: "standard",
        problem: tex`The same water runs at $2.0$ m/s through $120$ m of $50$ mm bore pipe with a Darcy friction factor $f = 0.020$. Find the head loss and the pressure drop the pump has to make up. Use $g = 9.81$ m/s².`,
        hint: "Head loss comes out in metres of liquid. Turn metres into pascals with ρgh.",
        answer: tex`$h_\text{f} = 9.79$ m, a pressure drop of about $96$ kPa`,
        solution: steps(
          tex`$h_\text{f} = f\,\dfrac{L}{d}\,\dfrac{v^{2}}{2g} = 0.020 \times \dfrac{120}{0.050} \times \dfrac{2.0^{2}}{2 \times 9.81}$.`,
          tex`Length over bore: $\dfrac{120}{0.050} = 2400$.`,
          tex`Velocity head: $\dfrac{4.0}{19.62} = 0.2039$ m.`,
          tex`So $h_\text{f} = 0.020 \times 2400 \times 0.2039 = 9.79$ m.`,
          tex`As a pressure: $\Delta p = \rho g h_\text{f} = 1000 \times 9.81 \times 9.79 \approx 96$ kPa.`,
          "Check which friction factor your chart is drawn for before reading one off. The Fanning factor is four times smaller, and using it in this formula would quietly divide the answer by four.",
        ),
      },
      {
        id: "fluids-5",
        difficulty: "advanced",
        problem: tex`A venturi meter narrows a $100$ mm line to a $50$ mm throat. The liquid has $\rho = 1000$ kg/m³ and the measured pressure difference between the line and the throat is $18$ kPa. Find the volume flow. Treat the meter as frictionless and horizontal.`,
        hint: "Bernoulli between the two points, with continuity to get rid of one of the velocities. Horizontal means the ρgz terms cancel.",
        answer: tex`$v_2 = 6.20$ m/s, so $\dot V = 1.22 \times 10^{-2}$ m³/s, about $12.2$ L/s`,
        solution: steps(
          tex`Areas: $A_1 = \pi\left(0.050\right)^{2} = 7.854 \times 10^{-3}$ m², $A_2 = \pi\left(0.025\right)^{2} = 1.963 \times 10^{-3}$ m². The throat is a quarter of the line.`,
          tex`Horizontal Bernoulli: $p_1 + \tfrac{1}{2}\rho v_1^{2} = p_2 + \tfrac{1}{2}\rho v_2^{2}$, so $\Delta p = \tfrac{1}{2}\rho\left(v_2^{2} - v_1^{2}\right)$.`,
          tex`Continuity: $v_1 = \dfrac{A_2}{A_1}v_2 = 0.25\,v_2$, so $v_1^{2} = 0.0625\,v_2^{2}$.`,
          tex`Substitute: $\Delta p = \tfrac{1}{2}\rho v_2^{2}\left(1 - 0.0625\right) = \tfrac{1}{2}\rho v_2^{2} \times 0.9375$.`,
          tex`Rearrange: $v_2^{2} = \dfrac{2 \times 18000}{1000 \times 0.9375} = \dfrac{36000}{937.5} = 38.4$, so $v_2 = 6.20$ m/s.`,
          tex`Flow: $\dot V = A_2 v_2 = 1.963 \times 10^{-3} \times 6.20 = 1.22 \times 10^{-2}$ m³/s.`,
          "Dropping the v₁ term instead of substituting it would give 6.00 m/s, about 3% low. In a meter you are going to read for years, that error never averages out.",
        ),
      },
      {
        id: "fluids-6",
        difficulty: "advanced",
        problem: tex`A viscous liquid with $\mu = 0.80$ Pa s and $\rho = 1260$ kg/m³ is pushed through a $20$ mm bore tube $15$ m long by a pressure difference of $60$ kPa. Find the volume flow and the mean velocity, then check that the formula you used was the right one.`,
        hint: "The fourth-power formula only holds for laminar flow, so the check at the end is a Reynolds number — work it out and see.",
        answer: tex`$\dot V = 1.96 \times 10^{-5}$ m³/s, mean velocity $0.0625$ m/s, and $\mathrm{Re} = 1.97$, so it really is laminar`,
        solution: steps(
          tex`$\dot V = \dfrac{\pi\,\Delta p\,d^{4}}{128\,\mu\,L} = \dfrac{\pi \times 60000 \times \left(0.020\right)^{4}}{128 \times 0.80 \times 15}$.`,
          tex`Top: $\left(0.020\right)^{4} = 1.6 \times 10^{-7}$, and $\pi \times 60000 \times 1.6 \times 10^{-7} = 0.03016$.`,
          tex`Bottom: $128 \times 0.80 \times 15 = 1536$. So $\dot V = \dfrac{0.03016}{1536} = 1.96 \times 10^{-5}$ m³/s.`,
          tex`Area: $A = \pi\left(0.010\right)^{2} = 3.142 \times 10^{-4}$ m², so $v = \dfrac{1.96 \times 10^{-5}}{3.142 \times 10^{-4}} = 0.0625$ m/s.`,
          tex`Check: $\mathrm{Re} = \dfrac{\rho v d}{\mu} = \dfrac{1260 \times 0.0625 \times 0.020}{0.80} = 1.97$.`,
          tex`Far below $2300$, so the flow is laminar and the fourth-power formula was the right choice.`,
          "Always finish this one with the check. The formula gives a confident-looking number whether or not the flow is laminar, and nothing in the arithmetic tells you when it has stopped being true.",
        ),
      },
    ],
  },
  {
    id: "thermodynamics",
    problems: [
      {
        id: "thermodynamics-1",
        difficulty: "foundation",
        problem: tex`A heater raises $2.0$ kg/s of water from $20$ °C to $80$ °C. Take $c = 4180$ J kg⁻¹ K⁻¹. What duty does it need?`,
        hint: "Q = mcΔT works just as well as a rate: put a dot on the mass and you get a dot on the heat.",
        answer: tex`$\dot Q = 5.02 \times 10^{5}$ W, about $502$ kW`,
        solution: steps(
          tex`Temperature rise: $80 - 20 = 60$ K. A difference in °C is the same number as a difference in K, so there is nothing to convert.`,
          tex`$\dot Q = \dot m\,c\,\Delta T = 2.0 \times 4180 \times 60$.`,
          tex`So $\dot Q = 501600$ W $= 5.02 \times 10^{5}$ W, about $502$ kW.`,
          "Only a difference in temperature is safe in Celsius. The moment a temperature appears on its own — in a gas law, a Carnot efficiency, a radiation term — it has to be kelvin.",
        ),
      },
      {
        id: "thermodynamics-2",
        difficulty: "foundation",
        problem: tex`A $0.50$ m³ vessel holds nitrogen at $3.0$ bar gauge and $27$ °C. Atmospheric pressure is $1.0$ bar. How many moles are in it? Use $R = 8.314$ J mol⁻¹ K⁻¹.`,
        hint: "The gas law wants absolute pressure and kelvin. Both of the numbers you have been given need fixing first.",
        answer: tex`$n = 80.2$ mol`,
        solution: steps(
          tex`Absolute pressure: $3.0 + 1.0 = 4.0$ bar $= 4.0 \times 10^{5}$ Pa.`,
          tex`Temperature: $27 + 273 = 300$ K.`,
          tex`$n = \dfrac{pV}{RT} = \dfrac{4.0 \times 10^{5} \times 0.50}{8.314 \times 300}$.`,
          tex`Top: $2.0 \times 10^{5}$. Bottom: $2494$. So $n = 80.2$ mol.`,
          "Leaving the pressure as gauge would lose a quarter of the contents, and leaving the temperature in Celsius would multiply the answer by eleven. Fix both before anything else.",
        ),
      },
      {
        id: "thermodynamics-3",
        difficulty: "standard",
        problem: tex`An evaporator takes $1.5$ kg of water at $90$ °C and turns it all to steam at $100$ °C. Take $c = 4180$ J kg⁻¹ K⁻¹ and a latent heat of vaporisation of $2.26 \times 10^{6}$ J/kg. How much heat does that take?`,
        hint: "Two stages, and they need different formulas. Heating up is mcΔT; boiling happens at a fixed temperature and is mL.",
        answer: tex`$62.7$ kJ to heat it, $3.39$ MJ to boil it, $3.45$ MJ in all`,
        solution: steps(
          tex`Heating from $90$ °C to $100$ °C: $Q = mc\Delta T = 1.5 \times 4180 \times 10 = 62700$ J, so $62.7$ kJ.`,
          tex`Boiling it at $100$ °C: $Q = mL = 1.5 \times 2.26 \times 10^{6} = 3.39 \times 10^{6}$ J, so $3.39$ MJ.`,
          tex`Total: $62.7$ kJ $+\ 3.39$ MJ $= 3.45$ MJ.`,
          "Look at the split: boiling it costs more than fifty times as much as getting it there. That ratio is why evaporators, not heaters, are where the energy bill of a plant sits.",
        ),
      },
      {
        id: "thermodynamics-4",
        difficulty: "standard",
        problem: tex`A vessel wall of area $12$ m² is $6$ mm of steel ($k = 45$ W m⁻¹ K⁻¹) lagged with $40$ mm of insulation ($k = 0.040$ W m⁻¹ K⁻¹). Inside it is $150$ °C, outside $30$ °C. Find the rate of heat loss.`,
        hint: "Two layers in series, so add their thermal resistances the way you would add resistors.",
        answer: tex`$\dot Q = 1.44$ kW, and virtually all of the resistance is the lagging`,
        solution: steps(
          tex`Steel: $R = \dfrac{d}{kA} = \dfrac{0.006}{45 \times 12} = 1.11 \times 10^{-5}$ K/W.`,
          tex`Insulation: $R = \dfrac{0.040}{0.040 \times 12} = 0.0833$ K/W.`,
          tex`In series: $\sum R = 0.0833$ K/W — the steel adds about a ten-thousandth and disappears in the rounding.`,
          tex`Temperature difference: $150 - 30 = 120$ K.`,
          tex`$\dot Q = \dfrac{\Delta T}{\sum R} = \dfrac{120}{0.0833} = 1440$ W, so $1.44$ kW.`,
          "The steel is a thousand times more conductive and a seventh of the thickness, so it may as well not be there. Worth knowing before spending an afternoon on a composite-wall calculation the lagging term was always going to decide.",
        ),
      },
      {
        id: "thermodynamics-5",
        difficulty: "advanced",
        problem: tex`A heat exchanger cools $3.0$ kg/s of a process liquid ($c = 2500$ J kg⁻¹ K⁻¹) from $120$ °C to $45$ °C. Cooling water enters at $15$ °C and leaves at $35$ °C, with $c = 4180$ J kg⁻¹ K⁻¹. Find the duty and the cooling-water flow needed.`,
        hint: "The heat the process stream gives up is the heat the water picks up. Work out the duty from the side you know completely.",
        answer: tex`Duty $562.5$ kW, cooling water $6.73$ kg/s`,
        solution: steps(
          tex`The process side is fully specified, so start there. Its temperature drop is $120 - 45 = 75$ K.`,
          tex`$\dot Q = \dot m\,c\,\Delta T = 3.0 \times 2500 \times 75 = 562500$ W, so $562.5$ kW.`,
          tex`Ignoring losses to the surroundings, the water takes up all of it, over a rise of $35 - 15 = 20$ K.`,
          tex`$\dot m_\text{water} = \dfrac{\dot Q}{c\,\Delta T} = \dfrac{562500}{4180 \times 20}$.`,
          tex`Bottom: $83600$. So $\dot m_\text{water} = 6.73$ kg/s.`,
          "Note what the answer does not tell you: whether an exchanger this size can actually be built. The energy balance fixes the duty, but the area depends on the temperature differences along the exchanger, which is the next thing you meet.",
        ),
      },
      {
        id: "thermodynamics-6",
        difficulty: "advanced",
        problem: tex`Air in a closed cylinder is compressed adiabatically by a piston from $1.0$ bar and $293$ K to $6.0$ bar. Take $\gamma = 1.40$ and $c_v = 718$ J kg⁻¹ K⁻¹. Find the final temperature and the work done on the air per kilogram.`,
        hint: "Combine pVᵞ = constant with the gas law to get a relation between p and T. For the work, adiabatic means no heat crosses the boundary, so the first law has only two terms left.",
        answer: tex`$T_2 = 489$ K, about $216$ °C, and $141$ kJ/kg of work goes in`,
        solution: steps(
          tex`With $pV^{\gamma}$ constant and $pV \propto T$, eliminating $V$ gives $\dfrac{T_2}{T_1} = \left(\dfrac{p_2}{p_1}\right)^{\left(\gamma - 1\right)/\gamma}$.`,
          tex`The exponent: $\dfrac{1.40 - 1}{1.40} = 0.2857$.`,
          tex`Pressure ratio: $\dfrac{6.0}{1.0} = 6$, and $6^{0.2857} = 1.668$.`,
          tex`So $T_2 = 293 \times 1.668 = 489$ K, which is about $216$ °C.`,
          tex`Adiabatic means $Q = 0$, so the first law $\Delta U = Q - W$ becomes $\Delta U = -W$: the internal energy rises by exactly the work done on the gas.`,
          tex`Per kilogram: $\Delta u = c_v\,\Delta T = 718 \times \left(489 - 293\right) = 718 \times 196 \approx 141$ kJ/kg.`,
          tex`The temperature rise is the part people forget to design for: one squeeze from 1 to 6 bar takes air past 200 °C, which is why real compressors work in stages with a cooler in between. A steady-flow compressor would also need more work than this closed cylinder, $c_p\,\Delta T \approx 197$ kJ/kg, because it has to push the gas in and out as well.`,
        ),
      },
    ],
  },
];
