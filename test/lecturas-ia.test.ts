import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { placaDeFlota, valoresCombustible, valoresViaje, revisarConstancia, tieneRechazo, NOTAS_GRE } from "../src/lib/lecturas-ia";

const FLOTA = ["ABC-123", "D4F-567", "XYZ-900"];

describe("Voucher de combustible → carga", () => {
  it("la placa leída se busca en la flota sin importar guiones ni espacios", () => {
    assert.equal(placaDeFlota("abc 123", FLOTA), "ABC-123");
    assert.equal(placaDeFlota("D4F567", FLOTA), "D4F-567");
    assert.equal(placaDeFlota("QQQ-111", FLOTA), "");
    assert.equal(placaDeFlota(undefined, FLOTA), "");
  });

  it("llena los campos del formulario con lo leído", () => {
    const r = valoresCombustible({
      fecha: "2026-12-04", placa: "ABC123", galones: 40.5, monto: 680.4, tipoCombustible: "Diésel",
      kilometraje: 152340, tipoPago: "Crédito", grifo: "Grifo Los Andes", numeroVoucher: "B001-4567",
    }, FLOTA);
    assert.deepEqual(r.valores, {
      fecha: "2026-12-04", placa: "ABC-123", tipoCombustible: "Diésel", kilometraje: "152340",
      galones: "40.5", monto: "680.4", tipoPago: "Crédito", observacion: "Grifo Los Andes · voucher B001-4567",
    });
    assert.deepEqual(r.avisos, []);
  });

  it("una placa fuera de la flota no se llena: se avisa para elegirla a mano", () => {
    const r = valoresCombustible({ placa: "QQQ-111", galones: 10, monto: 170 }, FLOTA);
    assert.equal(r.valores.placa, undefined);
    assert.match(r.avisos[0], /QQQ-111.*no está en la flota/);
  });

  it("si el precio por galón no es razonable, se pide revisar galones y monto", () => {
    assert.match(valoresCombustible({ galones: 4, monto: 680 }, FLOTA).avisos[0], /S\/ 170\.00/);
    assert.match(valoresCombustible({ galones: 400, monto: 680 }, FLOTA).avisos[0], /S\/ 1\.70/);
    assert.deepEqual(valoresCombustible({ galones: 40, monto: 680 }, FLOTA).avisos, []);
  });

  it("no pisa una observación que la persona ya escribió", () => {
    const r = valoresCombustible({ grifo: "Grifo Los Andes" }, FLOTA, { observacion: "Carga de emergencia" });
    assert.equal(r.valores.observacion, undefined);
    assert.equal(valoresCombustible({ grifo: "Grifo Los Andes" }, FLOTA, { observacion: "  " }).valores.observacion, "Grifo Los Andes");
  });

  it("los ceros y lo que no se leyó no se aplican (GNV sin galones, voucher en dólares sin monto)", () => {
    const r = valoresCombustible({ tipoCombustible: "GNV", galones: 0, monto: 0 }, FLOTA);
    assert.deepEqual(r.valores, { tipoCombustible: "GNV" });
  });
});

describe("Cita o guía → viaje", () => {
  it("cita de retiro: contenedor, tamaño y hora", () => {
    assert.deepEqual(valoresViaje({ tipoDocumento: "cita", contenedor: "CSQU3054383", tamanio: "40' HC", horaCita: "07:30" }).valores,
      { contenedor: "CSQU3054383", tamanio: "40' HC", horaCita: "07:30" });
  });

  it("cada guía va a su campo: remitente o transportista", () => {
    assert.deepEqual(valoresViaje({ guiaRemitente: "T001-123" }).valores, { greRemitente: "T001-123" });
    assert.deepEqual(valoresViaje({ guiaTransportista: "V001-45" }).valores, { greTransporte: "V001-45" });
  });

  it("sin datos leídos no cambia nada", () => {
    assert.deepEqual(valoresViaje({}), { valores: {}, avisos: [] });
  });
});

describe("Constancia de detracción frente a la factura", () => {
  const f = { serie: "F001", correlativo: "00000123", ruc: "20100047218", codDetraccion: "027" };

  it("si todo coincide no hay avisos", () => {
    assert.deepEqual(revisarConstancia({ comprobante: "F001-123", rucAdquiriente: "20100047218", codigoBienServicio: "027" }, f), []);
  });

  it("avisa si la constancia es de otro comprobante, otro cliente u otro código", () => {
    const avisos = revisarConstancia({ comprobante: "F001-124", rucAdquiriente: "20512345678", codigoBienServicio: "037" }, f);
    assert.equal(avisos.length, 3);
    assert.match(avisos[0], /F001-124, no de F001-123/);
    assert.match(avisos[1], /20512345678/);
    assert.match(avisos[2], /037.*027/);
  });

  it("lo que la IA no leyó no genera avisos", () => {
    assert.deepEqual(revisarConstancia({}, f), []);
    assert.deepEqual(revisarConstancia({ comprobante: "F001-9" }, { serie: "F001" }), []); // factura aún sin número
  });
});

describe("Qué rechazo se puede explicar (igual que en el backend)", () => {
  it("rechazado (104) u observado (103) con mensaje", () => {
    assert.equal(tieneRechazo("104", "2800 - El dato ingresado en el tipo de documento no es válido"), true);
    assert.equal(tieneRechazo("103", "4332 - El valor referencial no cuadra"), true);
  });

  it("sin mensaje no hay nada que explicar", () => {
    assert.equal(tieneRechazo("104", ""), false);
    assert.equal(tieneRechazo("", "   "), false);
  });

  it("aceptado, en proceso o anulado no se explica", () => {
    for (const e of ["101", "102", "105", "108"]) assert.equal(tieneRechazo(e, "La Factura numero F001-1, ha sido aceptada"), false, e);
  });

  it("sin estado: el error de MiFact sí, las notas que deja el sistema no", () => {
    assert.equal(tieneRechazo("", "El RUC del receptor no existe", NOTAS_GRE), true);
    for (const nota of NOTAS_GRE) assert.equal(tieneRechazo("", ` ${nota} `, NOTAS_GRE), false, nota);
  });
});
