// Reads a function the way a student writes it -- "y = 2x^2 - 3x + 1",
// "f(x) = sin x / x", "√(x+1)", "|x| - 2" -- into something a graph can call.
//
// Written out by hand rather than handed to eval or new Function: what is
// typed here is saved and drawn again whenever the page opens, so it must
// never be able to run as code. Only numbers, x, the names below and
// arithmetic can come out of it.

export type Fn = (x: number) => number;

export type ReadResult =
  | { ok: true; fn: Fn }
  | { ok: false; reason: "empty" | "unreadable" | "unclosed" }
  | { ok: false; reason: "unknownName"; name: string };

const FUNCTIONS: Record<string, Fn> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v), cosec: (v) => 1 / Math.sin(v), cot: (v) => 1 / Math.tan(v),
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  // ln is the natural log and log is base 10, as on a school calculator.
  ln: Math.log, log: Math.log10, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };
// Longest first, so "sinh" is not read as "sin" then "h", nor "exp" as "e".
const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), "x"].sort((a, b) => b.length - a.length);

type Token =
  | { type: "number"; value: number }
  | { type: "name"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" | "(" | ")" | "|" };

class Unreadable extends Error {
  constructor(public reason: "unreadable" | "unclosed" | "unknownName", public name = "") {
    super(reason);
  }
}

// The symbols a phone keyboard or a copy from a textbook brings with it.
const SYMBOLS: Record<string, string> = { "−": "-", "–": "-", "×": "*", "·": "*", "⋅": "*", "÷": "/", "π": "pi", "√": "sqrt", "²": "^2", "³": "^3", "[": "(", "]": ")", "{": "(", "}": ")" };

function tokens(text: string): Token[] {
  // German students write decimals with a comma, as their schoolbooks do:
  // "0,5x^2" is 0.5x^2. Only a comma between two digits, since nothing else
  // here takes a comma that could be mistaken for one.
  const decimals = text.replace(/(?<=\d),(?=\d)/g, ".");
  const source = [...decimals].map((c) => SYMBOLS[c] ?? c).join("").toLowerCase();
  const out: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(source.slice(i));
      if (!m) throw new Unreadable("unreadable");
      out.push({ type: "number", value: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/.test(c)) {
      const name = NAMES.find((n) => source.startsWith(n, i));
      if (!name) throw new Unreadable("unknownName", /^[a-z]+/.exec(source.slice(i))![0]);
      out.push({ type: "name", value: name });
      i += name.length;
    } else if ("+-*/^()|".includes(c)) {
      out.push({ type: "op", value: c as "+" });
      i++;
    } else {
      throw new Unreadable("unreadable");
    }
  }
  return out;
}

/** Turns what was typed into a function of x, or says why it cannot. */
export function readFunction(typed: string): ReadResult {
  // "y =", "f(x) =", "g(x)=" in front are how it is written, not part of it.
  const body = typed.replace(/^\s*(?:y|[a-z]\s*\(\s*x\s*\))\s*=/i, "").trim();
  if (!body) return { ok: false, reason: "empty" };

  let list: Token[];
  try {
    list = tokens(body);
  } catch (e) {
    const u = e as Unreadable;
    return u.reason === "unknownName" ? { ok: false, reason: "unknownName", name: u.name } : { ok: false, reason: "unreadable" };
  }

  let at = 0;
  // Inside |...| a "|" closes, so it must not start a new one.
  let barsOpen = 0;
  const peek = () => list[at];
  const isOp = (v: string) => peek()?.type === "op" && peek()!.value === v;

  const isFunctionName = () => {
    const t = peek();
    return t?.type === "name" && t.value in FUNCTIONS;
  };

  // Where a value can begin without an operator in front: 2x, 3(x+1), x sin x, (x+1)(x-1).
  const startsValue = () => {
    const t = peek();
    if (!t) return false;
    if (t.type !== "op") return true;
    return t.value === "(" || (t.value === "|" && barsOpen === 0);
  };

  function sum(): Fn {
    let left = product();
    while (isOp("+") || isOp("-")) {
      const op = (list[at++] as { value: string }).value;
      const a = left;
      const b = product();
      left = op === "+" ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return left;
  }

  function product(): Fn {
    let left = signed();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = (list[at++] as { value: string }).value;
        const a = left;
        const b = signed();
        left = op === "*" ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
      } else if (startsValue()) {
        const a = left;
        const b = power();
        left = (x) => a(x) * b(x);
      } else {
        return left;
      }
    }
  }

  // -x^2 is -(x^2), as everyone means it.
  function signed(): Fn {
    if (isOp("-")) {
      at++;
      const a = signed();
      return (x) => -a(x);
    }
    if (isOp("+")) {
      at++;
      return signed();
    }
    return power();
  }

  // Right to left: 2^3^2 is 2^9.
  //
  // An exponent without brackets is one value, so e^2x is e^2 times x, the
  // way calculators and CAS read it too. Reading it as e^(2x) would make
  // x^2x mean x^(2x), which is just as often not what was meant, so the help
  // under the box asks for brackets instead: e^(2x).
  function power(): Fn {
    const base = value();
    if (!isOp("^")) return base;
    at++;
    const exponent = signed();
    return (x) => Math.pow(base(x), exponent(x));
  }

  function value(): Fn {
    const t = list[at++];
    if (!t) throw new Unreadable("unreadable");
    if (t.type === "number") return () => t.value;
    if (t.type === "name") {
      if (t.value === "x") return (x) => x;
      if (t.value in CONSTANTS) {
        const c = CONSTANTS[t.value];
        return () => c;
      }
      const f = FUNCTIONS[t.value];
      // sin(x)^2 is (sin x)^2; sin x^2 is sin(x^2), as written in textbooks.
      if (isOp("(")) {
        const arg = value();
        return (x) => f(arg(x));
      }
      // Without brackets the argument is the whole run of factors after the
      // name, as in a textbook: sin 2x is sin(2x), sin 2πx is sin(2πx). It
      // used to be just the next value, so sin 2x drew sin(2)·x -- a straight
      // line where the student expected a wave. The run stops at + and -, at
      // * and / written out, and at the next function's name, so sin x cos x
      // is still sin(x)·cos(x) and sin x / x is still sin(x)/x.
      let arg = signed();
      while (startsValue() && !isFunctionName()) {
        const a = arg;
        const b = power();
        arg = (x) => a(x) * b(x);
      }
      const whole = arg;
      return (x) => f(whole(x));
    }
    if (t.value === "(") {
      const inner = sum();
      if (!isOp(")")) throw new Unreadable("unclosed");
      at++;
      return inner;
    }
    if (t.value === "|") {
      barsOpen++;
      const inner = sum();
      barsOpen--;
      if (!isOp("|")) throw new Unreadable("unclosed");
      at++;
      return (x) => Math.abs(inner(x));
    }
    throw new Unreadable("unreadable");
  }

  try {
    const fn = sum();
    if (at < list.length) throw new Unreadable("unreadable"); // a stray ")" or a dangling operator
    return { ok: true, fn };
  } catch (e) {
    return { ok: false, reason: (e as Unreadable).reason === "unclosed" ? "unclosed" : "unreadable" };
  }
}
