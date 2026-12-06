"use client";

import { useEffect } from "react";
import { api, getToken } from "@/lib/api";

// Envía al backend los errores de JavaScript que ocurren en el navegador, para que queden como
// alerta en los logs de Railway (de otro modo se pierden). No cambia nada en pantalla.
// Se omiten: errores de otros orígenes (extensiones del navegador), los de la API (el backend ya
// los registra), los repetidos y el ruido conocido; como máximo 5 por carga de página.
const MAX_POR_PAGINA = 5;
const RUIDO = /ResizeObserver loop|^Script error\.?$/i;

export function MonitorErrores() {
  useEffect(() => {
    const enviados = new Set<string>();

    function reportar(mensaje: string, detalle?: string) {
      const texto = (mensaje || "").trim();
      if (!texto || RUIDO.test(texto) || !getToken()) return;
      const clave = texto.slice(0, 200);
      if (enviados.has(clave) || enviados.size >= MAX_POR_PAGINA) return;
      enviados.add(clave);
      api
        .post("/monitoreo/errores", { mensaje: texto.slice(0, 500), detalle: (detalle || "").slice(0, 4000), ruta: window.location.pathname.slice(0, 300) })
        .catch(() => { /* si no se puede reportar, no se insiste */ });
    }

    function alError(e: ErrorEvent) {
      if (e.filename && !e.filename.startsWith(window.location.origin)) return;
      reportar(e.message || String(e.error ?? ""), e.error instanceof Error ? e.error.stack : undefined);
    }

    function alRechazo(e: PromiseRejectionEvent) {
      const r = e.reason;
      if (r && typeof r === "object" && "status" in r && "network" in r) return; // ApiError
      reportar(r instanceof Error ? r.message : String(r ?? ""), r instanceof Error ? r.stack : undefined);
    }

    window.addEventListener("error", alError);
    window.addEventListener("unhandledrejection", alRechazo);
    return () => {
      window.removeEventListener("error", alError);
      window.removeEventListener("unhandledrejection", alRechazo);
    };
  }, []);

  return null;
}
