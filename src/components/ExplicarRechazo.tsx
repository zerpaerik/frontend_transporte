"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { apiIa, type ExplicacionRechazo as Explicacion } from "@/lib/api";
import { registrarResultadoIa, useIaHabilitada } from "@/lib/ia";
import { tieneRechazo } from "@/lib/lecturas-ia";

/**
 * "Explicar con IA": traduce el rechazo u observación de SUNAT o MiFact a lenguaje simple y dice qué
 * campo corregir. Solo explica, no cambia el documento. No aparece si la IA no está configurada ni
 * si el documento no tiene un rechazo que explicar.
 */
export function ExplicarRechazo({
  documento, id, estadoDocumento, mensaje, notasDelSistema = [],
}: {
  documento: "factura" | "guia";
  id: string;
  estadoDocumento: string;
  mensaje: string;
  notasDelSistema?: string[];
}) {
  const habilitada = useIaHabilitada();
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState<{ id: string; explicacion: Explicacion } | null>(null);
  const [aviso, setAviso] = useState("");
  const [opinion, setOpinion] = useState<"" | "si" | "no">("");
  // Si cambia el documento o su mensaje, la explicación anterior ya no corresponde (ni una respuesta en camino).
  const actual = `${documento}|${id}|${estadoDocumento}|${mensaje}`;
  const vigente = useRef(actual);
  useEffect(() => {
    vigente.current = actual;
    setRespuesta(null); setAviso(""); setOpinion(""); setCargando(false);
  }, [actual]);

  if (!habilitada || !tieneRechazo(estadoDocumento, mensaje, notasDelSistema)) return null;

  async function explicar() {
    const pedido = actual;
    setCargando(true); setAviso("");
    try {
      const r = await apiIa.explicarRechazo({ documento, id });
      if (vigente.current !== pedido) return;
      if (r.explicacion) setRespuesta({ id: r.id, explicacion: r.explicacion });
      else setAviso(r.aviso || "La IA no pudo explicar este mensaje.");
    } catch (e) {
      if (vigente.current === pedido) setAviso((e as Error).message || "No se pudo explicar con IA. Revisa el mensaje de SUNAT o MiFact.");
    } finally {
      if (vigente.current === pedido) setCargando(false);
    }
  }

  function opinar(sirvio: boolean) {
    if (!respuesta || opinion) return;
    setOpinion(sirvio ? "si" : "no");
    registrarResultadoIa(respuesta.id, sirvio ? "aceptada" : "descartada", {});
  }

  if (!respuesta) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={cargando}
          onClick={explicar}
          title="La IA explica el mensaje en lenguaje simple y dice qué campo corregir"
          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles size={14} /> {cargando ? "Explicando…" : "Explicar con IA"}
        </button>
        {aviso ? <span className="text-xs text-amber-700">{aviso}</span> : null}
      </div>
    );
  }

  const { resumen, causa, campo, pasos } = respuesta.explicacion;
  const observado = estadoDocumento === "103";
  return (
    <div className="mt-2 rounded-lg bg-violet-50 px-3 py-2.5 text-xs text-violet-900 ring-1 ring-inset ring-violet-200">
      <div className="flex items-center gap-1.5 font-semibold text-violet-700"><Sparkles size={13} /> Explicación con IA</div>
      <p className="mt-1.5 text-sm text-slate-800">{resumen}</p>
      {causa ? <p className="mt-1.5"><b>Por qué:</b> {causa}</p> : null}
      {campo && campo !== "Otro" ? <p className="mt-1"><b>{observado ? "Qué revisar:" : "Qué corregir:"}</b> {campo}</p> : null}
      {pasos.length ? (
        <ol className="mt-1 list-decimal space-y-0.5 pl-4">
          {pasos.map((p, i) => <li key={i}>{p}</li>)}
        </ol>
      ) : null}
      <p className="mt-2 text-[11px] text-violet-700/80">Generada por IA a partir del mensaje de SUNAT o MiFact: verifícala antes de corregir el documento.</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-violet-200 pt-1.5">
        {opinion ? (
          <span className="text-violet-700">Gracias, tu respuesta ayuda a medir si la explicación sirve.</span>
        ) : (
          <>
            <span>¿Te sirvió?</span>
            <button type="button" onClick={() => opinar(true)} className="rounded-md px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 hover:bg-violet-100">Sí</button>
            <button type="button" onClick={() => opinar(false)} className="rounded-md px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 hover:bg-violet-100">No</button>
          </>
        )}
      </div>
    </div>
  );
}
