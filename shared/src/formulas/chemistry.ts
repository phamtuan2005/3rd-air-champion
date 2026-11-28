import type { FormulaTopic } from "./types.js";

// String.raw keeps LaTeX readable: \frac instead of \\frac. Inside these
// templates never write a dollar sign directly before an opening brace, which
// JavaScript would read as ${...} interpolation.
const tex = String.raw;

export const CHEMISTRY_FORMULAS: FormulaTopic[] = [
  {
    id: "atoms-bonding",
    name: "Atoms and bonding",
    description: "Atomic structure, electron shells, isotopes and bond character.",
    formulas: [
      { name: "Mass number", latex: tex`A = Z + N`, symbols: tex`$Z$ protons (atomic number), $N$ neutrons` },
      { name: "Isotope notation", latex: tex`\ce{^{A}_{Z}X}`, note: tex`For example $\ce{^{12}_{6}C}$ and $\ce{^{14}_{6}C}$ are isotopes of carbon.` },
      { name: "Ions", latex: tex`\text{charge} = \text{protons} - \text{electrons}` },
      { name: "Maximum electrons in shell n", latex: tex`2n^2` },
      {
        name: "Relative atomic mass from isotopes",
        latex: tex`A_\text{r} = \sum_i x_i\, m_i`,
        symbols: tex`$x_i$ abundance of isotope $i$ as a fraction, $m_i$ its relative isotopic mass`,
      },
      {
        name: "Formal charge",
        latex: tex`\text{FC} = V - L - \tfrac{1}{2}B`,
        symbols: tex`$V$ valence electrons of the free atom, $L$ electrons in lone pairs, $B$ electrons in bonds`,
      },
      {
        name: "Bond character from electronegativity",
        latex: tex`\Delta\text{EN} = |\text{EN}_\text{A} - \text{EN}_\text{B}|`,
        note: "Rough guide on the Pauling scale: below 0.5 non-polar covalent, 0.5 to 1.7 polar covalent, above 1.7 mostly ionic. The boundaries are a convention, not sharp.",
      },
    ],
  },
  {
    id: "amounts",
    name: "Amount of substance and stoichiometry",
    description: "Moles, molar mass, concentration, reacting quantities and yield.",
    formulas: [
      { name: "Amount from mass", latex: tex`n = \frac{m}{M}`, symbols: tex`$n$ amount (mol), $m$ mass (g), $M$ molar mass (g mol⁻¹)` },
      { name: "Amount from number of particles", latex: tex`n = \frac{N}{N_\text{A}}` },
      { name: "Concentration", latex: tex`c = \frac{n}{V}`, symbols: tex`$c$ in mol L⁻¹ (= mol dm⁻³), $V$ in litres` },
      { name: "Mass concentration", latex: tex`\beta = \frac{m}{V}`, symbols: tex`g L⁻¹; $\beta = c \cdot M$` },
      {
        name: "Molar volume of a gas",
        latex: tex`n = \frac{V}{V_\text{m}} \qquad V_\text{m} = \frac{RT}{p}`,
        symbols: tex`$V_\text{m} = 22.4$ L mol⁻¹ at 0 °C and 101.3 kPa; $24.5$ L mol⁻¹ at 25 °C and 101.3 kPa`,
      },
      {
        name: "Reacting ratios",
        latex: tex`\frac{n(\mathrm{A})}{n(\mathrm{B})} = \frac{\nu_\mathrm{A}}{\nu_\mathrm{B}}`,
        symbols: tex`$\nu$ coefficient in the balanced equation`,
        note: "The equation relates amounts in moles, never masses. Convert to moles first.",
      },
      { name: "Dilution", latex: tex`c_1V_1 = c_2V_2` },
      { name: "Mass fraction", latex: tex`w(\mathrm{X}) = \frac{m(\mathrm{X})}{m_\text{total}}` },
      { name: "Mass fraction of an element in a compound", latex: tex`w(\mathrm{E}) = \frac{N_\mathrm{E} \cdot A_\text{r}(\mathrm{E})}{M_\text{r}}`, symbols: tex`$N_\mathrm{E}$ atoms of the element in the formula` },
      { name: "Percentage yield", latex: tex`\text{yield} = \frac{\text{actual amount}}{\text{theoretical amount}} \times 100\%` },
      {
        name: "Atom economy",
        latex: tex`\text{atom economy} = \frac{\nu \cdot M(\text{desired product})}{\sum \nu_i \cdot M(\text{reactant}_i)} \times 100\%`,
      },
    ],
  },
  {
    id: "gases",
    name: "Gases",
    description: "The ideal gas law and mixtures of gases.",
    formulas: [
      { name: "Ideal gas law", latex: tex`pV = nRT`, note: tex`SI units throughout: $p$ in Pa, $V$ in m³, $T$ in K. With $p$ in bar and $V$ in L, use $R = 0.08314\ \text{L bar mol}^{-1}\text{K}^{-1}$.` },
      { name: "Combined gas law", latex: tex`\frac{p_1V_1}{T_1} = \frac{p_2V_2}{T_2}` },
      { name: "Density of a gas", latex: tex`\rho = \frac{pM}{RT}` },
      { name: "Dalton's law of partial pressures", latex: tex`p_\text{total} = p_1 + p_2 + \ldots \qquad p_i = x_i\,p_\text{total}`, symbols: tex`$x_i$ mole fraction of gas $i$` },
      { name: "Graham's law of effusion", latex: tex`\frac{r_1}{r_2} = \sqrt{\frac{M_2}{M_1}}` },
    ],
  },
  {
    id: "energetics",
    name: "Energetics and thermodynamics",
    description: "Enthalpy changes, Hess's law, bond enthalpies, entropy and Gibbs energy.",
    formulas: [
      { name: "Heat measured in calorimetry", latex: tex`q = m\,c\,\Delta T`, symbols: tex`For water $c = 4.18$ J g⁻¹ K⁻¹` },
      {
        name: "Enthalpy change from calorimetry",
        latex: tex`\Delta H = -\frac{q}{n}`,
        note: "The minus sign: if the solution warms up, the reaction released heat and ΔH is negative.",
      },
      {
        name: "Hess's law with enthalpies of formation",
        latex: tex`\Delta_\text{r}H^\circ = \sum \nu\,\Delta_\text{f}H^\circ(\text{products}) - \sum \nu\,\Delta_\text{f}H^\circ(\text{reactants})`,
        note: tex`$\Delta_\text{f}H^\circ$ of an element in its standard state is zero.`,
      },
      {
        name: "Hess's law with enthalpies of combustion",
        latex: tex`\Delta_\text{r}H^\circ = \sum \nu\,\Delta_\text{c}H^\circ(\text{reactants}) - \sum \nu\,\Delta_\text{c}H^\circ(\text{products})`,
        note: "Reactants minus products: the opposite order from formation enthalpies.",
      },
      {
        name: "Enthalpy change from bond enthalpies",
        latex: tex`\Delta_\text{r}H \approx \sum E(\text{bonds broken}) - \sum E(\text{bonds formed})`,
        note: "Uses average bond enthalpies for gases, so the result is only approximate.",
      },
      { name: "Entropy change of a reaction", latex: tex`\Delta_\text{r}S^\circ = \sum \nu\,S^\circ(\text{products}) - \sum \nu\,S^\circ(\text{reactants})` },
      { name: "Entropy change of the surroundings", latex: tex`\Delta S_\text{surr} = -\frac{\Delta H}{T}` },
      {
        name: "Gibbs energy",
        latex: tex`\Delta G = \Delta H - T\,\Delta S`,
        note: "A reaction can happen by itself when ΔG < 0. Entropy is usually in J K⁻¹ mol⁻¹ and enthalpy in kJ mol⁻¹: convert before subtracting.",
      },
      { name: "Gibbs energy and the equilibrium constant", latex: tex`\Delta G^\circ = -RT\ln K` },
    ],
  },
  {
    id: "kinetics",
    name: "Reaction rates (kinetics)",
    description: "Rate of reaction, rate laws, half-life and the effect of temperature. [X] is the concentration of X, also written c(X).",
    formulas: [
      {
        name: "Rate of reaction",
        latex: tex`v = -\frac{1}{\nu_\mathrm{A}}\,\frac{\Delta[\mathrm{A}]}{\Delta t} = \frac{1}{\nu_\mathrm{P}}\,\frac{\Delta[\mathrm{P}]}{\Delta t}`,
        symbols: tex`$\mathrm{A}$ a reactant, $\mathrm{P}$ a product, $\nu$ their coefficients`,
      },
      {
        name: "Rate law",
        latex: tex`v = k\,[\mathrm{A}]^m\,[\mathrm{B}]^n`,
        symbols: tex`$k$ rate constant, overall order $m + n$`,
        note: "The orders come from experiments, not from the coefficients in the equation.",
      },
      { name: "Zero order", latex: tex`[\mathrm{A}] = [\mathrm{A}]_0 - kt` },
      { name: "First order", latex: tex`\ln[\mathrm{A}] = \ln[\mathrm{A}]_0 - kt \qquad t_{1/2} = \frac{\ln 2}{k}`, note: "The half-life of a first-order reaction does not depend on concentration." },
      { name: "Second order", latex: tex`\frac{1}{[\mathrm{A}]} = \frac{1}{[\mathrm{A}]_0} + kt`, note: tex`For $v = k[\mathrm{A}]^2$.` },
      {
        name: "Arrhenius equation",
        latex: tex`k = A\,e^{-E_\text{a}/(RT)} \qquad \ln k = \ln A - \frac{E_\text{a}}{RT}`,
        symbols: tex`$A$ pre-exponential factor, $E_\text{a}$ activation energy (J mol⁻¹)`,
      },
      {
        name: "Rate constants at two temperatures",
        latex: tex`\ln\frac{k_2}{k_1} = \frac{E_\text{a}}{R}\left(\frac{1}{T_1} - \frac{1}{T_2}\right)`,
        note: "Rule of thumb: many reactions near room temperature go two to four times faster for every 10 K warmer.",
      },
    ],
  },
  {
    id: "equilibrium",
    name: "Chemical equilibrium",
    description: "Equilibrium constants, the reaction quotient and solubility.",
    formulas: [
      {
        name: "Law of mass action",
        latex: tex`a\,\mathrm{A} + b\,\mathrm{B} \rightleftharpoons c\,\mathrm{C} + d\,\mathrm{D} \qquad K_c = \frac{[\mathrm{C}]^c\,[\mathrm{D}]^d}{[\mathrm{A}]^a\,[\mathrm{B}]^b}`,
        note: "Equilibrium concentrations only. Solids and pure liquids (including water as the solvent) are left out.",
      },
      { name: "Equilibrium constant with pressures", latex: tex`K_p = \frac{p(\mathrm{C})^c\,p(\mathrm{D})^d}{p(\mathrm{A})^a\,p(\mathrm{B})^b} \qquad K_p = K_c\,(RT)^{\Delta n}`, symbols: tex`$\Delta n$ moles of gaseous products minus moles of gaseous reactants; $R = 0.08314$ L bar mol⁻¹ K⁻¹ when $K_p$ is in bar and $K_c$ in mol/L` },
      {
        name: "Reaction quotient",
        latex: tex`Q < K \Rightarrow \text{forwards} \qquad Q > K \Rightarrow \text{backwards} \qquad Q = K \Rightarrow \text{at equilibrium}`,
        symbols: tex`$Q$ has the same form as $K$ but uses the concentrations at that moment`,
      },
      {
        name: "Changing the equation",
        latex: tex`K_\text{reversed} = \frac{1}{K} \qquad K_{\text{multiplied by } n} = K^n`,
        note: "Writing the equation backwards inverts K; doubling every coefficient squares it.",
      },
      {
        name: "Solubility product",
        latex: tex`\ce{A_{x}B_{y}(s) <=> x A^{y+}(aq) + y B^{x-}(aq)} \qquad K_\text{sp} = [\mathrm{A}^{y+}]^x\,[\mathrm{B}^{x-}]^y`,
        note: "A precipitate forms when the ion product exceeds the solubility product.",
      },
      { name: "Solubility of a 1:1 and a 1:2 salt", latex: tex`\ce{AB}: s = \sqrt{K_\text{sp}} \qquad \ce{AB2}: s = \sqrt[3]{\frac{K_\text{sp}}{4}}` },
    ],
  },
  {
    id: "acids-bases",
    name: "Acids and bases",
    description: "pH, acid and base constants, buffers and titrations. Values for 25 °C.",
    formulas: [
      { name: "Autoprotolysis of water", latex: tex`\ce{2H2O <=> H3O+ + OH-} \qquad K_\text{w} = [\ce{H3O+}][\ce{OH-}] = 1.0 \times 10^{-14}\ \text{mol}^2\,\text{L}^{-2}` },
      { name: "pH and pOH", latex: tex`\text{pH} = -\lg[\ce{H3O+}] \qquad \text{pOH} = -\lg[\ce{OH-}] \qquad \text{pH} + \text{pOH} = 14` },
      { name: "Back from pH", latex: tex`[\ce{H3O+}] = 10^{-\text{pH}}\ \text{mol L}^{-1}` },
      {
        name: "Acid constant",
        latex: tex`\ce{HA + H2O <=> H3O+ + A-} \qquad K_\text{a} = \frac{[\ce{H3O+}][\ce{A-}]}{[\ce{HA}]} \qquad \text{p}K_\text{a} = -\lg K_\text{a}`,
        note: tex`A smaller $\text{p}K_\text{a}$ means a stronger acid.`,
      },
      { name: "Conjugate acid–base pair", latex: tex`K_\text{a} \cdot K_\text{b} = K_\text{w} \qquad \text{p}K_\text{a} + \text{p}K_\text{b} = 14` },
      { name: "pH of a strong acid", latex: tex`\text{pH} = -\lg c_0`, note: "For a fully dissociated monoprotic acid, above about 10⁻⁶ mol L⁻¹." },
      {
        name: "pH of a weak acid",
        latex: tex`\text{pH} = \tfrac{1}{2}\left(\text{p}K_\text{a} - \lg c_0\right)`,
        note: "Approximation: valid when only a small fraction of the acid dissociates (less than about 5 %).",
      },
      { name: "pH of a weak base", latex: tex`\text{pOH} = \tfrac{1}{2}\left(\text{p}K_\text{b} - \lg c_0\right) \qquad \text{pH} = 14 - \text{pOH}` },
      {
        name: "Buffer (Henderson–Hasselbalch)",
        latex: tex`\text{pH} = \text{p}K_\text{a} + \lg\frac{[\ce{A-}]}{[\ce{HA}]}`,
        note: tex`At the half-equivalence point of a titration $[\ce{A-}] = [\ce{HA}]$, so $\text{pH} = \text{p}K_\text{a}$.`,
      },
      {
        name: "Titration at the equivalence point",
        latex: tex`z_\text{acid}\,c_\text{acid}\,V_\text{acid} = z_\text{base}\,c_\text{base}\,V_\text{base}`,
        symbols: tex`$z$ protons given or taken per formula unit, e.g. $z = 2$ for $\ce{H2SO4}$`,
      },
    ],
  },
  {
    id: "redox",
    name: "Redox and electrochemistry",
    description: "Half-equations, cell potentials, the Nernst equation and electrolysis.",
    formulas: [
      { name: "Oxidation (loss of electrons)", latex: tex`\ce{Zn -> Zn^2+ + 2e-}` },
      { name: "Reduction (gain of electrons)", latex: tex`\ce{Cu^2+ + 2e- -> Cu}` },
      {
        name: "Standard cell potential",
        latex: tex`E^\circ_\text{cell} = E^\circ_\text{cathode} - E^\circ_\text{anode}`,
        note: "Cathode: reduction. Anode: oxidation. Use the reduction potentials from the table as they are, without flipping signs.",
      },
      {
        name: "Nernst equation",
        latex: tex`E = E^\circ + \frac{RT}{zF}\ln\frac{[\text{Ox}]}{[\text{Red}]}`,
        symbols: tex`$z$ electrons transferred in the half-equation`,
      },
      {
        name: "Nernst equation at 25 °C",
        latex: tex`E = E^\circ + \frac{0.059\ \text{V}}{z}\,\lg\frac{[\text{Ox}]}{[\text{Red}]}`,
        note: "Solids and water are left out of the quotient, as in an equilibrium constant.",
      },
      { name: "Hydrogen electrode", latex: tex`E = -0.059\ \text{V} \cdot \text{pH}`, note: "At 25 °C and a hydrogen pressure of 1 bar." },
      { name: "Concentration cell", latex: tex`E = \frac{0.059\ \text{V}}{z}\,\lg\frac{c_\text{high}}{c_\text{low}}` },
      { name: "Cell potential and Gibbs energy", latex: tex`\Delta G^\circ = -zFE^\circ` },
      { name: "Charge", latex: tex`Q = I\,t` },
      {
        name: "Faraday's law of electrolysis",
        latex: tex`n = \frac{Q}{zF} \qquad m = \frac{M\,I\,t}{z\,F}`,
        symbols: tex`$F = 96\,485$ C mol⁻¹, $t$ in seconds`,
      },
    ],
  },
  {
    id: "organic",
    name: "Organic chemistry",
    description: "General formulas of the homologous series and the reactions that come up most.",
    formulas: [
      { name: "Alkanes", latex: tex`\mathrm{C}_n\mathrm{H}_{2n+2}` },
      { name: "Alkenes and cycloalkanes", latex: tex`\mathrm{C}_n\mathrm{H}_{2n}` },
      { name: "Alkynes", latex: tex`\mathrm{C}_n\mathrm{H}_{2n-2}` },
      { name: "Alcohols", latex: tex`\mathrm{C}_n\mathrm{H}_{2n+1}\mathrm{OH}` },
      { name: "Carboxylic acids", latex: tex`\mathrm{C}_n\mathrm{H}_{2n+1}\mathrm{COOH}`, note: tex`$n = 0$ gives methanoic acid, $\ce{HCOOH}$.` },
      {
        name: "Degree of unsaturation",
        latex: tex`\text{DBE} = \frac{2C + 2 + N - H - X}{2}`,
        symbols: tex`$C$, $H$, $N$, $X$ numbers of carbon, hydrogen, nitrogen and halogen atoms. Oxygen does not count.`,
        note: "Each ring or double bond counts 1; a triple bond counts 2.",
      },
      {
        name: "Complete combustion of an alkane",
        latex: tex`\mathrm{C}_n\mathrm{H}_{2n+2} + \tfrac{3n+1}{2}\,\mathrm{O}_2 \rightarrow n\,\mathrm{CO}_2 + (n+1)\,\mathrm{H}_2\mathrm{O}`,
      },
      { name: "Addition to an alkene", latex: tex`\ce{CH2=CH2 + Br2 -> CH2Br-CH2Br}`, note: "Bromine water decolourising is the test for C=C double bonds." },
      { name: "Substitution in an alkane", latex: tex`\ce{CH4 + Cl2 ->[UV] CH3Cl + HCl}` },
      { name: "Esterification", latex: tex`\ce{R-COOH + R^{\prime}-OH <=>[H+] R-COO-R^{\prime} + H2O}`, note: "Acid-catalysed and reversible: removing water pushes it towards the ester." },
      { name: "Oxidation of a primary alcohol", latex: tex`\text{primary alcohol} \rightarrow \text{aldehyde} \rightarrow \text{carboxylic acid}`, note: "Secondary alcohols oxidise to ketones; tertiary alcohols do not oxidise easily." },
    ],
  },
  {
    id: "analysis",
    name: "Analysis and spectroscopy",
    description: "Photometry, chromatography and the energy of light.",
    formulas: [
      {
        name: "Beer–Lambert law",
        latex: tex`A = \lg\frac{I_0}{I} = \varepsilon\,c\,l`,
        symbols: tex`$A$ absorbance, $\varepsilon$ molar absorption coefficient (L mol⁻¹ cm⁻¹), $c$ concentration (mol L⁻¹), $l$ path length (cm)`,
        note: "Linear only for dilute solutions.",
      },
      {
        name: "Retention factor",
        latex: tex`R_\text{f} = \frac{\text{distance moved by the substance}}{\text{distance moved by the solvent front}}`,
        note: "Both measured from the start line. Always between 0 and 1.",
      },
      { name: "Energy of light", latex: tex`\Delta E = hf = \frac{hc}{\lambda}` },
      { name: "Wavenumber", latex: tex`\tilde\nu = \frac{1}{\lambda}`, symbols: tex`Usually in cm⁻¹, as on infrared spectra` },
    ],
  },
  {
    id: "constants",
    name: "Constants",
    description: "Rounded values, enough for school and first-year university work.",
    formulas: [
      { name: "Avogadro constant", latex: tex`N_\text{A} = 6.022 \times 10^{23}\ \text{mol}^{-1}` },
      { name: "Molar gas constant", latex: tex`R = 8.314\ \text{J mol}^{-1}\,\text{K}^{-1} = 0.08314\ \text{L bar mol}^{-1}\,\text{K}^{-1}` },
      { name: "Faraday constant", latex: tex`F = 96\,485\ \text{C mol}^{-1}` },
      { name: "Elementary charge", latex: tex`e = 1.602 \times 10^{-19}\ \text{C}` },
      { name: "Planck constant", latex: tex`h = 6.626 \times 10^{-34}\ \text{J s}` },
      { name: "Speed of light", latex: tex`c = 2.998 \times 10^{8}\ \text{m s}^{-1}` },
      { name: "Ionic product of water at 25 °C", latex: tex`K_\text{w} = 1.0 \times 10^{-14}\ \text{mol}^2\,\text{L}^{-2}` },
      { name: "Molar volume of a gas", latex: tex`V_\text{m} = 22.4\ \text{L mol}^{-1}\ (0\,^\circ\text{C}) \qquad 24.5\ \text{L mol}^{-1}\ (25\,^\circ\text{C})`, note: "Both at 101.3 kPa." },
      { name: "Specific heat capacity of water", latex: tex`c = 4.18\ \text{J g}^{-1}\,\text{K}^{-1}` },
      { name: "Atomic mass unit", latex: tex`1\ \text{u} = 1.661 \times 10^{-27}\ \text{kg}` },
    ],
  },
];
