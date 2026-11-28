import { describe, expect, it } from "vitest";
import { readFunction } from "./mathFunction";

const at = (typed: string, x: number) => {
  const read = readFunction(typed);
  if (!read.ok) throw new Error(`could not read ${typed}: ${read.reason}`);
  return read.fn(x);
};

describe("reading a function as a student writes it", () => {
  it("reads the usual school polynomials, with or without y =", () => {
    expect(at("y = x^2 - 3x + 1", 2)).toBe(-1);
    expect(at("f(x) = 2x^3", 2)).toBe(16);
    expect(at("x^2-3x+1", 0)).toBe(1);
  });

  it("multiplies without a * where one is meant", () => {
    expect(at("2x", 3)).toBe(6);
    expect(at("3(x+1)", 1)).toBe(6);
    expect(at("(x+1)(x-1)", 3)).toBe(8);
    expect(at("2 pi x", 1)).toBeCloseTo(2 * Math.PI);
  });

  it("reads powers the way a maths teacher does", () => {
    expect(at("-x^2", 3)).toBe(-9);
    expect(at("2^x^2", 2)).toBe(16); // 2^(x^2)
    expect(at("x^-1", 4)).toBe(0.25);
  });

  it("knows the functions and constants on a calculator", () => {
    expect(at("sin(x)", Math.PI / 2)).toBeCloseTo(1);
    expect(at("sin x^2", 2)).toBeCloseTo(Math.sin(4));
    expect(at("sin(x)^2", 2)).toBeCloseTo(Math.sin(2) ** 2);
    expect(at("ln(e)", 0)).toBeCloseTo(1);
    expect(at("log(100)", 0)).toBeCloseTo(2);
    expect(at("sqrt(x)", 9)).toBe(3);
    expect(at("e^x", 1)).toBeCloseTo(Math.E);
    expect(at("exp(x)", 1)).toBeCloseTo(Math.E);
    expect(at("sinh(0)", 0)).toBe(0);
  });

  // sin 2x used to be read as sin(2)·x: a straight line where a wave was meant.
  it("gives a function without brackets everything up to the next + or -", () => {
    expect(at("sin 2x", 0.5)).toBeCloseTo(Math.sin(1));
    expect(at("cos 3x", 1)).toBeCloseTo(Math.cos(3));
    expect(at("sin 2πx", 0.25)).toBeCloseTo(Math.sin(Math.PI / 2));
    expect(at("ln 2x", 3)).toBeCloseTo(Math.log(6));
    expect(at("sin 2(x+1)", 0)).toBeCloseTo(Math.sin(2));
    expect(at("sin 2x + 1", 0.5)).toBeCloseTo(Math.sin(1) + 1);
    expect(at("sin -x", 1)).toBeCloseTo(-Math.sin(1));
  });

  it("still stops a bare function at the next function, or a written * or /", () => {
    expect(at("sin x cos x", 1)).toBeCloseTo(Math.sin(1) * Math.cos(1));
    expect(at("sin x / x", 2)).toBeCloseTo(Math.sin(2) / 2);
    expect(at("2 sin x", 1)).toBeCloseTo(2 * Math.sin(1));
  });

  // Pinned so a change to either is a decision, not an accident. Both read
  // the way a calculator does; the help under the box asks for brackets.
  it("reads e^2x as e²·x and 1/2x as x/2", () => {
    expect(at("e^2x", 3)).toBeCloseTo(Math.E ** 2 * 3);
    expect(at("e^(2x)", 3)).toBeCloseTo(Math.E ** 6);
    expect(at("1/2x", 4)).toBe(2);
  });

  it("takes German decimal commas", () => {
    expect(at("0,5x^2", 2)).toBe(2);
    expect(at("y = 1,5x", 2)).toBe(3);
    expect(at("f(x) = 2,25", 0)).toBe(2.25);
  });

  it("takes the symbols a phone keyboard or a textbook copy brings", () => {
    expect(at("y = 2·x − 1", 2)).toBe(3);
    expect(at("√(x+7)", 2)).toBe(3);
    expect(at("x² + 1", 3)).toBe(10);
    expect(at("π x", 1)).toBeCloseTo(Math.PI);
    expect(at("|x| - 2", -5)).toBe(3);
    expect(at("|x - |x||", -1)).toBe(2);
  });

  it("says why when it cannot read it", () => {
    expect(readFunction("")).toEqual({ ok: false, reason: "empty" });
    expect(readFunction("y = ")).toEqual({ ok: false, reason: "empty" });
    expect(readFunction("sin(x")).toEqual({ ok: false, reason: "unclosed" });
    expect(readFunction("2 +")).toEqual({ ok: false, reason: "unreadable" });
    expect(readFunction("x $ 2")).toEqual({ ok: false, reason: "unreadable" });
    expect(readFunction("foo(x)")).toEqual({ ok: false, reason: "unknownName", name: "foo" });
  });

  // Saved and drawn every time the page opens: it must never run as code.
  it("cannot be made to run anything", () => {
    expect(readFunction("alert(1)").ok).toBe(false);
    expect(readFunction("constructor").ok).toBe(false);
    expect(readFunction("x; fetch('/')").ok).toBe(false);
  });
});
