import type { ConsultaPregunta, InterpretacionPregunta } from "./api";
import type { Combustible, Conductor, DocumentoConductor, Factura, Vehiculo, Viaje } from "./types";
import { anuladaPorNc, notasCreditoPorFactura, pendienteDe, r2, totalDe, venceDe } from "./detraccion";
import { claveTarifa, palabras, parecidas, similitud, UMBRAL_SUGERENCIA } from "./destinos";
import { dinero, fecha, fechaISO } from "./format";
import { placaDeFlota } from "./lecturas-ia";

// Respuestas a las preguntas del dashboard (caso 9). La IA solo dijo qué consultar (cliente, placa y
// periodo); aquí se calcula con las mismas reglas de cada pantalla (Cobranzas, Facturación,
// Operaciones, Combustible y documentos), así el número coincide con lo que se ve en ella. Son
// funciones puras: se prueban en test/preguntas.test.ts.

export interface DatosPregunta {
  facturas: Factura[];
  viajes: Viaje[];
  combustible: Combustible[];
  conductores: Conductor[];
  vehiculos: Vehiculo[];
}

export interface RespuestaPregunta {
  titulo: string;
  valor: string;
  detalle: string[];
  enlace?: { href: string; texto: string };
  opciones?: string[]; // el cliente puede ser cualquiera de estos: que la persona elija
}

export const NOMBRE_CONSULTA: Record<ConsultaPregunta, string> = {
  por_cobrar: "Por cobrar", facturado: "Facturado", viajes: "Viajes", combustible: "Combustible", documentos_por_vencer: "Documentos por vencer",
};

// Pantallas con los datos de cada consulta: sin acceso a ninguna, no se responde (la lista vendría vacía).
export const PANTALLAS: Record<ConsultaPregunta, string[]> = {
  por_cobrar: ["/cobranzas"], facturado: ["/facturacion", "/cobranzas"], viajes: ["/operaciones"],
  combustible: ["/combustible"], documentos_por_vencer: ["/conductores", "/vehiculos"],
};

/**
 * El nombre del catálogo al que se refiere la persona: igual, contenido ("Agrícola del Sur" →
 * AGRÍCOLA DEL SUR S.A.C.) o claramente parecido. Si varios lo contienen, se devuelven como opciones.
 */
export function buscarNombre(nombre: string, catalogo: string[]): { nombre: string | null; opciones: string[] } {
  const unicos = [...new Map(catalogo.filter((c) => c && c.trim()).map((c) => [claveTarifa(c), c.trim()])).values()];
  const clave = claveTarifa(nombre);
  if (!clave) return { nombre: null, opciones: [] };
  const igual = unicos.find((c) => claveTarifa(c) === clave);
  if (igual) return { nombre: igual, opciones: [] };
  const buscadas = palabras(nombre);
  const contienen = buscadas.length
    ? unicos.filter((c) => { const pc = palabras(c); return buscadas.every((b) => pc.some((p) => parecidas(b, p))); })
    : [];
  if (contienen.length === 1) return { nombre: contienen[0], opciones: [] };
  if (contienen.length > 1) return { nombre: null, opciones: contienen.sort((a, b) => a.localeCompare(b, "es")).slice(0, 6) };
  const [mejor, segunda] = unicos.map((c) => ({ c, p: similitud(nombre, c) })).sort((a, b) => b.p - a.p);
  const clara = !!mejor && mejor.p >= UMBRAL_SUGERENCIA && (!segunda || mejor.p - segunda.p >= 0.1);
  return { nombre: clara ? mejor.c : null, opciones: [] };
}

type Periodo = InterpretacionPregunta["periodo"];
const enPeriodo = (iso: string | undefined, p: Periodo) => {
  if (!p) return true;
  const d = fechaISO(iso || "");
  return !!d && d >= p.desde && d <= p.hasta;
};
// "hoy", "esta semana", "en diciembre de 2026", "en los últimos 30 días"…
const cuando = (p: Periodo) => (!p ? "" : ["hoy", "esta semana"].includes(p.etiqueta) ? p.etiqueta : `en ${p.etiqueta}`);
const mismo = (a: string, b: string) => claveTarifa(a) === claveTarifa(b);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Suma por moneda: "S/ 1,200.00 + US$ 300.00" (en soles si no hay nada).
function montos(items: { moneda?: string; monto: number }[]): string {
  const usd = r2(items.filter((x) => x.moneda === "USD").reduce((s, x) => s + x.monto, 0));
  const pen = r2(items.filter((x) => x.moneda !== "USD").reduce((s, x) => s + x.monto, 0));
  return [pen || !usd ? dinero(pen, "PEN") : "", usd ? dinero(usd, "USD") : ""].filter(Boolean).join(" + ");
}

const aceptadoSunat = (f: Factura) => f.estadoDocumento === "102" || f.estadoDocumento === "103";
const fechaDeViaje = (v: Viaje) => v.fechaViaje || (v as Viaje & { createdAt?: string }).createdAt || "";

/**
 * Responde la consulta. `acceso` dice si la persona puede ver una pantalla; `clienteElegido` es el
 * cliente que eligió entre las opciones cuando el nombre de la pregunta coincidía con varios.
 */
export function responderPregunta(
  i: InterpretacionPregunta, d: DatosPregunta, hoy: string, acceso: (href: string) => boolean, clienteElegido?: string | null,
): RespuestaPregunta {
  const pantallas = PANTALLAS[i.consulta].filter(acceso);
  if (!pantallas.length) {
    return { titulo: NOMBRE_CONSULTA[i.consulta], valor: "—", detalle: ["Tu usuario no tiene acceso a esa información."] };
  }

  // Cliente: el elegido o el que coincide con lo escrito, entre los de la consulta.
  let cliente = "";
  if (i.cliente && (i.consulta === "por_cobrar" || i.consulta === "facturado" || i.consulta === "viajes")) {
    const catalogo = i.consulta === "viajes" ? d.viajes.map((v) => v.cliente) : d.facturas.map((f) => f.cliente);
    const r = clienteElegido ? { nombre: clienteElegido, opciones: [] } : buscarNombre(i.cliente, catalogo);
    if (!r.nombre) {
      return r.opciones.length
        ? { titulo: `¿A qué cliente te refieres con “${i.cliente}”?`, valor: "", detalle: [], opciones: r.opciones }
        : { titulo: NOMBRE_CONSULTA[i.consulta], valor: "—", detalle: [`No encontré a “${i.cliente}” entre los clientes con ${i.consulta === "viajes" ? "viajes" : "comprobantes"}. Revisa cómo está escrito o pregunta sin el cliente.`] };
    }
    cliente = r.nombre;
  }

  switch (i.consulta) {
    case "por_cobrar": {
      // Igual que Cobranzas: facturas y boletas aceptadas por SUNAT, sin las anuladas con nota de
      // crédito, que no están pagadas; lo que falta = neto − notas de crédito − pagos a cuenta.
      const notas = notasCreditoPorFactura(d.facturas);
      const pendientes = d.facturas.filter((f) =>
        f.tipo !== "N. Crédito" && f.tipo !== "N. Débito" && aceptadoSunat(f) && !anuladaPorNc(f, notas) && !f.pagada
        && (!cliente || mismo(f.cliente, cliente)) && enPeriodo(f.fecha, i.periodo));
      const conMonto = pendientes.map((f) => ({ moneda: f.moneda, monto: pendienteDe(f, notas), vencida: venceDe(f) < hoy }));
      const vencidas = conMonto.filter((x) => x.vencida);
      return {
        titulo: cliente ? `${cliente} nos debe` : "Por cobrar",
        valor: montos(conMonto),
        detalle: [
          `${plural(pendientes.length, "comprobante", "comprobantes")} por cobrar${i.periodo ? `, emitidos ${cuando(i.periodo)}` : ""}.`,
          vencidas.length ? `Vencido: ${montos(vencidas)} en ${plural(vencidas.length, "comprobante", "comprobantes")}.` : "Nada vencido.",
          "Neto: total menos detracción, notas de crédito y pagos a cuenta, como en Cobranzas.",
        ],
        enlace: { href: "/cobranzas", texto: "Ver en Cobranzas" },
      };
    }
    case "facturado": {
      // Comprobantes aceptados por SUNAT con IGV: facturas, boletas y notas de débito suman; las notas de crédito restan.
      const comprobantes = d.facturas.filter((f) => aceptadoSunat(f) && enPeriodo(f.fecha, i.periodo) && (!cliente || mismo(f.cliente, cliente)));
      const nc = comprobantes.filter((f) => f.tipo === "N. Crédito");
      const ventas = comprobantes.filter((f) => f.tipo === "Factura" || f.tipo === "Boleta");
      const nd = comprobantes.filter((f) => f.tipo === "N. Débito");
      return {
        titulo: `Facturado${cliente ? ` a ${cliente}` : ""} ${cuando(i.periodo)}`.trim(),
        valor: montos(comprobantes.map((f) => ({ moneda: f.moneda, monto: f.tipo === "N. Crédito" ? -totalDe(f) : totalDe(f) }))),
        detalle: [
          [plural(ventas.length, "factura o boleta", "facturas y boletas"), nd.length ? `más ${plural(nd.length, "nota de débito", "notas de débito")}` : "", nc.length ? `menos ${plural(nc.length, "nota de crédito", "notas de crédito")}` : ""].filter(Boolean).join(", ") + ".",
          "Con IGV y solo comprobantes aceptados por SUNAT.",
        ],
        enlace: pantallas.includes("/facturacion") ? { href: "/facturacion", texto: "Ver en Facturación" } : { href: "/cobranzas", texto: "Ver en Cobranzas" },
      };
    }
    case "viajes": {
      const viajes = d.viajes.filter((v) => v.estado !== "Cancelado" && enPeriodo(fechaDeViaje(v), i.periodo) && (!cliente || mismo(v.cliente, cliente)));
      const porEstado = ["Programado", "En curso", "Culminado", "Devuelto"]
        .map((e) => [e, viajes.filter((v) => v.estado === e).length] as const)
        .filter(([, n]) => n > 0)
        .map(([e, n]) => `${e}: ${n}`);
      return {
        titulo: `Viajes${cliente ? ` de ${cliente}` : ""} ${cuando(i.periodo)}`.trim(),
        valor: String(viajes.length),
        detalle: [porEstado.length ? porEstado.join(" · ") : "Ninguno.", "Sin contar los cancelados; por la fecha del viaje (o de registro si no la tiene)."],
        enlace: { href: "/operaciones", texto: "Ver en Operaciones" },
      };
    }
    case "combustible": {
      let placa = "";
      if (i.placa) {
        placa = placaDeFlota(i.placa, [...new Set([...d.vehiculos.map((v) => v.placa), ...d.combustible.map((c) => c.placa)])]);
        if (!placa) return { titulo: NOMBRE_CONSULTA.combustible, valor: "—", detalle: [`No encontré la placa “${i.placa}” en la flota.`] };
      }
      const cargas = d.combustible.filter((c) => enPeriodo(c.fecha, i.periodo) && (!placa || c.placa === placa));
      const galones = r2(cargas.reduce((s, c) => s + (Number(c.galones) || 0), 0));
      const total = r2(cargas.reduce((s, c) => s + (Number(c.monto) || 0), 0));
      return {
        titulo: `Combustible${placa ? ` de ${placa}` : ""} ${cuando(i.periodo)}`.trim(),
        valor: dinero(total, "PEN"),
        detalle: [
          `${galones.toLocaleString("es-PE")} galones en ${plural(cargas.length, "carga", "cargas")}.`,
          ...(galones > 0 ? [`Promedio: ${dinero(r2(total / galones), "PEN")} por galón.`] : []),
        ],
        enlace: { href: "/combustible", texto: "Ver en Combustible" },
      };
    }
    case "documentos_por_vencer": {
      const docs = [
        ...(acceso("/conductores") ? d.conductores.flatMap((c) => (c.documentos ?? []).map((doc) => ({ doc, de: c.nombre }))) : []),
        ...(acceso("/vehiculos") ? d.vehiculos.flatMap((v) => ((v as Vehiculo & { documentos?: DocumentoConductor[] }).documentos ?? []).map((doc) => ({ doc, de: v.placa }))) : []),
      ].map(({ doc, de }) => ({ tipo: doc.tipo, de, vence: fechaISO(doc.vencimiento) }));
      const enRango = docs.filter((x) => x.vence && enPeriodo(x.vence, i.periodo) && (i.periodo || x.vence >= hoy)).sort((a, b) => a.vence.localeCompare(b.vence));
      const vencidos = docs.filter((x) => x.vence && x.vence < hoy).length;
      return {
        titulo: `Documentos que vencen ${cuando(i.periodo) || "desde hoy"}`,
        valor: String(enRango.length),
        detalle: [
          ...enRango.slice(0, 5).map((x) => `${x.tipo} · ${x.de} · ${x.vence < hoy ? "venció" : "vence"} el ${fecha(x.vence)}`),
          ...(enRango.length > 5 ? [`Y ${enRango.length - 5} más.`] : []),
          vencidos ? `Vencidos a la fecha: ${vencidos}.` : "Ninguno vencido a la fecha.",
        ],
        enlace: acceso("/conductores") ? { href: "/conductores", texto: "Ver en Conductores" } : { href: "/vehiculos", texto: "Ver en Flota" },
      };
    }
  }
}
