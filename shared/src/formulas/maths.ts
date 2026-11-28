import type { FormulaTopic } from "./types.js";

// String.raw keeps LaTeX readable: \frac instead of \\frac. Inside these
// templates never write a dollar sign directly before an opening brace, which
// JavaScript would read as ${...} interpolation.
const tex = String.raw;

export const MATHS_FORMULAS: FormulaTopic[] = [
  {
    id: "algebra",
    name: "Algebra and equations",
    description: "Expanding, factorising, powers, logarithms and quadratic equations.",
    formulas: [
      { name: "Binomial expansions", latex: tex`(a \pm b)^2 = a^2 \pm 2ab + b^2` },
      { name: "Difference of two squares", latex: tex`a^2 - b^2 = (a + b)(a - b)` },
      {
        name: "Quadratic formula",
        latex: tex`ax^2 + bx + c = 0 \;\Rightarrow\; x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
        note: tex`For $x^2 + px + q = 0$ the same result is $x = -\frac{p}{2} \pm \sqrt{\left(\frac{p}{2}\right)^2 - q}$.`,
      },
      {
        name: "Discriminant",
        latex: tex`\Delta = b^2 - 4ac`,
        note: tex`$\Delta > 0$: two real roots. $\Delta = 0$: one repeated root. $\Delta < 0$: no real roots.`,
      },
      { name: "Vieta's formulas", latex: tex`x_1 + x_2 = -\frac{b}{a} \qquad x_1 x_2 = \frac{c}{a}` },
      {
        name: "Laws of powers",
        latex: tex`a^m a^n = a^{m+n} \qquad \frac{a^m}{a^n} = a^{m-n} \qquad (a^m)^n = a^{mn}`,
      },
      { name: "Negative and fractional powers", latex: tex`a^{-n} = \frac{1}{a^n} \qquad a^{\frac{m}{n}} = \sqrt[n]{a^m}` },
      {
        name: "Laws of logarithms",
        latex: tex`\log_b(xy) = \log_b x + \log_b y \qquad \log_b\frac{x}{y} = \log_b x - \log_b y \qquad \log_b x^r = r\log_b x`,
        note: tex`There is no rule for $\log_b(x + y)$.`,
      },
      { name: "Logarithm and power", latex: tex`y = b^x \iff x = \log_b y \qquad e^{\ln x} = x` },
      { name: "Change of base", latex: tex`\log_b x = \frac{\ln x}{\ln b}` },
    ],
  },
  {
    id: "functions",
    name: "Functions and graphs",
    description: "Straight lines, parabolas, exponential growth and decay.",
    formulas: [
      {
        name: "Straight line",
        latex: tex`y = mx + c`,
        symbols: tex`$m$ gradient, $c$ intercept on the $y$-axis`,
      },
      { name: "Gradient through two points", latex: tex`m = \frac{y_2 - y_1}{x_2 - x_1}` },
      { name: "Line through a point", latex: tex`y - y_1 = m(x - x_1)` },
      {
        name: "Perpendicular lines",
        latex: tex`m_1 m_2 = -1`,
        note: "Parallel lines have equal gradients.",
      },
      { name: "Distance between two points", latex: tex`d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}` },
      {
        name: "Parabola in vertex form",
        latex: tex`f(x) = a(x - h)^2 + k`,
        symbols: tex`Vertex at $(h, k)$. Opens upwards when $a > 0$.`,
      },
      {
        name: "Exponential growth and decay",
        latex: tex`N(t) = N_0\, e^{kt} = N_0\, q^t`,
        symbols: tex`$N_0$ value at $t = 0$, $k$ growth constant (negative for decay), $q = e^k$ growth factor per unit of time`,
      },
      {
        name: "Doubling time and half-life",
        latex: tex`T_2 = \frac{\ln 2}{k} \qquad T_{1/2} = \frac{\ln 2}{|k|}`,
      },
      {
        name: "Transformations",
        latex: tex`y = a\,f\big(b(x - c)\big) + d`,
        note: tex`Stretch by $a$ vertically and by $\frac{1}{b}$ horizontally, then shift $c$ to the right and $d$ up.`,
      },
    ],
  },
  {
    id: "trigonometry",
    name: "Trigonometry",
    description: "Right-angled and general triangles, radians and trigonometric identities.",
    formulas: [
      {
        name: "Right-angled triangle",
        latex: tex`\sin\alpha = \frac{\text{opposite}}{\text{hypotenuse}} \qquad \cos\alpha = \frac{\text{adjacent}}{\text{hypotenuse}} \qquad \tan\alpha = \frac{\text{opposite}}{\text{adjacent}}`,
      },
      { name: "Pythagoras", latex: tex`a^2 + b^2 = c^2`, symbols: tex`$c$ is the hypotenuse` },
      { name: "Pythagorean identity", latex: tex`\sin^2\theta + \cos^2\theta = 1 \qquad \tan\theta = \frac{\sin\theta}{\cos\theta}` },
      {
        name: "Sine rule",
        latex: tex`\frac{a}{\sin A} = \frac{b}{\sin B} = \frac{c}{\sin C}`,
        note: "Given two sides and a non-included angle there can be two possible triangles.",
      },
      { name: "Cosine rule", latex: tex`a^2 = b^2 + c^2 - 2bc\cos A` },
      { name: "Area of a triangle", latex: tex`A = \tfrac{1}{2}ab\sin C` },
      {
        name: "Radians",
        latex: tex`\pi\ \text{rad} = 180^\circ`,
        note: "Calculus with trigonometric functions only works in radians.",
      },
      { name: "Arc length and sector area", latex: tex`s = r\theta \qquad A = \tfrac{1}{2}r^2\theta`, symbols: tex`$\theta$ in radians` },
      { name: "Compound angles", latex: tex`\sin(A \pm B) = \sin A\cos B \pm \cos A\sin B \qquad \cos(A \pm B) = \cos A\cos B \mp \sin A\sin B` },
      {
        name: "Double angles",
        latex: tex`\sin 2A = 2\sin A\cos A \qquad \cos 2A = \cos^2 A - \sin^2 A = 1 - 2\sin^2 A`,
      },
      {
        name: "General sine function",
        latex: tex`f(x) = a\sin\big(b(x - c)\big) + d`,
        symbols: tex`Amplitude $|a|$, period $\frac{2\pi}{|b|}$, phase shift $c$, midline $y = d$`,
      },
    ],
  },
  {
    id: "sequences",
    name: "Sequences and series",
    description: "Arithmetic and geometric sequences, sums and the binomial theorem.",
    formulas: [
      { name: "Arithmetic sequence", latex: tex`a_n = a_1 + (n - 1)d`, symbols: tex`$d$ common difference` },
      { name: "Arithmetic series", latex: tex`S_n = \frac{n}{2}(a_1 + a_n) = \frac{n}{2}\big(2a_1 + (n - 1)d\big)` },
      { name: "Geometric sequence", latex: tex`a_n = a_1 r^{\,n-1}`, symbols: tex`$r$ common ratio` },
      { name: "Geometric series", latex: tex`S_n = a_1\,\frac{1 - r^n}{1 - r} \quad (r \neq 1)` },
      {
        name: "Infinite geometric series",
        latex: tex`S_\infty = \frac{a_1}{1 - r}`,
        note: tex`Only converges when $|r| < 1$.`,
      },
      { name: "Sum of the first n integers", latex: tex`\sum_{k=1}^{n} k = \frac{n(n+1)}{2}` },
      { name: "Binomial coefficient", latex: tex`\binom{n}{k} = \frac{n!}{k!\,(n-k)!}` },
      { name: "Binomial theorem", latex: tex`(a + b)^n = \sum_{k=0}^{n} \binom{n}{k} a^{n-k} b^k` },
    ],
  },
  {
    id: "differentiation",
    name: "Differentiation",
    description: "Derivatives, the rules for combining them, tangents and turning points.",
    formulas: [
      { name: "Definition of the derivative", latex: tex`f'(x) = \lim_{h \to 0} \frac{f(x + h) - f(x)}{h}` },
      { name: "Power rule", latex: tex`\frac{d}{dx}\,x^n = n\,x^{n-1}`, note: tex`Holds for any real $n$, including negative and fractional powers.` },
      {
        name: "Standard derivatives",
        latex: tex`(e^x)' = e^x \qquad (\ln x)' = \frac{1}{x} \qquad (\sin x)' = \cos x \qquad (\cos x)' = -\sin x`,
      },
      { name: "Exponential with any base", latex: tex`(a^x)' = a^x \ln a` },
      { name: "Product rule", latex: tex`(uv)' = u'v + uv'` },
      { name: "Quotient rule", latex: tex`\left(\frac{u}{v}\right)' = \frac{u'v - uv'}{v^2}` },
      { name: "Chain rule", latex: tex`\big(f(g(x))\big)' = f'\big(g(x)\big)\cdot g'(x)` },
      { name: "Tangent at x = a", latex: tex`y = f(a) + f'(a)(x - a)` },
      { name: "Normal at x = a", latex: tex`y = f(a) - \frac{1}{f'(a)}(x - a)`, note: tex`Needs $f'(a) \neq 0$. Where the tangent is horizontal, the normal is the vertical line $x = a$.` },
      {
        name: "Turning points",
        latex: tex`f'(x_0) = 0 \qquad f''(x_0) > 0 \Rightarrow \text{minimum} \qquad f''(x_0) < 0 \Rightarrow \text{maximum}`,
        note: tex`If $f''(x_0) = 0$ the test says nothing: check the sign of $f'$ either side.`,
      },
      {
        name: "Point of inflection",
        latex: tex`f''(x_0) = 0 \ \text{and}\ f''\ \text{changes sign at}\ x_0`,
        note: tex`$f''(x_0) = 0$ alone is not enough: $f(x) = x^4$ has $f''(0) = 0$ but no inflection.`,
      },
    ],
  },
  {
    id: "integration",
    name: "Integration",
    description: "Antiderivatives, definite integrals, areas and volumes.",
    formulas: [
      {
        name: "Power rule",
        latex: tex`\int x^n\,dx = \frac{x^{n+1}}{n+1} + C \quad (n \neq -1)`,
      },
      {
        name: "Standard integrals",
        latex: tex`\int \frac{1}{x}\,dx = \ln|x| + C \qquad \int e^{kx}\,dx = \frac{1}{k}e^{kx} + C`,
      },
      {
        name: "Trigonometric integrals",
        latex: tex`\int \sin x\,dx = -\cos x + C \qquad \int \cos x\,dx = \sin x + C`,
      },
      {
        name: "Fundamental theorem of calculus",
        latex: tex`\int_a^b f(x)\,dx = F(b) - F(a) \qquad \text{where } F' = f`,
      },
      { name: "Linear substitution", latex: tex`\int f(ax + b)\,dx = \frac{1}{a}F(ax + b) + C`, symbols: tex`$F$ an antiderivative of $f$, $a \neq 0$` },
      { name: "Integration by parts", latex: tex`\int u\,v'\,dx = u\,v - \int u'\,v\,dx` },
      {
        name: "Integration by substitution",
        latex: tex`\int f\big(g(x)\big)\,g'(x)\,dx = \int f(u)\,du \qquad \text{with } u = g(x)`,
        note: "For a definite integral, change the limits too.",
      },
      {
        name: "Area between two curves",
        latex: tex`A = \int_a^b \big|f(x) - g(x)\big|\,dx`,
        note: "Where the curves cross inside the interval, split the integral at the crossing points.",
      },
      { name: "Mean value of a function", latex: tex`\bar{f} = \frac{1}{b - a}\int_a^b f(x)\,dx` },
      { name: "Volume of revolution about the x-axis", latex: tex`V = \pi\int_a^b \big(f(x)\big)^2\,dx` },
    ],
  },
  {
    id: "vectors",
    name: "Vectors and analytic geometry",
    description: "Vector arithmetic, lines and planes in space, angles and distances.",
    formulas: [
      { name: "Magnitude", latex: tex`|\vec a| = \sqrt{a_1^2 + a_2^2 + a_3^2}` },
      { name: "Vector between two points", latex: tex`\overrightarrow{AB} = \vec b - \vec a` },
      { name: "Midpoint", latex: tex`\vec m = \tfrac{1}{2}(\vec a + \vec b)` },
      {
        name: "Scalar (dot) product",
        latex: tex`\vec a \cdot \vec b = a_1b_1 + a_2b_2 + a_3b_3 = |\vec a|\,|\vec b|\cos\theta`,
        note: tex`$\vec a \cdot \vec b = 0$ means the vectors are perpendicular.`,
      },
      { name: "Angle between vectors", latex: tex`\cos\theta = \frac{\vec a \cdot \vec b}{|\vec a|\,|\vec b|}` },
      {
        name: "Vector (cross) product",
        latex: tex`\vec a \times \vec b = \begin{pmatrix} a_2b_3 - a_3b_2 \\ a_3b_1 - a_1b_3 \\ a_1b_2 - a_2b_1 \end{pmatrix}`,
        note: tex`Perpendicular to both. Its length $|\vec a||\vec b|\sin\theta$ is the area of the parallelogram they span.`,
      },
      { name: "Equation of a line", latex: tex`\vec x = \vec p + \lambda\,\vec u`, symbols: tex`$\vec p$ position vector of a point on the line, $\vec u$ direction vector` },
      { name: "Plane in parametric form", latex: tex`\vec x = \vec p + \lambda\,\vec u + \mu\,\vec v` },
      {
        name: "Plane in normal and coordinate form",
        latex: tex`\vec n \cdot (\vec x - \vec p) = 0 \iff n_1x_1 + n_2x_2 + n_3x_3 = d`,
        symbols: tex`$\vec n$ normal vector, $d = \vec n \cdot \vec p$`,
      },
      {
        name: "Distance from a point to a plane",
        latex: tex`d = \frac{|n_1q_1 + n_2q_2 + n_3q_3 - d_0|}{|\vec n|}`,
        symbols: tex`Point $Q(q_1, q_2, q_3)$, plane $n_1x_1 + n_2x_2 + n_3x_3 = d_0$`,
      },
      {
        name: "Angle between a line and a plane",
        latex: tex`\sin\varphi = \frac{|\vec u \cdot \vec n|}{|\vec u|\,|\vec n|}`,
        note: "Sine, not cosine: the normal is at right angles to the plane.",
      },
    ],
  },
  {
    id: "probability",
    name: "Probability and statistics",
    description: "Rules of probability, random variables, the binomial and normal distributions.",
    formulas: [
      { name: "Addition rule", latex: tex`P(A \cup B) = P(A) + P(B) - P(A \cap B)` },
      { name: "Complement", latex: tex`P(\bar A) = 1 - P(A)` },
      { name: "Conditional probability", latex: tex`P(A \mid B) = \frac{P(A \cap B)}{P(B)}` },
      {
        name: "Independence",
        latex: tex`P(A \cap B) = P(A)\cdot P(B)`,
        note: "Independent is not the same as mutually exclusive: exclusive events with non-zero probability are never independent.",
      },
      { name: "Bayes' theorem", latex: tex`P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}` },
      { name: "Mean of data", latex: tex`\bar x = \frac{1}{n}\sum_{i=1}^{n} x_i` },
      { name: "Expected value", latex: tex`E(X) = \mu = \sum_i x_i\,P(X = x_i)` },
      {
        name: "Variance and standard deviation",
        latex: tex`\operatorname{Var}(X) = \sum_i (x_i - \mu)^2 P(X = x_i) = E(X^2) - \mu^2 \qquad \sigma = \sqrt{\operatorname{Var}(X)}`,
      },
      { name: "Counting arrangements", latex: tex`n! \qquad \frac{n!}{(n-k)!} \ \text{ordered} \qquad \binom{n}{k} \ \text{unordered}`, note: tex`Choosing $k$ from $n$ without replacement.` },
      {
        name: "Binomial distribution",
        latex: tex`P(X = k) = \binom{n}{k} p^k (1 - p)^{n-k}`,
        symbols: tex`$n$ trials, $p$ probability of success in each`,
        note: "Needs a fixed number of independent trials with the same probability of success.",
      },
      { name: "Binomial mean and variance", latex: tex`\mu = np \qquad \sigma^2 = np(1 - p)` },
      { name: "Standardising a normal variable", latex: tex`Z = \frac{X - \mu}{\sigma}` },
      {
        name: "Sigma rules for the normal distribution",
        latex: tex`P(|X - \mu| \le \sigma) \approx 0.683 \qquad P(|X - \mu| \le 2\sigma) \approx 0.954 \qquad P(|X - \mu| \le 3\sigma) \approx 0.997`,
      },
    ],
  },
];
