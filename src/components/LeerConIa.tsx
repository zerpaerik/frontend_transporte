"use client";

import { useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { apiIa, fileToBase64, type LecturaIa, type TipoDocumentoIa } from "@/lib/api";
import { useIaHabilitada } from "@/lib/ia";

const ACEPTA_IA = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/**
 * Botón "Leer con IA": envía el documento al backend y devuelve los campos que propone la IA.
 * No se muestra si la IA no está configurada. `archivo`: undefined = el botón abre su propio
 * selector; null = aún no hay archivo elegido (deshabilitado); File = lee ese archivo.
 */
export function LeerConIa({
  tipo, entidadId, archivo, etiqueta = "Leer con IA", onLeido, className = "",
}: {
  tipo: TipoDocumentoIa;
  entidadId?: string;
  archivo?: File | null;
  etiqueta?: string;
  onLeido: (lectura: LecturaIa, archivo: File) => void;
  className?: string;
}) {
  const habilitada = useIaHabilitada();
  const ref = useRef<HTMLInputElement>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState("");
  if (!habilitada) return null;

  async function leer(file: File) {
    setAviso("");
    if (!ACEPTA_IA.includes(file.type)) { setAviso("La IA lee archivos PDF, JPG, PNG o WEBP."); return; }
    if (file.size > 10 * 1024 * 1024) { setAviso("El archivo supera 10 MB: la IA no puede leerlo."); return; }
    setLeyendo(true);
    try {
      const lectura = await apiIa.leer({ tipo, mime: file.type, base64: await fileToBase64(file), entidadId });
      setAviso(lectura.aviso);
      onLeido(lectura, file);
    } catch (e) {
      setAviso((e as Error).message || "No se pudo leer con IA. Completa los datos a mano.");
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        disabled={leyendo || archivo === null}
        onClick={() => (archivo ? leer(archivo) : ref.current?.click())}
        title={archivo === null ? "Elige primero el archivo" : "La IA lee el documento y completa los campos para que los revises"}
        className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Sparkles size={14} /> {leyendo ? "Leyendo…" : etiqueta}
      </button>
      {archivo === undefined ? (
        <input ref={ref} type="file" accept={ACEPTA_IA.join(",")} className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) leer(f); }} />
      ) : null}
      {aviso ? <span className="text-xs text-amber-700">{aviso}</span> : null}
    </div>
  );
}

/** Marca un campo que llenó la IA y que aún no se ha cambiado. */
export function MarcaIa({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <span title="Sugerido por la IA: revísalo antes de guardar"
      className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-violet-50 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
      <Sparkles size={10} /> IA
    </span>
  );
}
