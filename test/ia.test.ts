import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mismoValor } from "../src/lib/ia";

// Decide si un campo sigue "como lo dejó la IA" (marca IA visible). Debe coincidir con el backend,
// que con la misma regla cuenta los campos corregidos del piloto.
describe("Campos sugeridos por la IA", () => {
  it("un número igual escrito distinto sigue siendo el mismo valor", () => {
    assert.equal(mismoValor(1133, "1133.00"), true);
    assert.equal(mismoValor("1133.5", 1133.5), true);
    assert.equal(mismoValor(10, 10.01), false);
  });

  it("el texto se compara sin mayúsculas ni espacios de más", () => {
    assert.equal(mismoValor(" BCP  op. 123 ", "bcp op. 123"), true);
    assert.equal(mismoValor("BCP op. 123", "BCP op. 124"), false);
  });

  it("fechas: cualquier cambio cuenta como corrección", () => {
    assert.equal(mismoValor("2027-03-15", "2027-03-15"), true);
    assert.equal(mismoValor("2027-03-15", "2027-03-16"), false);
  });

  it("un campo vaciado cuenta como corrección", () => {
    assert.equal(mismoValor("SOAT", ""), false);
    assert.equal(mismoValor("SOAT", undefined), false);
  });
});
