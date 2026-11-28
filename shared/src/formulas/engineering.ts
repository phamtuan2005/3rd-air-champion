import type { FormulaTopic } from "./types.js";

// See ../maths.ts for why String.raw, and never a dollar sign before a brace.
//
// This sheet is the bridge between school and the first year of an engineering
// degree, so it deliberately does two things the maths and physics sheets do
// not. It carries the maths school leaves out but a degree assumes from week
// one (complex numbers, matrices, differential equations, Taylor series), and
// it carries the engineering subjects themselves (statics, materials, fluids,
// thermodynamics, circuits) at the depth a first semester uses them.
//
// Where a formula also appears on the physics sheet it is written the way an
// engineer writes it rather than the way a physicist does: static and kinetic
// friction told apart, j for the imaginary unit, work counted positive out of
// the system.
const tex = String.raw;

export const ENGINEERING_FORMULAS: FormulaTopic[] = [
  {
    id: "units",
    name: "Quantities, units and dimensions",
    description: "SI units and prefixes, checking an equation by its dimensions, and the conversions that catch people out.",
    formulas: [
      {
        name: "SI base units",
        latex: tex`\text{m} \quad \text{kg} \quad \text{s} \quad \text{A} \quad \text{K} \quad \text{mol} \quad \text{cd}`,
        symbols:
          "metre (length), kilogram (mass), second (time), ampere (current), kelvin (temperature), mole (amount), candela (luminous intensity)",
        note: "The base unit of mass is the kilogram, not the gram. A mass in grams has to be converted before it goes into any SI formula.",
      },
      {
        name: "Derived units",
        latex: tex`1\ \text{N} = 1\ \text{kg m s}^{-2} \qquad 1\ \text{J} = 1\ \text{N m} \qquad 1\ \text{W} = 1\ \text{J s}^{-1} \qquad 1\ \text{Pa} = 1\ \text{N m}^{-2} \qquad 1\ \text{V} = 1\ \text{W A}^{-1} \qquad 1\ \Omega = 1\ \text{V A}^{-1}`,
        note: "Worth knowing by heart: they turn an unfamiliar unit back into base units, which is how you check an equation.",
      },
      {
        name: "SI prefixes",
        latex: tex`\text{p}\ 10^{-12} \quad \text{n}\ 10^{-9} \quad \mu\ 10^{-6} \quad \text{m}\ 10^{-3} \quad \text{k}\ 10^{3} \quad \text{M}\ 10^{6} \quad \text{G}\ 10^{9}`,
        note: "A prefix on a squared unit is squared too: 1 mm² = 10⁻⁶ m², not 10⁻³ m². This is the single most common slip in a stress calculation.",
      },
      {
        name: "Dimensional analysis",
        latex: tex`[Q] = M^{a}\,L^{b}\,T^{c} \qquad [\text{force}] = M\,L\,T^{-2} \qquad [\text{pressure}] = M\,L^{-1}T^{-2} \qquad [\text{energy}] = M\,L^{2}T^{-2}`,
        symbols: tex`$M$ mass, $L$ length, $T$ time`,
        note: "Both sides of a real equation have the same dimensions. Checking that catches a wrong formula in seconds and costs nothing, so do it before you put numbers in.",
      },
      {
        name: "Converting units",
        latex: tex`1\ \text{bar} = 10^{5}\ \text{Pa} \qquad 1\ \text{L} = 10^{-3}\ \text{m}^3 \qquad 1\ \text{kWh} = 3.6 \times 10^{6}\ \text{J} \qquad 1\ \text{t} = 10^{3}\ \text{kg}`,
        note: "Multiply by a fraction equal to one, with the unit you want on top. The unit you are getting rid of then cancels visibly, which is the point.",
      },
      {
        name: "Degrees and radians",
        latex: tex`\theta_\text{rad} = \frac{\pi}{180}\,\theta_\text{deg} \qquad 1\ \text{rpm} = \frac{2\pi}{60}\ \text{rad s}^{-1}`,
        note: "Every formula with an angle inside a derivative, a series or an exponential needs radians. Calculators do not warn you.",
      },
    ],
  },
  {
    id: "uncertainty",
    name: "Measurement and uncertainty",
    description: "What a lab result is worth: averages, spread, how uncertainties combine, and fitting a line to readings.",
    formulas: [
      {
        name: "Mean and standard deviation",
        latex: tex`\bar x = \frac{1}{n}\sum_{i=1}^{n} x_i \qquad s = \sqrt{\frac{1}{n-1}\sum_{i=1}^{n}\left(x_i - \bar x\right)^2}`,
        symbols: tex`$n$ number of readings, $s$ sample standard deviation`,
        note: tex`Divide by $n-1$, not $n$: the readings are a sample, not the whole population. Your calculator has both, so check which key you pressed.`,
      },
      {
        name: "Uncertainty of the mean",
        latex: tex`u(\bar x) = \frac{s}{\sqrt{n}}`,
        note: "Taking four times as many readings only halves this. Past a point, a better instrument beats more repeats.",
      },
      {
        name: "Absolute and relative uncertainty",
        latex: tex`\text{relative} = \frac{\Delta x}{|x|} \qquad \text{percentage} = \frac{\Delta x}{|x|} \times 100\,\%`,
        note: "Quote a result to the same decimal place as its uncertainty, and round the uncertainty itself to one or two significant figures.",
      },
      {
        name: "Adding and subtracting quantities",
        latex: tex`q = x \pm y \implies \Delta q = \sqrt{(\Delta x)^2 + (\Delta y)^2}`,
        note: "Absolute uncertainties combine in quadrature, for readings that are independent. Subtracting two close numbers keeps the absolute uncertainty but wrecks the relative one.",
      },
      {
        name: "Multiplying and dividing quantities",
        latex: tex`q = \frac{x\,y}{z} \implies \frac{\Delta q}{|q|} = \sqrt{\left(\frac{\Delta x}{x}\right)^2 + \left(\frac{\Delta y}{y}\right)^2 + \left(\frac{\Delta z}{z}\right)^2}`,
        note: "Here it is the relative uncertainties that combine. Division behaves exactly like multiplication.",
      },
      {
        name: "Raising to a power",
        latex: tex`q = x^{\,n} \implies \frac{\Delta q}{|q|} = |n|\,\frac{\Delta x}{|x|}`,
        note: tex`A cube multiplies the relative uncertainty by three, so a diameter measured to $1\,\%$ gives a volume good to $3\,\%$.`,
      },
      {
        name: "General propagation",
        latex: tex`\Delta q = \sqrt{\sum_i \left(\frac{\partial q}{\partial x_i}\,\Delta x_i\right)^2}`,
        note: "The rule the others come from. Use it when the formula is not a plain product or sum.",
      },
      {
        name: "Least-squares straight line",
        latex: tex`m = \frac{n\sum x_i y_i - \sum x_i \sum y_i}{n\sum x_i^2 - \left(\sum x_i\right)^2} \qquad c = \bar y - m\,\bar x`,
        symbols: tex`fits $y = mx + c$ through $n$ points`,
        note: "Plot the points first. A good correlation coefficient does not mean the relationship is a straight line.",
      },
    ],
  },
  {
    id: "complex-numbers",
    name: "Complex numbers and phasors",
    description: "The algebra that turns a differential equation about AC or vibration into ordinary arithmetic.",
    formulas: [
      {
        name: "Cartesian form",
        latex: tex`z = a + \mathrm{j}b \qquad \mathrm{j}^2 = -1`,
        symbols: tex`$a = \operatorname{Re}(z)$, $b = \operatorname{Im}(z)$`,
        note: tex`Engineers write $\mathrm{j}$, not $i$, because $i$ is already current. Maths courses and textbooks use $i$ for the same thing.`,
      },
      {
        name: "Modulus and argument",
        latex: tex`r = |z| = \sqrt{a^2 + b^2} \qquad \varphi = \arg z = \operatorname{atan2}(b,\,a)`,
        note: tex`Plain $\arctan(b/a)$ loses the quadrant: it gives the same angle for $1+\mathrm{j}$ and $-1-\mathrm{j}$. Sketch the point before you trust the calculator.`,
      },
      {
        name: "Polar and exponential form",
        latex: tex`z = r\left(\cos\varphi + \mathrm{j}\sin\varphi\right) = r\,\mathrm{e}^{\mathrm{j}\varphi}`,
        note: "Add and subtract in Cartesian form; multiply, divide and take powers in exponential form. Converting is usually quicker than fighting the wrong form.",
      },
      {
        name: "Euler's formula",
        latex: tex`\mathrm{e}^{\mathrm{j}\varphi} = \cos\varphi + \mathrm{j}\sin\varphi \qquad \cos\varphi = \frac{\mathrm{e}^{\mathrm{j}\varphi} + \mathrm{e}^{-\mathrm{j}\varphi}}{2} \qquad \sin\varphi = \frac{\mathrm{e}^{\mathrm{j}\varphi} - \mathrm{e}^{-\mathrm{j}\varphi}}{2\mathrm{j}}`,
        note: "The reason complex numbers turn up in engineering at all: it turns trigonometry into exponentials, which are far easier to differentiate.",
      },
      {
        name: "Multiplying and dividing",
        latex: tex`z_1 z_2 = r_1 r_2\,\mathrm{e}^{\mathrm{j}(\varphi_1 + \varphi_2)} \qquad \frac{z_1}{z_2} = \frac{r_1}{r_2}\,\mathrm{e}^{\mathrm{j}(\varphi_1 - \varphi_2)}`,
        note: "Moduli multiply, arguments add. Multiplying by a complex number of modulus one is a pure rotation.",
      },
      {
        name: "Complex conjugate",
        latex: tex`\bar z = a - \mathrm{j}b \qquad z\,\bar z = |z|^2 \qquad \frac{1}{z} = \frac{\bar z}{|z|^2}`,
        note: "Multiplying top and bottom by the conjugate is how you get j out of a denominator.",
      },
      {
        name: "De Moivre's theorem",
        latex: tex`\left(r\,\mathrm{e}^{\mathrm{j}\varphi}\right)^{n} = r^{n}\,\mathrm{e}^{\mathrm{j}n\varphi} = r^{n}\left(\cos n\varphi + \mathrm{j}\sin n\varphi\right)`,
        note: tex`Taking a power means multiplying the argument, nothing more. It is also the quickest way to an identity like $\cos 2\varphi = \cos^2\varphi - \sin^2\varphi$.`,
      },
      {
        name: "Roots of a complex number",
        latex: tex`z^{1/n} = r^{1/n}\,\mathrm{e}^{\mathrm{j}(\varphi + 2\pi k)/n}, \quad k = 0, 1, \ldots, n-1`,
        note: tex`There are always $n$ of them, spaced evenly round a circle. Forgetting the $2\pi k$ finds only one.`,
      },
      {
        name: "Phasor of a sinusoid",
        latex: tex`x(t) = X\cos(\omega t + \varphi) \;\longleftrightarrow\; \underline{X} = X\,\mathrm{e}^{\mathrm{j}\varphi}`,
        note: "Only for one fixed frequency, and only in steady state. Every phasor in a problem has to be written against the same reference, cosine or sine, throughout.",
      },
    ],
  },
  {
    id: "linear-algebra",
    name: "Matrices and linear systems",
    description: "Solving many equations at once, and the eigenvalue problem behind vibration and buckling.",
    formulas: [
      {
        name: "Matrix multiplication",
        latex: tex`(AB)_{ik} = \sum_{j} A_{ij}\,B_{jk}`,
        note: tex`Defined only when $A$ has as many columns as $B$ has rows, and $AB \ne BA$ in general. The order is part of the answer.`,
      },
      {
        name: "Transpose",
        latex: tex`\left(A^{\mathsf{T}}\right)_{ij} = A_{ji} \qquad (AB)^{\mathsf{T}} = B^{\mathsf{T}}A^{\mathsf{T}}`,
        note: "Transposing a product reverses it. The same happens with inverses.",
      },
      {
        name: "Determinant and inverse of a 2×2",
        latex: tex`\det A = ad - bc \qquad A^{-1} = \frac{1}{ad - bc}\begin{pmatrix} d & -b \\ -c & a \end{pmatrix}`,
        symbols: tex`for $A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}$`,
        note: "Swap the diagonal, negate the off-diagonal, divide by the determinant.",
      },
      {
        name: "Determinant of a 3×3",
        latex: tex`\det A = a_{11}\left(a_{22}a_{33} - a_{23}a_{32}\right) - a_{12}\left(a_{21}a_{33} - a_{23}a_{31}\right) + a_{13}\left(a_{21}a_{32} - a_{22}a_{31}\right)`,
        note: "Watch the minus on the middle term. Expanding along a row or column that contains a zero saves work.",
      },
      {
        name: "Solving a linear system",
        latex: tex`A\mathbf{x} = \mathbf{b} \implies \mathbf{x} = A^{-1}\mathbf{b}`,
        note: tex`There is a unique solution exactly when $\det A \ne 0$. Solve by Gaussian elimination rather than by finding the inverse: it is quicker and far less error-prone by hand.`,
      },
      {
        name: "Cramer's rule",
        latex: tex`x_i = \frac{\det A_i}{\det A}`,
        symbols: tex`$A_i$ is $A$ with its $i$-th column replaced by $\mathbf{b}$`,
        note: "Convenient for two or three unknowns, hopeless beyond that.",
      },
      {
        name: "Eigenvalues and eigenvectors",
        latex: tex`A\mathbf{v} = \lambda\mathbf{v} \qquad \det(A - \lambda I) = 0`,
        symbols: tex`$\lambda$ eigenvalue, $\mathbf{v}$ eigenvector, never the zero vector`,
        note: tex`For a vibrating structure the eigenvalues are the squared natural angular frequencies $\omega^2$, not the frequencies themselves; for a frame they are the buckling loads. An eigenvector is only fixed up to a scale factor.`,
      },
    ],
  },
  {
    id: "calculus",
    name: "Calculus for engineering",
    description: "The integration methods, series and numerical tricks a first year assumes you already have.",
    formulas: [
      {
        name: "Integration by parts",
        latex: tex`\int u\,\frac{\mathrm{d}v}{\mathrm{d}x}\,\mathrm{d}x = uv - \int v\,\frac{\mathrm{d}u}{\mathrm{d}x}\,\mathrm{d}x`,
        note: tex`Choose $u$ to be the part that gets simpler when you differentiate it, usually a power of $x$ or a logarithm.`,
      },
      {
        name: "Integration by substitution",
        latex: tex`\int f\!\left(g(x)\right)g'(x)\,\mathrm{d}x = \int f(u)\,\mathrm{d}u`,
        note: "With a definite integral, change the limits to match the new variable instead of substituting back at the end.",
      },
      {
        name: "Partial fractions",
        latex: tex`\frac{1}{(x-a)(x-b)} = \frac{1}{a-b}\left(\frac{1}{x-a} - \frac{1}{x-b}\right)`,
        note: "How an awkward rational function becomes two easy logarithms, and later how a transfer function is inverted.",
      },
      {
        name: "Partial derivatives",
        latex: tex`\frac{\partial f}{\partial x} \qquad \frac{\partial^2 f}{\partial x\,\partial y} = \frac{\partial^2 f}{\partial y\,\partial x}`,
        note: "Differentiate with respect to one variable and hold the others fixed. Nothing else about differentiation changes.",
      },
      {
        name: "Total differential",
        latex: tex`\mathrm{d}f = \frac{\partial f}{\partial x}\,\mathrm{d}x + \frac{\partial f}{\partial y}\,\mathrm{d}y`,
        note: "How a small error in each input feeds through to the output, which is the idea the uncertainty rules are built on.",
      },
      {
        name: "Taylor and Maclaurin series",
        latex: tex`f(x) = \sum_{n=0}^{\infty}\frac{f^{(n)}(a)}{n!}\,(x-a)^{n}`,
        note: tex`A Maclaurin series is the case $a = 0$. Cutting the series short is how a nonlinear model gets linearised about an operating point.`,
      },
      {
        name: "Series worth knowing",
        latex: tex`\mathrm{e}^{x} = 1 + x + \frac{x^2}{2!} + \ldots \qquad \sin x = x - \frac{x^3}{3!} + \ldots \qquad \cos x = 1 - \frac{x^2}{2!} + \ldots \qquad (1+x)^{n} = 1 + nx + \frac{n(n-1)}{2!}x^2 + \ldots`,
        note: tex`The binomial series needs $|x| < 1$. The other three converge for every $x$.`,
      },
      {
        name: "Small-angle approximations",
        latex: tex`\sin\theta \approx \theta \qquad \tan\theta \approx \theta \qquad \cos\theta \approx 1 - \tfrac{1}{2}\theta^{2}`,
        note: tex`Radians only. This is the step that turns a pendulum into simple harmonic motion, and it quietly assumes $\theta$ stays small.`,
      },
      {
        name: "Trapezium and Simpson's rule",
        latex: tex`\int_a^b f\,\mathrm{d}x \approx \frac{h}{2}\left(f_0 + 2f_1 + \ldots + 2f_{n-1} + f_n\right) \qquad \int_a^b f\,\mathrm{d}x \approx \frac{h}{3}\left(f_0 + 4f_1 + 2f_2 + \ldots + 4f_{n-1} + f_n\right)`,
        symbols: tex`$h = \dfrac{b-a}{n}$, $f_i = f(a + ih)$`,
        note: tex`Simpson's rule needs an even number of strips and alternates $4$ and $2$ between the ends. For the same work it is far more accurate than the trapezium rule.`,
      },
      {
        name: "Newton-Raphson method",
        latex: tex`x_{n+1} = x_n - \frac{f(x_n)}{f'(x_n)}`,
        note: "Converges very fast from a good starting guess, and can run away entirely from a bad one or near a turning point. Sketch the function first.",
      },
    ],
  },
  {
    id: "differential-equations",
    name: "Differential equations",
    description: "First and second order equations, and the damped oscillator every engineering course comes back to.",
    formulas: [
      {
        name: "Separable equations",
        latex: tex`\frac{\mathrm{d}y}{\mathrm{d}x} = f(x)\,g(y) \implies \int\frac{\mathrm{d}y}{g(y)} = \int f(x)\,\mathrm{d}x`,
        note: "Do not lose the constant of integration, and put the initial condition in before simplifying rather than after.",
      },
      {
        name: "Linear first order",
        latex: tex`\frac{\mathrm{d}y}{\mathrm{d}x} + P(x)\,y = Q(x) \qquad \mu = \mathrm{e}^{\int P\,\mathrm{d}x} \qquad y = \frac{1}{\mu}\int \mu\,Q\,\mathrm{d}x`,
        symbols: tex`$\mu$ integrating factor`,
        note: tex`The equation has to be in exactly this form first: the coefficient of $\mathrm{d}y/\mathrm{d}x$ must be $1$.`,
      },
      {
        name: "Growth and decay",
        latex: tex`\frac{\mathrm{d}y}{\mathrm{d}t} = k\,y \implies y = y_0\,\mathrm{e}^{kt}`,
        note: "Cooling, discharge, radioactive decay and population growth are all this one equation.",
      },
      {
        name: "First-order step response",
        latex: tex`\tau\frac{\mathrm{d}y}{\mathrm{d}t} + y = K \implies y = K\left(1 - \mathrm{e}^{-t/\tau}\right)`,
        symbols: tex`$\tau$ time constant (s), $K$ final value`,
        note: tex`$63\,\%$ of the way there after one time constant, $95\,\%$ after three, near enough all of it after five. A charging capacitor and a warming thermocouple follow the same curve.`,
      },
      {
        name: "Linear second order, constant coefficients",
        latex: tex`a\,y'' + b\,y' + c\,y = 0 \qquad a\lambda^2 + b\lambda + c = 0`,
        note: "Solve the auxiliary equation first; its roots decide which of the three forms below the answer takes.",
      },
      {
        name: "The three cases",
        latex: tex`\text{distinct real: } y = A\mathrm{e}^{\lambda_1 t} + B\mathrm{e}^{\lambda_2 t} \qquad \text{repeated: } y = (A + Bt)\,\mathrm{e}^{\lambda t} \qquad \text{complex } \alpha \pm \mathrm{j}\beta: \; y = \mathrm{e}^{\alpha t}\left(A\cos\beta t + B\sin\beta t\right)`,
        note: "Complex roots mean the system oscillates, and a negative real part means the oscillation dies away.",
      },
      {
        name: "Damped oscillator",
        latex: tex`m\ddot{x} + c\dot{x} + kx = 0 \qquad \omega_0 = \sqrt{\frac{k}{m}} \qquad \zeta = \frac{c}{2\sqrt{km}}`,
        symbols: tex`$\omega_0$ undamped natural frequency (rad s⁻¹), $\zeta$ damping ratio (no units), $c$ damping coefficient (N s m⁻¹)`,
        note: tex`$\zeta < 1$ underdamped, so it oscillates; $\zeta = 1$ critically damped, back to rest quickest without overshoot; $\zeta > 1$ overdamped and sluggish. A car suspension sits well under $1$, around $0.2$–$0.5$, trading a little bounce for comfort.`,
      },
      {
        name: "Damped natural frequency",
        latex: tex`\omega_\text{d} = \omega_0\sqrt{1 - \zeta^{2}}`,
        note: "Damping slows the oscillation as well as shrinking it, though for light damping the difference is small.",
      },
      {
        name: "Resonance",
        latex: tex`\omega_\text{r} = \omega_0\sqrt{1 - 2\zeta^{2}}`,
        note: tex`The forcing frequency at which the displacement amplitude peaks. There is a peak at all only while $\zeta < 1/\sqrt{2}$; above that, damping flattens it away.`,
      },
    ],
  },
  {
    id: "statics",
    name: "Statics and rigid bodies",
    description: "Free-body diagrams, equilibrium, trusses, friction, and where the area of a section sits.",
    formulas: [
      {
        name: "Conditions for equilibrium",
        latex: tex`\sum F_x = 0 \qquad \sum F_y = 0 \qquad \sum M = 0`,
        note: "Three equations, so three unknowns at most. Draw the free-body diagram first every time: most statics mistakes are a forgotten force, not bad algebra.",
      },
      {
        name: "Resolving a force",
        latex: tex`F_x = F\cos\theta \qquad F_y = F\sin\theta \qquad F = \sqrt{F_x^2 + F_y^2}`,
        note: tex`Here $\theta$ is measured from the $x$-axis. The component along the axis $\theta$ is measured from always gets $\cos$, so mark the angle on the diagram.`,
      },
      {
        name: "Moment of a force",
        latex: tex`M = F\,d = F\,r\sin\theta`,
        symbols: tex`$d$ perpendicular distance from the pivot to the line of action of the force`,
        note: "Perpendicular distance, not the distance to the point where the force is applied. Taking moments about a point where an unknown acts removes it from the equation.",
      },
      {
        name: "Moment of a couple",
        latex: tex`M = F\,d`,
        symbols: tex`$d$ perpendicular distance between the two equal and opposite forces`,
        note: "A couple has the same moment about every point, so it can be moved anywhere on the body.",
      },
      {
        name: "Static and kinetic friction",
        latex: tex`F_\text{s} \le \mu_\text{s}\,F_\text{N} \qquad F_\text{k} = \mu_\text{k}\,F_\text{N}`,
        symbols: tex`$\mu_\text{s}$ coefficient of static friction, $\mu_\text{k}$ kinetic, $F_\text{N}$ normal contact force`,
        note: tex`Static friction is whatever it needs to be, up to the limit; kinetic friction is fixed. $\mu_\text{k} < \mu_\text{s}$, which is why something slips suddenly rather than gradually.`,
      },
      {
        name: "Angle of friction",
        latex: tex`\tan\varphi = \mu_\text{s}`,
        note: "The steepest slope a block stays on. It does not depend on the mass, which surprises people.",
      },
      {
        name: "Method of joints",
        latex: tex`\text{at each pin: } \sum F_x = 0, \quad \sum F_y = 0`,
        note: "Two equations per joint, so start at a joint with at most two unknown members. Assume every member is in tension; a negative answer then means compression, and you never had to guess.",
      },
      {
        name: "Distributed load",
        latex: tex`W = w\,L`,
        symbols: tex`$w$ load per unit length (N m⁻¹), $L$ length it covers`,
        note: "For taking moments, replace it with its total acting at the centroid of the loaded length, which is the middle for a uniform load.",
      },
      {
        name: "Centroid of a composite area",
        latex: tex`\bar x = \frac{\sum A_i\,\bar x_i}{\sum A_i} \qquad \bar y = \frac{\sum A_i\,\bar y_i}{\sum A_i}`,
        note: "A hole counts as a negative area, which is usually easier than splitting the shape around it.",
      },
      {
        name: "Second moment of area",
        latex: tex`I = \int y^2\,\mathrm{d}A \qquad \text{rectangle: } I = \frac{b\,h^{3}}{12} \qquad \text{circle: } I = \frac{\pi d^{4}}{64}`,
        symbols: tex`$b$ width, $h$ depth in the direction of bending, $d$ diameter`,
        note: "Depth is cubed, so a joist on edge is far stiffer than the same joist laid flat. Both of these are about the centroidal axis.",
      },
      {
        name: "Parallel axis theorem",
        latex: tex`I = I_\text{c} + A\,d^{2}`,
        symbols: tex`$I_\text{c}$ about the centroid, $d$ distance between the two parallel axes`,
        note: "It only works outwards from the centroidal axis. Going between two non-centroidal axes means passing through the centroid on the way.",
      },
    ],
  },
  {
    id: "materials",
    name: "Stress, strain and beams",
    description: "Whether a part will carry its load: stress and strain, stiffness, bending, torsion and buckling.",
    formulas: [
      {
        name: "Direct stress and strain",
        latex: tex`\sigma = \frac{F}{A} \qquad \varepsilon = \frac{\Delta L}{L_0}`,
        symbols: tex`$\sigma$ stress (Pa), $F$ force (N), $A$ cross-sectional area (m²), $\varepsilon$ strain (no units), $L_0$ original length`,
        note: "Strain has no units. Stress in N mm⁻² is the same number as stress in MPa, which is why engineers quote MPa.",
      },
      {
        name: "Young's modulus",
        latex: tex`E = \frac{\sigma}{\varepsilon} \qquad \Delta L = \frac{F\,L_0}{A\,E}`,
        symbols: tex`$E$ Young's modulus (Pa, usually quoted in GPa)`,
        note: "Only in the elastic region, below the limit of proportionality. Past the yield point the material does not come back.",
      },
      {
        name: "Shear stress and modulus",
        latex: tex`\tau = \frac{F}{A} \qquad \gamma = \frac{\Delta x}{h} \qquad G = \frac{\tau}{\gamma}`,
        symbols: tex`$\tau$ shear stress (Pa), $\gamma$ shear strain, $G$ shear modulus (Pa)`,
        note: "The area here is the one parallel to the force, not perpendicular to it as in direct stress.",
      },
      {
        name: "Poisson's ratio",
        latex: tex`\nu = -\frac{\varepsilon_\text{lat}}{\varepsilon_\text{long}} \qquad G = \frac{E}{2(1+\nu)}`,
        note: tex`About $0.3$ for most metals. Stretch a bar and it gets thinner, which is what the minus sign records.`,
      },
      {
        name: "Strain energy",
        latex: tex`U = \tfrac{1}{2}F\,\Delta L = \frac{\sigma^{2}}{2E}\,V`,
        symbols: tex`$V$ volume of the member`,
        note: "The area under the force-extension graph. It is what a spring stores and what a crash structure has to absorb.",
      },
      {
        name: "Thermal strain",
        latex: tex`\varepsilon_\text{th} = \alpha\,\Delta T \qquad \sigma_\text{th} = E\,\alpha\,\Delta T`,
        symbols: tex`$\alpha$ coefficient of linear expansion (K⁻¹)`,
        note: "The stress only appears if the part is stopped from expanding. A fully restrained steel bar builds enormous stress for a modest temperature rise, which is why bridges have expansion joints.",
      },
      {
        name: "Bending stress",
        latex: tex`\sigma = \frac{M\,y}{I} \qquad \sigma_\text{max} = \frac{M}{Z}, \quad Z = \frac{I}{y_\text{max}}`,
        symbols: tex`$M$ bending moment (N m), $y$ distance from the neutral axis, $Z$ section modulus (m³)`,
        note: "Stress is zero at the neutral axis and largest at the surface, which is why the material in the middle of a beam earns its keep least, and why I-sections exist.",
      },
      {
        name: "Beam deflection",
        latex: tex`\text{cantilever, end load: } \delta = \frac{F L^{3}}{3EI} \qquad \text{simply supported, central load: } \delta = \frac{F L^{3}}{48EI} \qquad \text{simply supported, uniform load: } \delta = \frac{5 w L^{4}}{384EI}`,
        note: tex`Length is cubed or to the fourth power, so doubling a span is far worse than doubling the load. $EI$ is the flexural rigidity: to stiffen a beam, deepen the section before changing the material.`,
      },
      {
        name: "Torsion of a circular shaft",
        latex: tex`\frac{T}{J} = \frac{\tau}{r} = \frac{G\,\theta}{L} \qquad J = \frac{\pi d^{4}}{32}`,
        symbols: tex`$T$ torque (N m), $J$ polar second moment of area (m⁴), $\theta$ angle of twist (rad)`,
        note: tex`Only for a circular section. For a circle $J$ is twice $I$, and using one where the other belongs is a common and expensive slip.`,
      },
      {
        name: "Euler buckling",
        latex: tex`F_\text{cr} = \frac{\pi^{2}EI}{L_\text{e}^{2}}`,
        symbols: tex`$L_\text{e}$ effective length: pinned both ends $L$, fixed both ends $0.5L$, fixed one end and free the other $2L$`,
        note: tex`A slender strut buckles long before it reaches its yield stress, and the $I$ here is the smallest one, because it buckles about its weakest axis.`,
      },
      {
        name: "Factor of safety",
        latex: tex`n = \frac{\sigma_\text{yield}}{\sigma_\text{working}}`,
        note: "It covers what the calculation does not know: overload, flaws, corrosion, fatigue. The number comes from the consequences of failure, not from the arithmetic.",
      },
    ],
  },
  {
    id: "fluids",
    name: "Fluid mechanics",
    description: "Pressure in a still fluid, flow through pipes, Bernoulli, and telling laminar flow from turbulent.",
    formulas: [
      {
        name: "Density and pressure",
        latex: tex`\rho = \frac{m}{V} \qquad p = \frac{F}{A}`,
        note: "Pressure is force spread over an area, so the same force on a smaller area bites harder. That is a drawing pin, and it is why a stiletto heel dents a wooden floor that a shoe does not.",
      },
      {
        name: "Hydrostatic pressure",
        latex: tex`p = p_0 + \rho\,g\,h`,
        symbols: tex`$p_0$ pressure at the surface, $h$ depth below it`,
        note: "It depends on depth, not on the shape or the width of the container. Gauge pressure leaves atmospheric out and absolute pressure includes it; gas law calculations need absolute.",
      },
      {
        name: "Force on a submerged surface",
        latex: tex`F = \rho\,g\,\bar h\,A`,
        symbols: tex`$\bar h$ depth of the centroid of the surface`,
        note: "The size of the force uses the centroid, but the force acts below it, because the pressure is greater further down.",
      },
      {
        name: "Buoyancy",
        latex: tex`F_\text{B} = \rho\,g\,V_\text{disp}`,
        symbols: tex`$V_\text{disp}$ volume of fluid displaced`,
        note: "The density is the fluid's, never the object's.",
      },
      {
        name: "Continuity",
        latex: tex`\dot V = A_1 v_1 = A_2 v_2 \qquad \dot m = \rho\,A\,v`,
        note: "Incompressible flow, so a narrower pipe means faster flow. For a gas, use the mass flow form.",
      },
      {
        name: "Bernoulli's equation",
        latex: tex`p + \tfrac{1}{2}\rho v^{2} + \rho\,g\,z = \text{constant}`,
        note: "Along a streamline, steady, incompressible, with no friction and no pump in between. Real pipework breaks the friction condition, which is what the head-loss term repairs.",
      },
      {
        name: "Reynolds number",
        latex: tex`\mathrm{Re} = \frac{\rho\,v\,d}{\mu} = \frac{v\,d}{\nu}`,
        note: tex`No units: it is the ratio of inertial to viscous forces. In a pipe, below about $2300$ is laminar and above about $4000$ turbulent, with the pipe deciding what happens in between.`,
      },
      {
        name: "Viscosity",
        latex: tex`\tau = \mu\,\frac{\mathrm{d}v}{\mathrm{d}y} \qquad \nu = \frac{\mu}{\rho}`,
        symbols: tex`$\mu$ dynamic viscosity (Pa s), $\nu$ kinematic viscosity (m² s⁻¹)`,
        note: "Check which viscosity a formula wants. The two differ by a factor of the density and are easy to mix up.",
      },
      {
        name: "Head loss in a pipe",
        latex: tex`h_\text{f} = f\,\frac{L}{d}\,\frac{v^{2}}{2g}`,
        symbols: tex`$f$ Darcy friction factor, read off a Moody chart`,
        note: tex`Some textbooks use a friction factor four times smaller and write $4f$ in the formula. Check which one your chart is drawn for before you read a value off it.`,
      },
      {
        name: "Laminar flow in a pipe",
        latex: tex`\dot V = \frac{\pi\,\Delta p\,d^{4}}{128\,\mu\,L}`,
        note: "Laminar flow only. Diameter to the fourth power: halving a pipe's diameter cuts the flow to a sixteenth.",
      },
      {
        name: "Drag force",
        latex: tex`F_\text{D} = \tfrac{1}{2}\rho\,v^{2}\,C_\text{D}\,A`,
        symbols: tex`$C_\text{D}$ drag coefficient, $A$ frontal area`,
        note: "It goes with the square of the speed, so the power needed goes with the cube. That is why motorway driving costs so much more fuel than town driving.",
      },
    ],
  },
  {
    id: "thermodynamics",
    name: "Thermodynamics and heat transfer",
    description: "Energy accounting for gases and engines, and the three ways heat gets from one place to another.",
    formulas: [
      {
        name: "First law",
        latex: tex`\Delta U = Q - W`,
        symbols: tex`$Q$ heat into the system, $W$ work done by the system`,
        note: "Watch the sign convention. Engineering counts work out as positive, hence the minus; many physics courses write ΔU = Q + W with work done on the system. Pick one and say which you are using.",
      },
      {
        name: "Ideal gas law",
        latex: tex`pV = nRT = m\,R_\text{s}T`,
        symbols: tex`$R = 8.314$ J mol⁻¹ K⁻¹, $R_\text{s} = R/M$ specific gas constant (J kg⁻¹ K⁻¹)`,
        note: "Absolute pressure and kelvin, always. Celsius in a gas law is the classic way to get an answer wrong by hundreds of per cent.",
      },
      {
        name: "Sensible and latent heat",
        latex: tex`Q = m\,c\,\Delta T \qquad Q = m\,L`,
        symbols: tex`$c$ specific heat capacity (J kg⁻¹ K⁻¹), $L$ specific latent heat (J kg⁻¹)`,
        note: "During a change of state the temperature does not move, so a problem that crosses a phase boundary needs both terms, worked out in stages.",
      },
      {
        name: "Work done by a gas",
        latex: tex`W = \int_{V_1}^{V_2} p\,\mathrm{d}V \qquad \text{constant } p: \; W = p\,\Delta V`,
        note: "The area under the process on a p-V diagram. A constant-volume process does no work at all.",
      },
      {
        name: "Adiabatic process",
        latex: tex`pV^{\gamma} = \text{constant} \qquad \gamma = \frac{c_p}{c_v} \qquad c_p - c_v = R_\text{s}`,
        note: tex`The $pV^{\gamma}$ form needs a reversible adiabatic process of an ideal gas. No heat crosses the boundary, which in practice means it happens fast. $\gamma = 1.40$ for air.`,
      },
      {
        name: "Thermal efficiency",
        latex: tex`\eta = \frac{W_\text{net}}{Q_\text{in}} = 1 - \frac{Q_\text{out}}{Q_\text{in}}`,
        note: "Always less than one, and the waste heat has to go somewhere real.",
      },
      {
        name: "Carnot efficiency",
        latex: tex`\eta_\text{C} = 1 - \frac{T_\text{C}}{T_\text{H}}`,
        note: "Kelvin only. It is the ceiling no engine working between those two temperatures can beat, so a quoted efficiency above it means there is an error somewhere.",
      },
      {
        name: "Coefficient of performance",
        latex: tex`\text{COP}_\text{fridge} = \frac{Q_\text{C}}{W} \qquad \text{COP}_\text{heat pump} = \frac{Q_\text{H}}{W}`,
        note: "Routinely greater than one, which is not a broken first law: the device moves heat rather than making it.",
      },
      {
        name: "Conduction",
        latex: tex`\dot Q = -k\,A\,\frac{\mathrm{d}T}{\mathrm{d}x} \qquad \dot Q = \frac{k\,A\,\Delta T}{d}`,
        symbols: tex`$k$ thermal conductivity (W m⁻¹ K⁻¹), $d$ thickness`,
        note: "The minus sign says heat flows down the temperature gradient. The second form is the steady state through a flat wall.",
      },
      {
        name: "Thermal resistance",
        latex: tex`R = \frac{d}{k\,A} \qquad \dot Q = \frac{\Delta T}{\sum R}`,
        note: "Layers in a wall add up like resistors in series, which is the easiest way to handle a composite wall.",
      },
      {
        name: "Convection",
        latex: tex`\dot Q = h\,A\left(T_\text{s} - T_\infty\right)`,
        symbols: tex`$h$ heat transfer coefficient (W m⁻² K⁻¹), $T_\text{s}$ surface, $T_\infty$ bulk fluid`,
        note: tex`$h$ is not a material property: it depends on the fluid, the geometry and how fast the fluid is moving.`,
      },
      {
        name: "Radiation",
        latex: tex`\dot Q = \varepsilon\,\sigma\,A\left(T^{4} - T_\text{surr}^{4}\right)`,
        symbols: tex`$\varepsilon$ emissivity, between $0$ and $1$; $\sigma = 5.670 \times 10^{-8}$ W m⁻² K⁻⁴`,
        note: "Kelvin, to the fourth power. At room temperature it's comparable to natural convection, and in a furnace it dominates.",
      },
      {
        name: "Steady-flow energy equation",
        latex: tex`\dot Q - \dot W = \dot m\left[\left(h_2 - h_1\right) + \tfrac{1}{2}\left(v_2^{2} - v_1^{2}\right) + g\left(z_2 - z_1\right)\right]`,
        symbols: tex`$h$ specific enthalpy (J kg⁻¹)`,
        note: "The first law for something flowing through a turbine, a pump or a heat exchanger. The kinetic and potential terms are usually small enough to drop, but say that you dropped them.",
      },
    ],
  },
  {
    id: "circuits",
    name: "DC and AC circuits",
    description: "Ohm's law and Kirchhoff, then what changes once the current alternates.",
    formulas: [
      {
        name: "Ohm's law",
        latex: tex`V = I\,R`,
        symbols: tex`$V$ voltage (V), $I$ current (A), $R$ resistance (Ω). German textbooks write $U = R\,I$.`,
        note: "Only for an ohmic conductor at constant temperature. A filament lamp and a diode do not obey it, which is exactly why their I-V graphs are curved rather than straight.",
      },
      {
        name: "Resistors in series and parallel",
        latex: tex`R_\text{s} = \sum R_i \qquad \frac{1}{R_\text{p}} = \sum \frac{1}{R_i}`,
        note: "For two in parallel it is the product over the sum. A parallel total is always smaller than the smallest resistor in it, which is a free check on your answer.",
      },
      {
        name: "Kirchhoff's laws",
        latex: tex`\sum I_\text{in} = \sum I_\text{out} \qquad \sum V = 0 \text{ around any loop}`,
        note: "Current is conserved at a junction, and voltages round a closed loop cancel. Choose a direction for each current, keep to it, and let a negative answer mean you guessed the other way.",
      },
      {
        name: "Potential divider",
        latex: tex`V_\text{out} = V_\text{in}\,\frac{R_2}{R_1 + R_2}`,
        note: "Only while nothing much is drawn from the output. A load in parallel with R₂ changes the answer, which is why a divider makes a poor power supply.",
      },
      {
        name: "Electrical power",
        latex: tex`P = V\,I = I^{2}R = \frac{V^{2}}{R}`,
        note: "The middle form is the one for heat lost in a cable, and it goes with the square of the current. That is the reason transmission runs at high voltage.",
      },
      {
        name: "Resistivity",
        latex: tex`R = \frac{\rho\,L}{A}`,
        symbols: tex`$\rho$ resistivity (Ω m)`,
        note: "Same symbol as density, different quantity. Context is what tells them apart.",
      },
      {
        name: "Capacitance",
        latex: tex`C = \frac{Q}{V} \qquad E = \tfrac{1}{2}C\,V^{2}`,
        note: tex`Charge stored per volt. The energy is $\tfrac{1}{2}QV$ and not $QV$, because the voltage climbs from zero as the charge goes on.`,
      },
      {
        name: "Capacitors in series and parallel",
        latex: tex`\frac{1}{C_\text{s}} = \sum \frac{1}{C_i} \qquad C_\text{p} = \sum C_i`,
        note: "The opposite way round to resistors. Worth saying out loud the first few times.",
      },
      {
        name: "RC charging and discharging",
        latex: tex`V = V_0\left(1 - \mathrm{e}^{-t/RC}\right) \qquad V = V_0\,\mathrm{e}^{-t/RC} \qquad \tau = RC`,
        note: "The same time constant either way. This is the first-order step response wearing electrical clothes.",
      },
      {
        name: "Inductance",
        latex: tex`V_L = L\,\frac{\mathrm{d}I}{\mathrm{d}t} \qquad E = \tfrac{1}{2}L\,I^{2}`,
        symbols: tex`$V_L$ voltage across the inductor, the one you use in circuit analysis`,
        note: tex`The minus sign you'll see elsewhere belongs to the induced emf, $\varepsilon = -L\,\mathrm{d}I/\mathrm{d}t$. That's Lenz's law: the induced emf opposes the change that caused it.`,
      },
      {
        name: "RMS values",
        latex: tex`V_\text{rms} = \frac{V_\text{peak}}{\sqrt{2}} \qquad I_\text{rms} = \frac{I_\text{peak}}{\sqrt{2}}`,
        note: "Sinusoids only. Mains quoted as 230 V is the rms value; the peak is about 325 V, and that is what the insulation has to survive.",
      },
      {
        name: "Reactance",
        latex: tex`X_L = \omega L \qquad X_C = \frac{1}{\omega C} \qquad \omega = 2\pi f`,
        note: "An inductor blocks high frequencies and a capacitor blocks low ones. Both store energy rather than dissipating it.",
      },
      {
        name: "Impedance",
        latex: tex`\underline{Z} = R + \mathrm{j}\left(X_L - X_C\right) \qquad |Z| = \sqrt{R^{2} + \left(X_L - X_C\right)^{2}} \qquad \varphi = \arctan\frac{X_L - X_C}{R}`,
        note: "Ohm's law still works, with impedance in place of resistance. Impedances combine in series and parallel exactly like resistors, as complex numbers rather than as magnitudes.",
      },
      {
        name: "AC power and power factor",
        latex: tex`P = V_\text{rms}\,I_\text{rms}\cos\varphi \qquad S = V_\text{rms}\,I_\text{rms} \qquad Q = S\sin\varphi`,
        symbols: tex`$P$ real power (W), $S$ apparent power (VA), $Q$ reactive power (var), $\cos\varphi$ power factor`,
        note: "Only the real power does anything useful. A poor power factor still costs current in the cables, which is why industrial users get charged for it.",
      },
      {
        name: "Series resonance",
        latex: tex`f_0 = \frac{1}{2\pi\sqrt{LC}}`,
        note: tex`At $f_0$ the two reactances cancel, the impedance is purely $R$, and the current peaks. It is the same algebra as the mechanical resonance on the differential equations card.`,
      },
      {
        name: "Thévenin equivalent",
        latex: tex`V_\text{Th} = V_\text{oc} \qquad R_\text{Th} = \frac{V_\text{oc}}{I_\text{sc}}`,
        note: "Any network of sources and resistors, seen from two terminals, is one source behind one resistor. It turns a messy circuit into something you can reason about.",
      },
    ],
  },
  {
    id: "constants",
    name: "Constants and material values",
    description:
      "Values worth having to hand, rounded to four significant figures. The material values are typical ones for checking an answer is sensible, not design data: a real design uses the datasheet.",
    formulas: [
      {
        name: "Acceleration of free fall",
        latex: tex`g = 9.81\ \text{m s}^{-2}`,
        note: "It varies by about half a per cent between the equator and the poles, so this one value is plenty for anything you will be set.",
      },
      {
        name: "Molar gas constant",
        latex: tex`R = 8.314\ \text{J mol}^{-1}\,\text{K}^{-1}`,
        note: tex`The same constant as Boltzmann's, counted per mole instead of per particle: $R = N_\text{A}\,k_\text{B}$.`,
      },
      {
        name: "Air as an ideal gas",
        latex: tex`R_\text{s} = 287\ \text{J kg}^{-1}\,\text{K}^{-1} \qquad \gamma = 1.40`,
        note: "Good enough for compressed air, ventilation and engine problems. Steam and refrigerants are nowhere near ideal and need tables instead.",
      },
      {
        name: "Avogadro constant",
        latex: tex`N_\text{A} = 6.022 \times 10^{23}\ \text{mol}^{-1}`,
        note: "The number of particles in a mole. It is what turns a mass you can weigh into a count of molecules.",
      },
      {
        name: "Boltzmann constant",
        latex: tex`k_\text{B} = 1.381 \times 10^{-23}\ \text{J K}^{-1}`,
        note: tex`The bridge between temperature and the energy of a single particle: the average translational energy of one is $\tfrac{3}{2}k_\text{B}T$.`,
      },
      {
        name: "Stefan-Boltzmann constant",
        latex: tex`\sigma = 5.670 \times 10^{-8}\ \text{W m}^{-2}\,\text{K}^{-4}`,
        note: "Tiny, but it multiplies the fourth power of the temperature, so radiation goes from ignorable to dominant over a fairly short stretch of heating.",
      },
      {
        name: "Elementary charge",
        latex: tex`e = 1.602 \times 10^{-19}\ \text{C}`,
        note: "The charge on one proton, and minus the charge on one electron. One electronvolt is this many joules, which is where that unit comes from.",
      },
      {
        name: "Speed of light in vacuum",
        latex: tex`c = 2.998 \times 10^{8}\ \text{m s}^{-1}`,
        note: "Exact by definition, because the metre is defined from it; rounded here like everything else on this card. A signal down a cable manages roughly two thirds of it.",
      },
      {
        name: "Standard atmosphere",
        latex: tex`p_\text{atm} = 1.013 \times 10^{5}\ \text{Pa}`,
        note: "Sea level, and the zero point for gauge pressure: an absolute pressure is this plus whatever the gauge reads.",
      },
      {
        name: "Temperature conversion",
        latex: tex`T/\text{K} = \vartheta/^\circ\text{C} + 273.15`,
        note: "A temperature difference is the same number in kelvin and in degrees Celsius, so a specific heat calculation needs no conversion. An absolute temperature does.",
      },
      {
        name: "Young's modulus, typical",
        latex: tex`E_\text{steel} \approx 210\ \text{GPa} \qquad E_\text{aluminium} \approx 70\ \text{GPa} \qquad E_\text{concrete} \approx 30\ \text{GPa}`,
        note: "Every structural steel has much the same stiffness. What alloying and heat treatment change is the strength, not E.",
      },
      {
        name: "Density, typical",
        latex: tex`\rho_\text{steel} \approx 7850\ \text{kg m}^{-3} \qquad \rho_\text{aluminium} \approx 2700\ \text{kg m}^{-3} \qquad \rho_\text{water} = 1000\ \text{kg m}^{-3} \qquad \rho_\text{air} \approx 1.20\ \text{kg m}^{-3}`,
        note: "Water and air at about 20 °C and atmospheric pressure.",
      },
      {
        name: "Water and air properties",
        latex: tex`c_\text{water} = 4180\ \text{J kg}^{-1}\,\text{K}^{-1} \qquad \mu_\text{water} \approx 1.00 \times 10^{-3}\ \text{Pa s} \qquad \mu_\text{air} \approx 1.81 \times 10^{-5}\ \text{Pa s}`,
        note: "At about 20 °C. Viscosity changes sharply with temperature, so a Reynolds number needs the value at the right one.",
      },
    ],
  },
];
