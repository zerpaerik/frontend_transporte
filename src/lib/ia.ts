import { useEffect, useState } from "react";
import { apiIa, type CamposIa } from "./api";

// La IA es opcional: si el servidor no la tiene configurada (o no responde), los botones no se
// muestran y las pantallas funcionan a mano como siempre. El estado se consulta una vez por carga.
let estado: Promise<boolean> | null = null;
export function iaHabilitada(): Promise<boolean> {
  if (!estado) {
    estado = apiIa.estado().then((e) => !!e.habilitada).catch(() => { estado = null; return false; });
  }
  return estado;
}

export function useIaHabilitada(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let vivo = true;
    iaHabilitada().then((v) => { if (vivo) setOk(v); });
    return () => { vivo = false; };
  }, []);
  return ok;
}

// Igual que en el backend: un campo sigue "como lo dejó la IA" si no cambió (sin importar
// mayúsculas, espacios ni "1133" vs 1133.00).
export function mismoValor(a: unknown, b: unknown): boolean {
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) ? Number(v) : NaN);
  const na = num(a), nb = num(b);
  if (!isNaN(na) && !isNaN(nb)) return Math.abs(na - nb) < 0.005;
  const txt = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return txt(a) === txt(b);
}

/** Registra qué se hizo con la propuesta (para medir el piloto). Nunca interrumpe a la persona. */
export function registrarResultadoIa(id: string, estado: "aceptada" | "descartada", aplicados: CamposIa, final?: CamposIa) {
  if (!id) return;
  apiIa.resultado(id, { estado, aplicados, final }).catch(() => { /* la medición no debe molestar */ });
}
