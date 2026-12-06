import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buscarNombre, responderPregunta, type DatosPregunta } from "../src/lib/preguntas";
import type { InterpretacionPregunta } from "../src/lib/api";
import type { Factura } from "../src/lib/types";

const HOY = "2026-12-06";
const DIC = { desde: "2026-12-01", hasta: "2026-12-31", etiqueta: "diciembre de 2026" };
const todo = () => true;

let n = 0;
const factura = (x: Partial<Factura>): Factura => ({
  id: `f${++n}`, serie: "F001", correlativo: String(n), tipo: "Factura", cliente: "AGRICOLA DEL SUR S.A.C.", ruc: "20616110340",
  fecha: "2026-12-02", viaje: "", monto: 1000, igv: 180, total: 1180, estadoSunat: "Aceptada", estadoDocumento: "102", moneda: "PEN", ...x,
} as Factura);

const DATOS: DatosPregunta = {
  facturas: [
    factura({ fecha: "2026-11-10", fechaVencimiento: "2026-11-25" }), // vencida
    factura({ fechaVencimiento: "2026-12-31", sujetoDetraccion: true, montoDetraccion: 47, abonos: [{ id: "a", fecha: "2026-12-03", monto: 100, nota: "" }] }),
    factura({ pagada: true }),
    factura({ cliente: "AGRICOLA DEL NORTE SAC" }),
    factura({ cliente: "MINERA ANDINA", moneda: "USD", total: 500, monto: 423.73, igv: 76.27 }),
    factura({ estadoDocumento: "104" }), // rechazada: no cuenta
    factura({ tipo: "N. Crédito", serie: "FC01", correlativo: "1", total: 236, docRefSerie: "F001", docRefCorrelativo: "4", docRefTipo: "01", cliente: "AGRICOLA DEL NORTE SAC" } as Partial<Factura>),
  ],
  viajes: [
    { id: "v1", cliente: "AGRICOLA DEL SUR S.A.C.", estado: "Culminado", fechaViaje: "2026-12-01" },
    { id: "v2", cliente: "AGRICOLA DEL SUR S.A.C.", estado: "En curso", fechaViaje: "2026-12-05" },
    { id: "v3", cliente: "AGRICOLA DEL SUR S.A.C.", estado: "Cancelado", fechaViaje: "2026-12-05" },
    { id: "v4", cliente: "MINERA ANDINA", estado: "Programado", createdAt: "2026-12-04T15:00:00.000Z" },
    { id: "v5", cliente: "MINERA ANDINA", estado: "Culminado", fechaViaje: "2026-11-30" },
  ] as unknown as DatosPregunta["viajes"],
  combustible: [
    { id: "c1", fecha: "2026-12-02", placa: "ABC-123", galones: 40, monto: 680, tipoCombustible: "Diésel", kilometraje: 0, tipoPago: "Contado" },
    { id: "c2", fecha: "2026-12-04", placa: "XYZ-900", galones: 10, monto: 170, tipoCombustible: "Diésel", kilometraje: 0, tipoPago: "Contado" },
    { id: "c3", fecha: "2026-11-28", placa: "ABC-123", galones: 50, monto: 850, tipoCombustible: "Diésel", kilometraje: 0, tipoPago: "Contado" },
  ],
  conductores: [
    { id: "k1", nombre: "Juan Pérez", licencia: "", categoria: "", telefono: "", documentos: [{ tipo: "Licencia", numero: "", vencimiento: "2026-12-20" }, { tipo: "DNI", numero: "", vencimiento: "2026-10-01" }] },
  ],
  vehiculos: [{ id: "t1", placa: "ABC-123", documentos: [{ tipo: "SOAT", numero: "", vencimiento: "2026-12-15" }] }] as unknown as DatosPregunta["vehiculos"],
};

const pregunta = (x: Partial<InterpretacionPregunta>): InterpretacionPregunta => ({ consulta: "por_cobrar", cliente: "", placa: "", periodo: null, ...x });

describe("Preguntas: a qué cliente se refiere", () => {
  const CLIENTES = ["AGRICOLA DEL SUR S.A.C.", "AGRICOLA DEL NORTE SAC", "MINERA ANDINA", "MINERA ANDINA"];
  it("igual, contenido o claramente parecido", () => {
    assert.deepEqual(buscarNombre("minera andina", CLIENTES), { nombre: "MINERA ANDINA", opciones: [] });
    assert.deepEqual(buscarNombre("Agrícola del Sur", CLIENTES), { nombre: "AGRICOLA DEL SUR S.A.C.", opciones: [] });
    assert.deepEqual(buscarNombre("Minera Andna", CLIENTES), { nombre: "MINERA ANDINA", opciones: [] });
  });
  it("si varios lo contienen, pregunta cuál; si ninguno, no adivina", () => {
    assert.deepEqual(buscarNombre("Agrícola", CLIENTES), { nombre: null, opciones: ["AGRICOLA DEL NORTE SAC", "AGRICOLA DEL SUR S.A.C."] });
    assert.deepEqual(buscarNombre("Transportes Lima", CLIENTES), { nombre: null, opciones: [] });
  });
});

describe("Preguntas: respuestas con las reglas de cada pantalla", () => {
  it("por cobrar de un cliente: neto menos pagos a cuenta, con lo vencido aparte", () => {
    const r = responderPregunta(pregunta({ cliente: "Agrícola del Sur" }), DATOS, HOY, todo);
    assert.equal(r.titulo, "AGRICOLA DEL SUR S.A.C. nos debe");
    // 1180 (vencida) + (1180 − 47 de detracción − 100 a cuenta); la pagada y la rechazada no cuentan.
    assert.equal(r.valor, "S/ 2,213.00");
    assert.match(r.detalle[0], /^2 comprobantes por cobrar\.$/);
    assert.match(r.detalle[1], /^Vencido: S\/ 1,180\.00 en 1 comprobante\.$/);
    assert.equal(r.enlace?.href, "/cobranzas");
  });

  it("por cobrar en total, por moneda, y la nota de crédito rebaja la factura", () => {
    const r = responderPregunta(pregunta({}), DATOS, HOY, todo);
    // Sur 2,213 + Norte (1,180 − NC 236) = 3,157 en soles; Minera en dólares.
    assert.equal(r.valor, "S/ 3,157.00 + US$ 500.00");
  });

  it("si el nombre coincide con varios clientes, ofrece elegir y responde con el elegido", () => {
    const i = pregunta({ cliente: "Agrícola" });
    const r = responderPregunta(i, DATOS, HOY, todo);
    assert.deepEqual(r.opciones, ["AGRICOLA DEL NORTE SAC", "AGRICOLA DEL SUR S.A.C."]);
    assert.equal(responderPregunta(i, DATOS, HOY, todo, "AGRICOLA DEL NORTE SAC").valor, "S/ 944.00");
  });

  it("facturado en el mes: aceptados por SUNAT, la nota de crédito resta", () => {
    const r = responderPregunta(pregunta({ consulta: "facturado", periodo: DIC }), DATOS, HOY, todo);
    assert.equal(r.titulo, "Facturado en diciembre de 2026");
    assert.equal(r.valor, "S/ 3,304.00 + US$ 500.00"); // 3 × 1,180 − 236
    assert.equal(r.detalle[0], "4 facturas y boletas, menos 1 nota de crédito.");
  });

  it("viajes del mes sin los cancelados, por la fecha del viaje o de registro", () => {
    const r = responderPregunta(pregunta({ consulta: "viajes", periodo: DIC }), DATOS, HOY, todo);
    assert.equal(r.valor, "3");
    assert.equal(r.detalle[0], "Programado: 1 · En curso: 1 · Culminado: 1");
    assert.equal(responderPregunta(pregunta({ consulta: "viajes", cliente: "minera andina", periodo: DIC }), DATOS, HOY, todo).valor, "1");
  });

  it("combustible del mes, en total o por placa", () => {
    const total = responderPregunta(pregunta({ consulta: "combustible", periodo: DIC }), DATOS, HOY, todo);
    assert.equal(total.valor, "S/ 850.00");
    assert.match(total.detalle[0], /^50 galones en 2 cargas\.$/);
    assert.equal(responderPregunta(pregunta({ consulta: "combustible", placa: "abc123", periodo: DIC }), DATOS, HOY, todo).valor, "S/ 680.00");
    assert.match(responderPregunta(pregunta({ consulta: "combustible", placa: "QQQ-111" }), DATOS, HOY, todo).detalle[0], /No encontré la placa/);
  });

  it("documentos que vencen en el periodo, de conductores y vehículos, y los ya vencidos", () => {
    const r = responderPregunta(pregunta({ consulta: "documentos_por_vencer", periodo: DIC }), DATOS, HOY, todo);
    assert.equal(r.valor, "2");
    assert.match(r.detalle[0], /^SOAT · ABC-123 · vence el /);
    assert.match(r.detalle[1], /^Licencia · Juan Pérez · vence el /);
    assert.equal(r.detalle[2], "Vencidos a la fecha: 1.");
    // Sin acceso a Conductores solo cuentan los de la flota.
    assert.equal(responderPregunta(pregunta({ consulta: "documentos_por_vencer", periodo: DIC }), DATOS, HOY, (h) => h !== "/conductores").valor, "1");
  });

  it("sin acceso a la pantalla de esos datos no responde", () => {
    const r = responderPregunta(pregunta({}), DATOS, HOY, (h) => h !== "/cobranzas");
    assert.equal(r.valor, "—");
    assert.match(r.detalle[0], /no tiene acceso/);
  });

  it("un cliente que no existe no se adivina", () => {
    const r = responderPregunta(pregunta({ cliente: "Transportes Lima" }), DATOS, HOY, todo);
    assert.match(r.detalle[0], /No encontré a “Transportes Lima”/);
  });
});
