import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { revisarDestino, similitud, claveTarifa } from "../src/lib/destinos";

const TARIFARIO = [
  "CERCADO DE LIMA", "CHORRILLOS", "ATE", "LURÍN", "SAN JUAN DE LURIGANCHO", "SAN JUAN DE MIRAFLORES",
  "MIRAFLORES", "VILLA EL SALVADOR", "CALLAO", "LURIGANCHO",
];

describe("Destino del viaje frente al tarifario de bonos", () => {
  it("lo que ya calcula bono (misma regla que el backend) no lleva sugerencia", () => {
    for (const d of ["CHORRILLOS", "chorrillos", " Chorrillos ", "Lurin", "lurín", "Callao"]) {
      assert.deepEqual(revisarDestino(d, TARIFARIO), { enTarifario: true, sugerencia: null }, d);
    }
    assert.equal(claveTarifa(" lurín "), claveTarifa("LURIN"));
  });

  it("sin destino no hay nada que revisar", () => {
    assert.deepEqual(revisarDestino("", TARIFARIO), { enTarifario: true, sugerencia: null });
  });

  it("orden de palabras y artículos: \"Lima Cercado\" → CERCADO DE LIMA", () => {
    assert.deepEqual(revisarDestino("Lima Cercado", TARIFARIO), { enTarifario: false, sugerencia: "CERCADO DE LIMA" });
    assert.equal(revisarDestino("Salvador Villa", TARIFARIO).sugerencia, "VILLA EL SALVADOR");
  });

  it("errores de tipeo: \"Chorilos\" → CHORRILLOS, \"Miraflore\" → MIRAFLORES", () => {
    assert.equal(revisarDestino("Chorilos", TARIFARIO).sugerencia, "CHORRILLOS");
    assert.equal(revisarDestino("Miraflore", TARIFARIO).sugerencia, "MIRAFLORES");
    assert.equal(revisarDestino("san juan de lurigancho.", TARIFARIO).enTarifario, false);
    assert.equal(revisarDestino("san juan de lurigancho.", TARIFARIO).sugerencia, "SAN JUAN DE LURIGANCHO");
  });

  it("si hay dos tarifas igual de parecidas no sugiere ninguna (no adivina)", () => {
    assert.deepEqual(revisarDestino("San Juan", TARIFARIO), { enTarifario: false, sugerencia: null });
  });

  it("tolera una palabra de más, pero no confunde distritos distintos que comparten palabras", () => {
    assert.equal(revisarDestino("San Juan de Lurigancho Alto", TARIFARIO).sugerencia, "SAN JUAN DE LURIGANCHO");
    assert.notEqual(revisarDestino("Lurigancho Chosica", TARIFARIO).sugerencia, "SAN JUAN DE LURIGANCHO");
    assert.notEqual(revisarDestino("Lurigancho Chosica", TARIFARIO).sugerencia, "SAN JUAN DE MIRAFLORES");
  });

  it("las palabras cortas deben ser exactas: \"ATA\" no es ATE", () => {
    assert.equal(revisarDestino("ATA", TARIFARIO).sugerencia, null);
    assert.equal(similitud("ATE", "ATA"), 0);
  });

  it("sin parecido suficiente, solo avisa", () => {
    assert.deepEqual(revisarDestino("Arequipa", TARIFARIO), { enTarifario: false, sugerencia: null });
  });
});
