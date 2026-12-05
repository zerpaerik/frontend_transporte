import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  netoDe, totalDe, aDepositarSoles, responsableSegunCobro, notasCreditoPorFactura,
  saldoDe, anuladaPorNc, pendienteDe, cobradoDe,
} from "../src/lib/detraccion";
import type { Factura } from "../src/lib/types";

// Factura de S/ 1,000 + IGV = 1,180 con detracción de S/ 47 (4 %, en soles enteros), aceptada por SUNAT.
const factura = (extra: Partial<Factura> = {}): Factura => ({
  id: "f1", serie: "FN01", correlativo: "00000010", tipo: "Factura", tipoDocCodigo: "01", cliente: "CLIENTE S.A.C.",
  ruc: "20123456789", fecha: "2026-12-05", viaje: "OP-0001", monto: 1000, igv: 180, total: 1180, moneda: "PEN",
  estadoSunat: "Aceptada", estadoDocumento: "102", sujetoDetraccion: true, montoDetraccion: 47, abonos: [],
  ...extra,
});
// Nota de crédito aceptada que referencia a la factura FN01-10 por el total indicado.
const notaCredito = (total: number, extra: Partial<Factura> = {}): Factura =>
  factura({
    id: `nc${total}`, tipo: "N. Crédito", tipoDocCodigo: "07", serie: "FN01", correlativo: "00000020", total, monto: total / 1.18, igv: 0,
    sujetoDetraccion: false, montoDetraccion: 0, docRefTipo: "01", docRefSerie: "FN01", docRefCorrelativo: "00000010", ...extra,
  });

describe("Neto a cobrar y detracción a depositar", () => {
  it("el cliente paga el total menos la detracción", () => {
    assert.equal(netoDe(factura()), 1133);
  });

  it("sin detracción el neto es el total", () => {
    assert.equal(netoDe(factura({ sujetoDetraccion: false })), 1180);
  });

  it("si el comprobante no trae total, se usa monto + IGV", () => {
    assert.equal(totalDe(factura({ total: 0 })), 1180);
  });

  it("la detracción se deposita en soles enteros: en dólares se convierte con el T.C. del comprobante", () => {
    assert.equal(aDepositarSoles(factura()), 47);
    assert.equal(aDepositarSoles(factura({ moneda: "USD", montoDetraccion: 9.44, tipoCambio: 3.75 })), 35); // 35.40
    assert.equal(aDepositarSoles(factura({ moneda: "USD", montoDetraccion: 9.44, tipoCambio: 0 })), null); // sin T.C. no se sabe
    assert.equal(aDepositarSoles(factura({ sujetoDetraccion: false })), 0);
  });

  it("quién deposita: el cliente si pagó el neto; la empresa si recibió el total", () => {
    assert.equal(responsableSegunCobro(1133, 1133, 47), "Cliente");
    assert.equal(responsableSegunCobro(1180, 1133, 47), "Empresa");
    assert.equal(responsableSegunCobro(1156.5, 1133, 47), "Empresa"); // desde la mitad de la detracción
    assert.equal(responsableSegunCobro(1156.49, 1133, 47), "Cliente");
  });
});

describe("Notas de crédito aplicadas a la factura", () => {
  it("una NC parcial aceptada se descuenta del saldo", () => {
    const f = factura();
    const notas = notasCreditoPorFactura([f, notaCredito(118)]);
    assert.equal(anuladaPorNc(f, notas), false);
    assert.equal(saldoDe(f, notas), 1015); // 1,133 − 118
  });

  it("una NC por el total anula la factura: no queda nada por cobrar", () => {
    const f = factura();
    const notas = notasCreditoPorFactura([f, notaCredito(1180)]);
    assert.equal(anuladaPorNc(f, notas), true);
    assert.equal(saldoDe(f, notas), 0);
  });

  it("la referencia se reconoce con o sin ceros a la izquierda", () => {
    const f = factura();
    const notas = notasCreditoPorFactura([notaCredito(118, { docRefCorrelativo: "10", docRefSerie: "fn01" })]);
    assert.equal(saldoDe(f, notas), 1015);
  });

  it("una NC que aún no fue aceptada por SUNAT no descuenta", () => {
    const f = factura();
    const notas = notasCreditoPorFactura([notaCredito(118, { estadoDocumento: "101" })]);
    assert.equal(saldoDe(f, notas), 1133);
  });
});

describe("Pagos a cuenta", () => {
  it("lo pendiente es el saldo menos lo cobrado", () => {
    const f = factura({ abonos: [{ id: "a1", fecha: "2026-12-06", monto: 500, nota: "" }, { id: "a2", fecha: "2026-12-07", monto: 133, nota: "" }] });
    const notas = notasCreditoPorFactura([f]);
    assert.equal(cobradoDe(f), 633);
    assert.equal(pendienteDe(f, notas), 500);
  });

  it("una factura marcada como pagada no tiene pendiente, y el pendiente nunca es negativo", () => {
    const notas = notasCreditoPorFactura([]);
    assert.equal(pendienteDe(factura({ pagada: true }), notas), 0);
    assert.equal(pendienteDe(factura({ abonos: [{ id: "a1", fecha: "2026-12-06", monto: 2000, nota: "" }] }), notas), 0);
  });
});
