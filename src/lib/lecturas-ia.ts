import type { CamposIa } from "./api";

// Traducen lo que leyó la IA a los campos de cada formulario. Lo leído ya llega validado por el
// servidor (fechas, RUC, contenedor, placa…); aquí se decide a qué campo va cada dato y qué no se
// puede aplicar o no cuadra, para avisarlo. Son funciones puras: se prueban en test/lecturas-ia.test.ts.

export interface Aplicacion { valores: Record<string, string>; avisos: string[] }

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? String(v) : "");
const alfanumerico = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
const sinVacios = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== ""));

/** La placa de la flota que corresponde a la leída (sin importar guiones ni espacios), o "". */
export function placaDeFlota(leida: unknown, placas: string[]): string {
  const clave = alfanumerico(texto(leida));
  return clave ? placas.find((p) => alfanumerico(p) === clave) ?? "" : "";
}

// Precio por galón razonable (soles): fuera de este rango, galones o monto se leyeron mal.
const PRECIO_GALON = { min: 5, max: 40 };

/** Voucher de combustible → formulario de carga. La nota del grifo no pisa una observación escrita. */
export function valoresCombustible(c: CamposIa, placas: string[], actuales: Record<string, string> = {}): Aplicacion {
  const avisos: string[] = [];
  const placa = placaDeFlota(c.placa, placas);
  if (texto(c.placa) && !placa) avisos.push(`La placa ${texto(c.placa)} del voucher no está en la flota: elígela a mano.`);
  if (typeof c.galones === "number" && typeof c.monto === "number" && c.galones > 0) {
    const precio = c.monto / c.galones;
    if (precio < PRECIO_GALON.min || precio > PRECIO_GALON.max) {
      avisos.push(`Revisa galones y monto: el precio por galón sale S/ ${precio.toFixed(2)}.`);
    }
  }
  const nota = [texto(c.grifo), texto(c.numeroVoucher) ? `voucher ${texto(c.numeroVoucher)}` : ""].filter(Boolean).join(" · ");
  return {
    valores: sinVacios({
      fecha: texto(c.fecha), placa, tipoCombustible: texto(c.tipoCombustible), kilometraje: numero(c.kilometraje),
      galones: numero(c.galones), monto: numero(c.monto), tipoPago: texto(c.tipoPago),
      observacion: (actuales.observacion ?? "").trim() ? "" : nota,
    }),
    avisos,
  };
}

/** Cita de retiro o guía de remisión → formulario del viaje. */
export function valoresViaje(c: CamposIa): Aplicacion {
  return {
    valores: sinVacios({
      contenedor: texto(c.contenedor), tamanio: texto(c.tamanio), horaCita: texto(c.horaCita),
      greRemitente: texto(c.guiaRemitente), greTransporte: texto(c.guiaTransportista),
    }),
    avisos: [],
  };
}

/** Constancia de detracción frente a la factura: lo que no coincide se avisa (no bloquea). */
export function revisarConstancia(c: CamposIa, f: { serie: string; correlativo?: string; ruc?: string; codDetraccion?: string }): string[] {
  const avisos: string[] = [];
  const comprobante = texto(c.comprobante);
  const numero = Number(f.correlativo || 0);
  if (comprobante && numero && comprobante !== `${f.serie}-${numero}`) {
    avisos.push(`La constancia es del comprobante ${comprobante}, no de ${f.serie}-${numero}.`);
  }
  const ruc = texto(c.rucAdquiriente);
  if (ruc && f.ruc?.trim() && ruc !== f.ruc.trim()) avisos.push(`El RUC del cliente en la constancia (${ruc}) no es el de la factura (${f.ruc.trim()}).`);
  const codigo = texto(c.codigoBienServicio);
  if (codigo && f.codDetraccion && codigo !== f.codDetraccion) {
    avisos.push(`El código de detracción de la constancia (${codigo}) no es el de la factura (${f.codDetraccion}).`);
  }
  return avisos;
}

// Notas que el propio sistema guarda en una guía mientras no hay respuesta de MiFact (igual que en el
// backend, src/guias/notas-gre.ts): no son rechazos.
export const NOTAS_GRE = ["Enviando a MiFact…", "Sin confirmar: no llegó la respuesta de MiFact. Consulta su estado."];

/** Hay un rechazo u observación que explicar: 104, 103 o el error de MiFact (sin estado). */
export function tieneRechazo(estadoDocumento: string, descripcion: string, notasDelSistema: string[] = []): boolean {
  const d = (descripcion || "").trim();
  if (!d) return false;
  if (estadoDocumento === "104" || estadoDocumento === "103") return true;
  return !estadoDocumento && !notasDelSistema.includes(d);
}
