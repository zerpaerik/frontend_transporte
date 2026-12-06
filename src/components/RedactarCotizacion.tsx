"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { apiIa, type RespuestaCotizacionIa } from "@/lib/api";
import { registrarResultadoIa, useIaHabilitada } from "@/lib/ia";

const MAX_MENSAJE = 4000; // el mismo límite del servidor

/**
 * "Redactar desde mensaje": la persona pega el correo o el WhatsApp del cliente y la IA ordena el
 * pedido en servicios (operación, ruta, contenedores y tipo de carga). Se revisa aquí antes de
 * pasarlo a la cotización; los precios los pone la persona. No aparece si la IA no está configurada.
 */
export function RedactarCotizacion({ cotizacionId, onUsar }: { cotizacionId?: string; onUsar: (r: RespuestaCotizacionIa) => void }) {
  const habilitada = useIaHabilitada();
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [redactando, setRedactando] = useState(false);
  const [respuesta, setRespuesta] = useState<RespuestaCotizacionIa | null>(null);
  const [aviso, setAviso] = useState("");
  if (!habilitada) return null;

  function cerrar() {
    setAbierto(false); setMensaje(""); setRespuesta(null); setAviso(""); setRedactando(false);
  }
  // Cerrar sin usarla también cuenta como descartada.
  function descartar() {
    if (respuesta?.id) registrarResultadoIa(respuesta.id, "descartada", {});
    cerrar();
  }
  function usar() {
    if (respuesta) onUsar(respuesta);
    cerrar();
  }
  async function redactar() {
    setAviso(""); setRedactando(true);
    try {
      const r = await apiIa.redactarCotizacion({ mensaje, cotizacionId });
      if (r.propuesta?.servicios.length) setRespuesta(r);
      else setAviso(r.aviso || "La IA no pudo ordenar este mensaje. Completa la cotización a mano.");
    } catch (e) {
      setAviso((e as Error).message || "No se pudo redactar con IA. Completa la cotización a mano.");
    } finally {
      setRedactando(false);
    }
  }

  const p = respuesta?.propuesta;
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} title="Pega el correo o WhatsApp del cliente y la IA arma los servicios para que los revises"
        className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-700 hover:bg-violet-100">
        <Sparkles size={15} /> Redactar desde mensaje
      </button>

      {abierto ? (
        // Solo se cierra con los botones: un clic fuera no debe perder el mensaje pegado ni la propuesta.
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 sm:p-6">
          <div className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-2xl" role="dialog" aria-label="Redactar desde el mensaje del cliente">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700"><Sparkles size={16} className="text-violet-600" /> Redactar desde el mensaje del cliente</span>
              <button onClick={descartar} title="Cerrar" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X size={20} /></button>
            </div>

            {!p ? (
              <div className="space-y-3 p-5">
                <textarea rows={9} value={mensaje} maxLength={MAX_MENSAJE} autoFocus onChange={(e) => setMensaje(e.target.value)}
                  placeholder="Pega aquí el correo o el mensaje de WhatsApp con el pedido…"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
                <p className="text-xs text-slate-500">
                  Antes de enviarlo a la IA se ocultan correos, teléfonos y números de documento. La IA ordena el pedido
                  en servicios; <span className="font-semibold">los precios los pones tú</span>.
                  <span className="float-right tabular text-slate-400">{mensaje.length}/{MAX_MENSAJE}</span>
                </p>
                {aviso ? <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</div> : null}
                <div className="flex justify-end gap-2">
                  <button onClick={cerrar} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancelar</button>
                  <button onClick={redactar} disabled={redactando || !mensaje.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
                    <Sparkles size={15} /> {redactando ? "Redactando…" : "Redactar"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 p-5">
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Servicios que pide · revísalos</div>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-500">
                        <tr><th className="px-3 py-2">Cant.</th><th className="px-3 py-2">Operación</th><th className="px-3 py-2">Contenedor</th><th className="px-3 py-2">Ruta</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {p.servicios.map((s, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2 tabular">{s.cantidad}</td>
                            <td className="px-3 py-2">{s.operacion || <span className="text-slate-400">—</span>}</td>
                            <td className="px-3 py-2">{[s.tamanio, s.tipoCarga].filter(Boolean).join(" · ") || <span className="text-slate-400">—</span>}</td>
                            <td className="px-3 py-2">
                              {[s.origen || "?", s.destino || "?"].join(" → ")}
                              {s.devolucion ? <span className="text-slate-500"> · devolución en {s.devolucion}</span> : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {respuesta?.cliente ? (
                  <p className="text-sm text-slate-600">
                    Cliente del catálogo: <span className="font-semibold text-slate-800">{respuesta.cliente.nombre}</span>
                    {respuesta.cliente.ruc ? <span className="tabular"> · RUC {respuesta.cliente.ruc}</span> : null}
                    <span className="text-slate-400"> (se usa si aún no elegiste uno)</span>
                  </p>
                ) : null}
                {p.faltantes.length ? (
                  <div className="rounded-lg border border-violet-200 bg-violet-50/60 px-3 py-2 text-sm text-violet-900">
                    <div className="font-semibold">Falta consultar al cliente:</div>
                    <ul className="mt-1 list-disc pl-5">{p.faltantes.map((f) => <li key={f}>{f}</li>)}</ul>
                  </div>
                ) : null}
                <div className="flex justify-end gap-2">
                  <button onClick={descartar} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Descartar</button>
                  <button onClick={usar} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-600">Usar en la cotización</button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
