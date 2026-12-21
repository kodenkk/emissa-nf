import { expect, it } from "vitest";
import { parseAmount, parseLocalRate, simulateInvoice } from "@/lib/individual-simulation";

it("accepts reais with optional centavos, including pasted BRL values", () => {
  expect(parseAmount("  R$ 1.234,56 ")).toBe(123456);
  expect(parseAmount("1.234")).toBe(123400);
  expect(parseAmount("1,2")).toBe(120);
  expect(parseAmount("1234.50")).toBe(123450);
  expect(parseAmount("999.999.999,99")).toBe(99999999999);
  for (const invalid of ["", "-1", "1e4", "10,002", "12.34,56", "1.000.000.000", "NaN", "1,234.56"]) {
    expect(parseAmount(invalid)).toBeNull();
  }
  expect(parseLocalRate("2,75", "health")).toBe(275);
  expect(parseLocalRate("1.234", "rural")).toBeNull();
  expect(parseLocalRate("5.01", "standard")).toBeNull();
  expect(parseLocalRate("17", "rental")).toBe(0);
});

// February 2027, BRL cents, original individualCalculation and ruralTax examples.
it.each([
  [100000, 500, 30, 6916, 66, 106982],
  [250000, 500, 30, 17290, 166, 267456],
  [500000, 500, 30, 34580, 332, 534912],
  [1000000, 500, 30, 69160, 666, 1069826],
  [100000, 0, 70, 3120, 30, 103150],
  [250000, 0, 70, 7800, 76, 257876],
  [500000, 0, 70, 15600, 150, 515750],
  [1000000, 0, 70, 31200, 300, 1031500],
  [100000, 1700, 0, 8632, 84, 108716],
  [250000, 1700, 0, 21580, 208, 271788],
  [500000, 1700, 0, 43160, 416, 543576],
  [1000000, 1700, 0, 86320, 830, 1087150],
  [100000, 500, 60, 3952, 38, 103990],
  [100000, 500, 50, 4940, 48, 104988],
])("computes and reverses price %i at local rate %i with reduction %i", (price, rate, reduction, cbs, ibs, total) => {
  const result = simulateInvoice(price, rate, reduction, false);
  expect(result).toMatchObject({ cbs, ibs, total });
  expect(result.price - result.local).toBe(total - result.tax);
  expect(simulateInvoice(total, rate, reduction, true)).toEqual(result);
});

it("finds the nearest representable total at rounding boundaries", () => {
  for (let cents = 1; cents <= 10000; cents++) {
    const result = simulateInvoice(cents, 275, 30, true);
    if (Math.abs(result.total - cents) > 2 || result.price < 1) throw Error(String(cents));
  }
});
