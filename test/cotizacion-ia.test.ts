import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { camposAplicados, camposFinales, itemVacio, itemsDePropuesta, lugarDeCatalogo } from "../src/lib/cotizacion-ia";

const PUERTOS = ["CALLAO", "DPW CALLAO", "PAITA"];
const DESTINOS = ["LURIN", "CERCADO DE LIMA", "ATE", "CHORRILLOS"];

describe("Cotización desde el mensaje → ítems", () => {
  it("acerca los lugares al catálogo solo si el parecido es claro", () => {
    assert.equal(lugarDeCatalogo("Lurín", DESTINOS), "LURIN");
    assert.equal(lugarDeCatalogo("Lima Cercado", DESTINOS), "CERCADO DE LIMA");
    assert.equal(lugarDeCatalogo("Chorilos", DESTINOS), "CHORRILLOS");
    assert.equal(lugarDeCatalogo("Almacén del cliente en Huachipa", DESTINOS), "Almacén del cliente en Huachipa");
    assert.equal(lugarDeCatalogo("  ", DESTINOS), "");
  });

  it("arma los ítems sin precio, con la cantidad y la ruta del catálogo", () => {
    const items = itemsDePropuesta([
      { operacion: "IMPO", tamanio: "40' HC", tipoCarga: "REEFER", cantidad: 2, origen: "Callao", destino: "Lurín", devolucion: "dpw callao" },
      { operacion: "", tamanio: "", tipoCarga: "", cantidad: 0, origen: "Ate", destino: "", devolucion: "" },
    ], { puertos: PUERTOS, destinos: DESTINOS });
    assert.deepEqual(items, [
      { operacion: "IMPO", tamanio: "40' HC", tipoCarga: "REEFER", cantidad: 2, origen: "CALLAO", destino: "LURIN", devolucion: "DPW CALLAO" },
      { operacion: "", tamanio: "", tipoCarga: "GENERAL", cantidad: 1, origen: "Ate", destino: "", devolucion: "" },
    ]);
    assert.ok(items.every((i) => !("precio" in i)), "el precio no viene de la IA");
  });

  it("mide lo que llenó la IA y lo que quedó al guardar (un ítem quitado cuenta como corregido)", () => {
    const items = itemsDePropuesta([
      { operacion: "IMPO", tamanio: "20'", tipoCarga: "GENERAL", cantidad: 1, origen: "Callao", destino: "Ate", devolucion: "" },
      { operacion: "EXPO", tamanio: "40'", tipoCarga: "GENERAL", cantidad: 3, origen: "Lurín", destino: "Paita", devolucion: "" },
    ], { puertos: PUERTOS, destinos: DESTINOS });
    const aplicados = camposAplicados(items);
    assert.deepEqual(Object.keys(aplicados), [
      "s1.operacion", "s1.tamanio", "s1.tipoCarga", "s1.cantidad", "s1.origen", "s1.destino",
      "s2.operacion", "s2.tamanio", "s2.tipoCarga", "s2.cantidad", "s2.origen", "s2.destino",
    ]);
    const final = camposFinales(aplicados, [{ ...items[0], destino: "CHORRILLOS", precio: 850 }, undefined]);
    assert.equal(final["s1.destino"], "CHORRILLOS");
    assert.equal(final["s1.cantidad"], 1);
    assert.equal(final["s2.operacion"], "");
  });

  it("el ítem vacío inicial se reemplaza; uno con datos o editado a mano, no", () => {
    assert.equal(itemVacio({ descripcion: "", precio: 0, tipoCarga: "GENERAL", _manual: false }), true);
    assert.equal(itemVacio({ descripcion: "", precio: 120 }), false);
    assert.equal(itemVacio({ descripcion: "", destino: "ATE" }), false);
    assert.equal(itemVacio({ descripcion: "Flete especial", _manual: true }), false);
  });
});
