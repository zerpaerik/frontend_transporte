import { devolucionPendiente } from "./format";

// Origen y llegada del viaje TAL COMO VAN EN LA FACTURA. En Operaciones el viaje siempre guarda
// origen = puerto y destino = distrito (de ese distrito sale el bono del conductor, así que el viaje
// no se toca). En EXPORTACIÓN la factura parte del distrito y llega al PUERTO DE INGRESO (el campo
// "devolucion" del viaje), no al puerto de recojo; si el de ingreso aún está por confirmar, se usa
// el de recojo para no dejar la llegada vacía.

// El tipo de operación es un catálogo que cada empresa nombra a su gusto: se reconoce cualquier
// nombre que empiece por "EXP" (EXP, EXPO, Exportación, EXPORT…), con o sin tilde.
export const esExportacion = (operacion?: string) =>
  /(^|[^A-Z])EXP/.test(String(operacion || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase());

export interface ViajeTramo {
  operacion?: string;
  origen?: string;
  destino?: string;
  devolucion?: string;
}

export function tramoFactura(v: ViajeTramo): { origen: string; destino: string } {
  const o = String(v.origen || "");
  const d = String(v.destino || "");
  if (!esExportacion(v.operacion)) return { origen: o, destino: d };
  const ingreso = String(v.devolucion || "").trim();
  return { origen: d, destino: devolucionPendiente(ingreso) ? o : ingreso };
}
