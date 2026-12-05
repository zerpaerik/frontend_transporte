import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { esExportacion, tramoFactura } from "../src/lib/tramo";

// En Operaciones el viaje guarda origen = puerto de recojo, destino = distrito del cliente y
// devolucion = puerto de ingreso (en exportación) o de devolución del contenedor (en importación).
const viaje = { origen: "PUERTO DEL CALLAO", destino: "ATE", devolucion: "APM TERMINALS" };

describe("Tramo de la factura según el tipo de operación", () => {
  it("importación: la factura va del puerto al distrito, igual que el viaje", () => {
    assert.deepEqual(tramoFactura({ ...viaje, operacion: "IMPO" }), { origen: "PUERTO DEL CALLAO", destino: "ATE" });
  });

  it("exportación: la factura va del distrito al puerto de ingreso", () => {
    assert.deepEqual(tramoFactura({ ...viaje, operacion: "EXPO" }), { origen: "ATE", destino: "APM TERMINALS" });
  });

  it("exportación con el puerto de ingreso por confirmar: llega al puerto de recojo", () => {
    for (const devolucion of ["", "  ", "POR CONFIRMAR", "por confirmar", undefined]) {
      assert.deepEqual(tramoFactura({ ...viaje, devolucion, operacion: "EXPO" }), { origen: "ATE", destino: "PUERTO DEL CALLAO" });
    }
  });

  it("otros tipos de operación (carga suelta) dejan el tramo como en el viaje", () => {
    assert.deepEqual(tramoFactura({ ...viaje, operacion: "CARGA SUELTA" }), { origen: "PUERTO DEL CALLAO", destino: "ATE" });
    assert.deepEqual(tramoFactura({ ...viaje }), { origen: "PUERTO DEL CALLAO", destino: "ATE" });
  });

  it("no modifica el viaje (de él sale el bono del conductor)", () => {
    const v = { ...viaje, operacion: "EXPO" };
    tramoFactura(v);
    assert.deepEqual(v, { ...viaje, operacion: "EXPO" });
  });

  it("campos vacíos no rompen el cálculo", () => {
    assert.deepEqual(tramoFactura({ operacion: "EXPO" }), { origen: "", destino: "" });
    assert.deepEqual(tramoFactura({}), { origen: "", destino: "" });
  });
});

describe("Reconocimiento de exportación en el catálogo de operaciones", () => {
  it("reconoce cualquier nombre que empiece por EXP, con o sin tilde ni mayúsculas", () => {
    for (const nombre of ["EXPO", "EXP", "Exportación", "exportacion", "EXPORT", "Carga EXPO", "expo-40"]) {
      assert.equal(esExportacion(nombre), true, nombre);
    }
  });

  it("no confunde importación ni otros tipos con exportación", () => {
    for (const nombre of ["IMPO", "Importación", "CARGA SUELTA", "", undefined, "REEXPEDICION"]) {
      assert.equal(esExportacion(nombre), false, String(nombre));
    }
  });
});
