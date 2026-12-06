"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { apiIa, type InterpretacionPregunta } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/store";
import { canAccess } from "@/lib/nav";
import { fecha, hoyPeru } from "@/lib/format";
import { registrarResultadoIa, useIaHabilitada } from "@/lib/ia";
import { NOMBRE_CONSULTA, responderPregunta } from "@/lib/preguntas";

const MAX_PREGUNTA = 300; // el mismo límite del servidor
const EJEMPLOS = ["¿Cuánto nos deben en total?", "¿Cuánto facturamos este mes?", "¿Cuántos viajes hicimos este mes?", "¿Qué documentos vencen este mes?"];

/**
 * Preguntas sobre los datos de la empresa. La IA solo interpreta la pregunta (qué consultar, de qué
 * cliente y en qué periodo); la respuesta se calcula aquí con las reglas de cada pantalla y con los
 * datos que la persona ya puede ver. No aparece si la IA no está configurada.
 */
export function PreguntaDashboard() {
  const habilitada = useIaHabilitada();
  const { user } = useAuth();
  const datos = useData();
  const [pregunta, setPregunta] = useState("");
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [resultado, setResultado] = useState<{ id: string; pregunta: string; interpretacion: InterpretacionPregunta } | null>(null);
  const [clienteElegido, setClienteElegido] = useState<string | null>(null);
  const [opinion, setOpinion] = useState<"" | "si" | "no">("");
  // Una respuesta que llega tarde no debe pisar la de una pregunta más reciente.
  const turno = useRef(0);
  useEffect(() => () => { turno.current++; }, []);

  if (!habilitada || !user) return null;

  async function preguntar(e?: FormEvent, texto = pregunta) {
    e?.preventDefault();
    const q = texto.trim();
    if (!q || cargando) return;
    const mio = ++turno.current;
    setCargando(true); setAviso(""); setResultado(null); setClienteElegido(null); setOpinion("");
    try {
      const r = await apiIa.pregunta(q);
      if (mio !== turno.current) return;
      if (r.interpretacion) setResultado({ id: r.id, pregunta: q, interpretacion: r.interpretacion });
      else setAviso(r.aviso || "No pude interpretar la pregunta.");
    } catch (err) {
      if (mio === turno.current) setAviso((err as Error).message || "No se pudo consultar a la IA. Inténtalo más tarde.");
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }

  function opinar(sirvio: boolean) {
    if (!resultado || opinion) return;
    setOpinion(sirvio ? "si" : "no");
    registrarResultadoIa(resultado.id, sirvio ? "aceptada" : "descartada", {});
  }

  const rol = user.rol;
  const respuesta = resultado ? responderPregunta(resultado.interpretacion, datos, hoyPeru(), (href) => canAccess(rol, href), clienteElegido) : null;
  const i = resultado?.interpretacion;
  const entendido = i
    ? [NOMBRE_CONSULTA[i.consulta], clienteElegido || i.cliente, i.placa, i.periodo ? `${fecha(i.periodo.desde)} – ${fecha(i.periodo.hasta)}` : "todas las fechas"].filter(Boolean).join(" · ")
    : "";

  return (
    <div className="mb-6 rounded-2xl border border-violet-200 bg-white p-4 sm:p-5">
      <form onSubmit={preguntar} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="pregunta-dashboard">Pregunta sobre tus datos</label>
        <input id="pregunta-dashboard" value={pregunta} maxLength={MAX_PREGUNTA} onChange={(e) => setPregunta(e.target.value)}
          placeholder="Pregunta sobre tus datos, p. ej. ¿Cuánto nos debe Agrícola del Sur?"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
        <button type="submit" disabled={cargando || !pregunta.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
          <Sparkles size={15} /> {cargando ? "Consultando…" : "Preguntar"}
        </button>
      </form>

      {!resultado && !aviso && !cargando ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EJEMPLOS.map((ej) => (
            <button key={ej} type="button" onClick={() => { setPregunta(ej); preguntar(undefined, ej); }}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-500 hover:border-violet-300 hover:text-violet-700">{ej}</button>
          ))}
        </div>
      ) : null}

      {aviso ? <p className="mt-3 text-sm text-amber-700">{aviso}</p> : null}

      {respuesta ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <div className="text-sm font-semibold text-slate-600">{respuesta.titulo}</div>
          {respuesta.valor ? <div className="mt-0.5 text-2xl font-extrabold tabular text-slate-900">{respuesta.valor}</div> : null}
          {respuesta.opciones?.length ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {respuesta.opciones.map((o) => (
                <button key={o} type="button" onClick={() => setClienteElegido(o)}
                  className="rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-sm font-medium text-violet-700 hover:bg-violet-50">{o}</button>
              ))}
            </div>
          ) : null}
          {respuesta.detalle.length ? (
            <ul className="mt-2 space-y-0.5 text-sm text-slate-600">{respuesta.detalle.map((l, n) => <li key={n}>{l}</li>)}</ul>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs text-slate-500">
            <span title="Lo que la IA entendió de la pregunta; el cálculo lo hace el sistema">Entendí: {entendido}</span>
            <span className="flex items-center gap-3">
              {respuesta.enlace ? (
                <Link href={respuesta.enlace.href} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700">{respuesta.enlace.texto} <ArrowRight size={12} /></Link>
              ) : null}
              {opinion ? (
                <span className="text-slate-400">{opinion === "si" ? "¡Gracias!" : "Gracias, lo tendremos en cuenta."}</span>
              ) : (
                <span className="flex items-center gap-1.5">
                  ¿Te sirvió?
                  <button type="button" onClick={() => opinar(true)} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-600 hover:border-emerald-300 hover:text-emerald-700">Sí</button>
                  <button type="button" onClick={() => opinar(false)} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-700">No</button>
                </span>
              )}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
