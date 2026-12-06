"use client";

import { useEffect, useRef, useState } from "react";
import { X, Search, Sparkles } from "lucide-react";
import { LeerConIa, MarcaIa } from "./LeerConIa";
import { mismoValor, registrarResultadoIa } from "@/lib/ia";
import type { CamposIa, LecturaIa, TipoDocumentoIa } from "@/lib/api";

// Aviso bajo un campo (p. ej. "no está en el tarifario"); con `valor`, un botón lo aplica al campo.
export interface AyudaCampo { texto: string; valor?: string; accion?: string }

// Lectura de un documento con IA para llenar el formulario: `aplicar` dice a qué campos va lo leído
// y qué avisar. Lo aplicado queda marcado "IA" hasta que se cambia y se mide al guardar.
export interface LectorIa {
  tipo: TipoDocumentoIa;
  etiqueta?: string;
  aplicar: (campos: CamposIa, valores: Record<string, string>) => { valores: Record<string, string>; avisos?: string[] };
}
interface LecturaAplicada { id: string; aplicados: Record<string, string>; antes: Record<string, string>; avisos: string[] }

export type Field = (
  | { name: string; label: string; type: "text" | "date"; required?: boolean; placeholder?: string; full?: boolean; default?: string }
  | { name: string; label: string; type: "number"; required?: boolean; placeholder?: string; step?: number; full?: boolean; default?: number }
  | { name: string; label: string; type: "select"; options: string[]; required?: boolean; full?: boolean; default?: string }
  | { name: string; label: string; type: "combo"; options: string[]; required?: boolean; full?: boolean; default?: string; placeholder?: string }
) & { ayuda?: AyudaCampo };

export type FormValues = Record<string, string | number>;

function fieldDefault(f: Field): string {
  // Un select sin default toma su primera opción (usar || para que "" caiga a la primera:
  // así el estado coincide con lo que muestra el navegador y no falla el "obligatorio").
  if (f.type === "select") return f.default || f.options[0] || "";
  // El combo (buscable) arranca vacío para que el usuario escriba y busque.
  if (f.type === "combo") return f.default != null ? String(f.default) : "";
  // Los numéricos en 0 arrancan vacíos para no mostrar el "0" antes del número.
  if (f.type === "number") return f.default != null && f.default !== 0 ? String(f.default) : "";
  return f.default != null ? String(f.default) : "";
}

// Select con buscador (para listas largas, p. ej. clientes).
function SearchCombo({ value, options, placeholder, onChange }: { value: string; options: string[]; placeholder?: string; onChange: (v: string) => void }) {
  const [openList, setOpenList] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpenList(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const query = q.trim().toLowerCase();
  const filtered = (query ? options.filter((o) => o.toLowerCase().includes(query)) : options).slice(0, 60);
  return (
    <div ref={ref} className="relative">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={openList ? q : value}
          placeholder={placeholder || "Buscar…"}
          onFocus={() => { setQ(""); setOpenList(true); }}
          onChange={(e) => { setQ(e.target.value); setOpenList(true); }}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
        />
      </div>
      {openList ? (
        <div className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
          {filtered.length === 0 ? <div className="px-3 py-2 text-sm text-slate-400">Sin resultados</div> : null}
          {filtered.map((o) => (
            <button type="button" key={o} onMouseDown={(e) => { e.preventDefault(); onChange(o); setQ(""); setOpenList(false); }}
              className={`block w-full truncate px-3 py-1.5 text-left text-sm hover:bg-brand-50 ${o === value ? "font-semibold text-brand-700" : "text-slate-700"}`}>
              {o || "— (ninguno)"}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// Inicializa en varias pasadas para resolver campos que aparecen según otros
// (p. ej. "Placa de la carreta alquilada" cuando eliges alquilar).
function computeInitial(resolve: (v: Record<string, string>) => Field[]): Record<string, string> {
  let vals: Record<string, string> = {};
  for (let i = 0; i < 4; i++) {
    let changed = false;
    const next = { ...vals };
    for (const f of resolve(vals)) {
      if (!(f.name in next)) { next[f.name] = fieldDefault(f); changed = true; }
    }
    vals = next;
    if (!changed) break;
  }
  return vals;
}

export function FormModal({
  open, title, subtitle, fields, submitLabel = "Guardar", onSubmit, onClose, lectorIa,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  fields: Field[] | ((values: Record<string, string>) => Field[]);
  submitLabel?: string;
  onSubmit: (values: FormValues) => void;
  onClose: () => void;
  lectorIa?: LectorIa;
}) {
  const resolve = (vals: Record<string, string>) => (typeof fields === "function" ? fields(vals) : fields);
  const [values, setValues] = useState<Record<string, string>>(() => computeInitial(resolve));
  const [error, setError] = useState("");
  const [ia, setIa] = useState<LecturaAplicada | null>(null);
  // Valores al momento en que responde la IA (la persona pudo seguir escribiendo mientras leía).
  const actuales = useRef(values);
  actuales.current = values;

  useEffect(() => {
    if (open) {
      setValues(computeInitial(resolve));
      setError("");
      setIa(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const flds = resolve(values);

  // Al cambiar un campo pueden cambiar los demás (p. ej. Tracto/Carreta cambia las placas y las
  // posiciones): los campos nuevos toman su valor por defecto y un select cuyo valor ya no está
  // entre sus nuevas opciones se reinicia (un valor antiguo que nunca estuvo en la lista se respeta).
  function conCambio(s: Record<string, string>, name: string, v: string): Record<string, string> {
    const antes = resolve(s);
    const next = { ...s, [name]: v };
    for (const f of resolve(next)) {
      if (!(f.name in next)) { next[f.name] = fieldDefault(f); continue; }
      if (f.type !== "select" || f.name === name || f.options.includes(next[f.name])) continue;
      const prev = antes.find((p) => p.name === f.name);
      if (prev?.type === "select" && prev.options.includes(next[f.name])) {
        next[f.name] = f.default && f.options.includes(f.default) ? f.default : f.options[0] ?? "";
      }
    }
    return next;
  }
  function set(name: string, v: string) {
    setValues((s) => conCambio(s, name, v));
  }

  // Aplica lo leído por la IA: solo a campos que existen y, en una lista, si el valor es una opción.
  // Si reemplaza algo ya escrito, lo avisa para que se revise.
  function aplicarLectura(lectura: LecturaIa) {
    if (!lectorIa || !lectura.id || !Object.keys(lectura.campos).length) return; // el aviso dice que se complete a mano
    const { valores: propuestos, avisos = [] } = lectorIa.aplicar(lectura.campos, actuales.current);
    let next = actuales.current;
    const aplicados: Record<string, string> = {};
    const antes: Record<string, string> = {};
    for (const [name, v] of Object.entries(propuestos)) {
      const f = resolve(next).find((x) => x.name === name);
      if (!f || !v) continue;
      if ((f.type === "select" || f.type === "combo") && !f.options.includes(v)) { avisos.push(`${f.label}: «${v}» no está en la lista.`); continue; }
      const previo = next[name] ?? "";
      if (previo.trim() && !mismoValor(previo, v)) avisos.push(`${f.label}: reemplaza «${previo}».`);
      antes[name] = previo;
      next = conCambio(next, name, v);
      aplicados[name] = v;
    }
    setValues(next);
    setIa({ id: lectura.id, aplicados, antes, avisos });
  }
  function descartarLectura() {
    if (!ia) return;
    setValues((s) => Object.entries(ia.antes).reduce((acc, [name, v]) => conCambio(acc, name, v), s));
    registrarResultadoIa(ia.id, "descartada", ia.aplicados);
    setIa(null);
  }
  const enIa = (name: string) => !!ia && name in ia.aplicados && mismoValor(ia.aplicados[name], values[name]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const current = resolve(values);
    for (const f of current) {
      if (f.required && !String(values[f.name] ?? "").trim()) {
        setError(`El campo "${f.label}" es obligatorio.`);
        return;
      }
    }
    const out: FormValues = {};
    for (const f of current) {
      const raw = values[f.name] ?? "";
      out[f.name] = f.type === "number" ? Number(raw || 0) : raw;
    }
    // Se mide cuántos de los campos que llenó la IA terminaron cambiados.
    if (ia) registrarResultadoIa(ia.id, "aceptada", ia.aplicados, Object.fromEntries(Object.keys(ia.aplicados).map((k) => [k, values[k] ?? ""])));
    onSubmit(out);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-6">
      <div className="mt-8 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
            {lectorIa && !ia ? (
              <LeerConIa tipo={lectorIa.tipo} etiqueta={lectorIa.etiqueta} onLeido={aplicarLectura} className="sm:col-span-2" />
            ) : null}
            {ia ? (
              <div className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800 ring-1 ring-inset ring-violet-200 sm:col-span-2">
                <Sparkles size={14} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <b>Leído por la IA:</b> revisa los campos marcados antes de guardar.
                  {ia.avisos.map((a) => <span key={a} className="mt-1 block text-amber-700">{a}</span>)}
                </div>
                <button type="button" onClick={descartarLectura} className="shrink-0 font-semibold underline hover:text-violet-950">Descartar</button>
              </div>
            ) : null}
            {flds.map((f) => (
              <div key={f.name} className={f.full ? "sm:col-span-2" : ""}>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {f.label} {f.required ? <span className="text-brand-600">*</span> : null}<MarcaIa visible={enIa(f.name)} />
                </label>
                {f.type === "combo" ? (
                  <SearchCombo value={values[f.name] ?? ""} options={f.options} placeholder={f.placeholder} onChange={(v) => set(f.name, v)} />
                ) : f.type === "select" ? (
                  <select
                    value={values[f.name] ?? ""}
                    onChange={(e) => set(f.name, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                  >
                    {f.options.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.type}
                    inputMode={f.type === "number" ? "decimal" : undefined}
                    step={f.type === "number" ? f.step ?? "any" : undefined}
                    value={values[f.name] ?? ""}
                    placeholder={f.type !== "date" ? f.placeholder : undefined}
                    onChange={(e) => set(f.name, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                  />
                )}
                {f.ayuda ? (
                  <p className="mt-1 text-xs text-amber-700">
                    {f.ayuda.texto}
                    {f.ayuda.valor !== undefined ? (
                      <button type="button" onClick={() => set(f.name, f.ayuda!.valor!)} className="ml-1.5 font-semibold underline hover:text-amber-900">
                        {f.ayuda.accion || "Usar"}
                      </button>
                    ) : null}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          {error ? (
            <div className="mx-6 mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-inset ring-rose-200">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              Cancelar
            </button>
            <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
