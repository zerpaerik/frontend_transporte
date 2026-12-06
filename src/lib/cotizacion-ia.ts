import type { CamposIa, CotizacionItem, ServicioPropuestoIa } from "./api";
import { claveTarifa, revisarDestino } from "./destinos";

// Pasa a ítems de la cotización los servicios que la IA ordenó a partir del mensaje del cliente.
// Los lugares se acercan a los catálogos de la empresa (puertos y destinos del tarifario) solo
// cuando el parecido es claro; si no, quedan como los escribió el cliente. El precio no viene de la
// IA: lo pone la persona. Son funciones puras: se prueban en test/cotizacion-ia.test.ts.

export type CamposServicio = Required<Pick<CotizacionItem, "operacion" | "tamanio" | "tipoCarga" | "origen" | "destino" | "devolucion">> & { cantidad: number };

const CAMPOS: (keyof CamposServicio)[] = ["operacion", "tamanio", "tipoCarga", "cantidad", "origen", "destino", "devolucion"];

/** El nombre del catálogo que corresponde al lugar escrito (igual o claramente parecido), o el lugar tal cual. */
export function lugarDeCatalogo(lugar: string, catalogo: string[]): string {
  const l = (lugar || "").trim();
  if (!l) return "";
  const igual = catalogo.find((c) => claveTarifa(c) === claveTarifa(l));
  return igual ?? revisarDestino(l, catalogo).sugerencia ?? l;
}

export function itemsDePropuesta(servicios: ServicioPropuestoIa[], catalogos: { puertos: string[]; destinos: string[] }): CamposServicio[] {
  return servicios.map((s) => ({
    operacion: s.operacion || "",
    tamanio: s.tamanio || "",
    tipoCarga: s.tipoCarga || "GENERAL",
    cantidad: s.cantidad > 0 ? s.cantidad : 1,
    origen: lugarDeCatalogo(s.origen, catalogos.puertos),
    destino: lugarDeCatalogo(s.destino, catalogos.destinos),
    devolucion: lugarDeCatalogo(s.devolucion, catalogos.puertos),
  }));
}

/** Lo que llenó la IA, por servicio ("s1.destino"), para medir cuánto corrigió la persona. Solo campos con valor. */
export function camposAplicados(items: CamposServicio[]): CamposIa {
  const out: CamposIa = {};
  items.forEach((item, i) => {
    for (const c of CAMPOS) if (item[c] !== "") out[`s${i + 1}.${c}`] = item[c];
  });
  return out;
}

/** Lo que quedó en esos mismos campos al guardar (vacío si la persona quitó el ítem). */
export function camposFinales(aplicados: CamposIa, actuales: (Partial<CotizacionItem> | undefined)[]): CamposIa {
  const out: CamposIa = {};
  for (const clave of Object.keys(aplicados)) {
    const [servicio, campo] = clave.split(".");
    const item = actuales[Number(servicio.slice(1)) - 1];
    const valor = item?.[campo as keyof CotizacionItem];
    out[clave] = typeof valor === "number" || typeof valor === "string" ? valor : "";
  }
  return out;
}

/** ¿El ítem sigue vacío, como lo deja "Nueva cotización"? Entonces la propuesta lo reemplaza en vez de sumarse. */
export function itemVacio(i: Partial<CotizacionItem> & { _manual?: boolean }): boolean {
  return !i._manual && !(Number(i.precio) > 0) && !i.operacion && !i.tamanio && !i.origen && !i.destino && !i.devolucion;
}
