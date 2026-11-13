"use client";

import { useEffect, useState } from "react";
import { Building2, Save, ShieldCheck, TriangleAlert, CheckCircle2, KeyRound, SearchCheck, Trash2, Link2 } from "lucide-react";
import { PageHeader, Card, Badge } from "@/components/ui";
import { apiEmisor, type EmisorConfig, type EmisorRespuesta, type CorrelativoTipo, type PruebaToken } from "@/lib/api";
import { UbigeoSelect } from "@/components/UbigeoSelect";
import { useAuth } from "@/lib/auth";

type Form = Omit<EmisorConfig, "id" | "sedeId">;

const VACIO: Form = {
  ruc: "", razonSocial: "", nombreComercial: "", ubigeo: "", direccionFiscal: "", codAnexo: "0000",
  serieFactura: "FN01", serieBoleta: "BN01", serieNotaCredito: "FN01", serieNotaDebito: "FD01", serieGuiaTransportista: "V001", registroMtc: "", puntoVenta: "",
  ctaDetraccion: "", porcDetraccion: 4, codDetraccion: "027", umbralDetraccion: 400,
  formatoImpresion: "001",
  correoEnvio: "", activo: false,
};

function Campo({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

export default function EmisorPage() {
  const { user } = useAuth();
  const sede = user?.sede;
  const [meta, setMeta] = useState<{ ambiente: "demo" | "prod"; esProd: boolean; integracionConfigurada: boolean } | null>(null);
  const [correlativos, setCorrelativos] = useState<CorrelativoTipo[]>([]);
  const [token, setTokenInfo] = useState<EmisorRespuesta["token"] | null>(null);
  const [servicio, setServicio] = useState<NonNullable<EmisorRespuesta["servicio"]>>({ url: "", origen: "" });
  const [f, setF] = useState<Form>(VACIO);
  const [cargando, setCargando] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);

  function aplicar(r: EmisorRespuesta) {
    // La API devuelve la fila completa; se quitan los campos que no se editan ni se deben
    // reenviar (id, sedeId, createdAt, updatedAt) para no chocar con la validación del backend.
    const { id: _id, sedeId: _sedeId, createdAt: _c, updatedAt: _u, ...rest } =
      r.config as EmisorConfig & { createdAt?: unknown; updatedAt?: unknown };
    void _id; void _sedeId; void _c; void _u;
    setF(rest);
    setMeta({ ambiente: r.ambiente, esProd: r.esProd, integracionConfigurada: r.integracionConfigurada });
    setCorrelativos(r.correlativos || []);
    setTokenInfo(r.token ?? null);
    setServicio(r.servicio ?? { url: "", origen: "" });
  }

  useEffect(() => {
    apiEmisor.get().then(aplicar).catch(() => {}).finally(() => setCargando(false));
  }, []);

  function set<K extends keyof Form>(k: K, v: Form[K]) {
    setF((p) => ({ ...p, [k]: v }));
    setOk(false);
  }

  async function guardar() {
    setBusy(true);
    try {
      aplicar(await apiEmisor.update(f));
      setOk(true);
    } catch (e) {
      alert((e as Error).message || "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function fijar(tipoDoc: string, desde: number) {
    try { aplicar(await apiEmisor.setCorrelativo(tipoDoc, desde)); }
    catch (e) { alert((e as Error).message || "No se pudo fijar el correlativo."); }
  }

  const esProd = meta?.esProd;

  return (
    <div>
      <PageHeader modulo="09" title="Datos del emisor — facturación electrónica"
        subtitle="Información de la empresa que emite los comprobantes ante SUNAT (vía MiFact). Cada empresa tiene su propia URL y token de MiFact; el ambiente (demo/prod) lo define el servidor." />

      {/* Empresa que se está editando (la de la sesión) */}
      {sede ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Editando los datos de: <b className="text-slate-800">{sede.nombre}</b>{sede.ruc ? <span className="text-slate-400">(RUC {sede.ruc})</span> : null}
          {sede.ruc && f.ruc.trim() && f.ruc.trim() !== sede.ruc ? (
            <Badge tone="red">El RUC del formulario ({f.ruc.trim()}) no es el de esta empresa</Badge>
          ) : null}
        </div>
      ) : null}

      {/* Banner de ambiente */}
      <div className={`mb-5 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${esProd ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50"}`}>
        {esProd ? <TriangleAlert className="text-rose-600" size={20} /> : <ShieldCheck className="text-emerald-600" size={20} />}
        <div className="text-sm">
          <span className={`font-bold ${esProd ? "text-rose-700" : "text-emerald-700"}`}>
            Ambiente: {cargando ? "…" : (esProd ? "PRODUCCIÓN — se envía real a SUNAT" : "DEMO — nada se envía a SUNAT")}
          </span>
          <span className="ml-2 text-slate-500">
            {meta?.integracionConfigurada ? "Integración configurada para esta empresa (URL + token)." : esProd ? "Falta la URL o el token de MiFact de esta empresa (cárgalos abajo)." : "Falta cargar la URL base o el token demo en el servidor."}
          </span>
        </div>
        <span className="ml-auto"><Badge tone={esProd ? "red" : "green"}>{cargando ? "…" : (esProd ? "PROD" : "DEMO")}</Badge></span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Empresa */}
        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500"><Building2 size={16} /> Empresa emisora</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Campo label="Razón social"><input className={inputCls} value={f.razonSocial} onChange={(e) => set("razonSocial", e.target.value)} placeholder="MGR SERVICIOS INTEGRADOS S.A.C." /></Campo></div>
            <Campo label="Nombre comercial" hint="Opcional"><input className={inputCls} value={f.nombreComercial} onChange={(e) => set("nombreComercial", e.target.value)} /></Campo>
            <Campo label="RUC"><input className={inputCls} value={f.ruc} onChange={(e) => set("ruc", e.target.value)} placeholder="20616110340" /></Campo>
            <Campo label="Ubigeo" hint="Busca el distrito del domicilio fiscal (código INEI/SUNAT)"><UbigeoSelect value={f.ubigeo} onChange={(v) => set("ubigeo", v)} placeholder="Distrito del emisor…" /></Campo>
            <Campo label="Código de anexo" hint="Local anexo (0000 si es el principal)"><input className={inputCls} value={f.codAnexo} onChange={(e) => set("codAnexo", e.target.value)} placeholder="0000" /></Campo>
            <Campo label="Registro MTC" hint="N° de registro del transportista (para la GRE)"><input className={inputCls} value={f.registroMtc} onChange={(e) => set("registroMtc", e.target.value)} placeholder="15174917CNG" /></Campo>
            <div className="sm:col-span-2"><Campo label="Dirección fiscal"><input className={inputCls} value={f.direccionFiscal} onChange={(e) => set("direccionFiscal", e.target.value)} placeholder="Av. ... Lima" /></Campo></div>
          </div>
        </Card>

        {/* Series */}
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Series y punto de venta</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo label="Serie de factura" hint="Distinta a la del portal MiFact"><input className={inputCls} value={f.serieFactura} onChange={(e) => set("serieFactura", e.target.value)} placeholder="FN01" /></Campo>
            <Campo label="Serie de boleta"><input className={inputCls} value={f.serieBoleta} onChange={(e) => set("serieBoleta", e.target.value)} placeholder="BN01" /></Campo>
            <Campo label="Serie de nota de crédito"><input className={inputCls} value={f.serieNotaCredito} onChange={(e) => set("serieNotaCredito", e.target.value)} placeholder="FN01" /></Campo>
            <Campo label="Serie de nota de débito"><input className={inputCls} value={f.serieNotaDebito} onChange={(e) => set("serieNotaDebito", e.target.value)} placeholder="FD01" /></Campo>
            <Campo label="Serie de GRE (transportista)" hint="Guía de remisión electrónica"><input className={inputCls} value={f.serieGuiaTransportista} onChange={(e) => set("serieGuiaTransportista", e.target.value)} placeholder="V001" /></Campo>
            <Campo label="Punto de venta" hint="COD_PTO_VENTA"><input className={inputCls} value={f.puntoVenta} onChange={(e) => set("puntoVenta", e.target.value)} /></Campo>
            <Campo label="Formato de impresión (PDF)" hint="Código del formato en MiFact: 001 = básico. Pide a MiFact el código de tu formato personalizado."><input className={inputCls} value={f.formatoImpresion} onChange={(e) => set("formatoImpresion", e.target.value)} placeholder="001" /></Campo>
            <div className="sm:col-span-2"><Campo label="Correo de envío" hint="Copia opcional al emitir"><input className={inputCls} value={f.correoEnvio} onChange={(e) => set("correoEnvio", e.target.value)} placeholder="facturacion@empresa.com" /></Campo></div>
          </div>
        </Card>

        {/* Detracción */}
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Detracción (transporte de carga)</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Campo label="Cuenta de detracción" hint="N° de cuenta del Banco de la Nación"><input className={inputCls} value={f.ctaDetraccion} onChange={(e) => set("ctaDetraccion", e.target.value)} placeholder="00-000-000000" /></Campo></div>
            <Campo label="Código de detracción" hint="027 = transporte de carga"><input className={inputCls} value={f.codDetraccion} onChange={(e) => set("codDetraccion", e.target.value)} placeholder="027" /></Campo>
            <Campo label="Porcentaje (%)"><input type="number" step="any" min="0" className={inputCls} value={f.porcDetraccion} onChange={(e) => set("porcDetraccion", Number(e.target.value))} /></Campo>
            <Campo label="Umbral (S/)" hint="Detracción solo si el total supera este monto"><input type="number" step="any" min="0" className={inputCls} value={f.umbralDetraccion} onChange={(e) => set("umbralDetraccion", Number(e.target.value))} /></Campo>
          </div>
        </Card>

        {/* Estado */}
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Emisión electrónica</h3>
          <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-500" checked={f.activo} onChange={(e) => set("activo", e.target.checked)} />
            <span className="text-sm">
              <span className="font-semibold text-slate-700">Habilitar emisión electrónica para esta sede</span>
              <span className="mt-0.5 block text-xs text-slate-500">Con esto activado y la integración configurada, la Facturación podrá emitir comprobantes a SUNAT (en el ambiente actual).</span>
            </span>
          </label>
          <p className="mt-3 text-xs text-slate-400">El <b>ambiente</b> (demo/prod) lo define el servidor. La <b>URL</b> y el <b>token</b> de esta empresa se cargan en &quot;Conexión con MiFact&quot;.</p>
        </Card>
      </div>

      {token ? <div className="mt-5"><TokenMifact info={token} servicio={servicio} ruc={f.ruc} esProd={!!esProd} onCambio={(r) => {
        // Solo el estado de la URL y el token: no pisa cambios sin guardar del formulario.
        setTokenInfo(r.token ?? null);
        setServicio(r.servicio ?? { url: "", origen: "" });
        setMeta({ ambiente: r.ambiente, esProd: r.esProd, integracionConfigurada: r.integracionConfigurada });
      }} /></div> : null}

      {correlativos.length ? <div className="mt-5"><Numeracion items={correlativos} onFijar={fijar} /></div> : null}

      <div className="mt-5 flex items-center gap-3">
        <button disabled={busy || cargando} onClick={guardar}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
          <Save size={16} /> {busy ? "Guardando…" : "Guardar datos del emisor"}
        </button>
        {ok ? <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600"><CheckCircle2 size={16} /> Guardado</span> : null}
      </div>
    </div>
  );
}

// Conexión de PRODUCCIÓN con MiFact de esta empresa: 1) la URL del servicio (MiFact asigna una por
// RUC; vacía = la del servidor) y 2) el token. El token se verifica con MiFact al guardarlo y nunca
// se vuelve a mostrar (solo sus últimos 4 caracteres). También permite averiguar a qué empresa
// pertenece un token (lo prueba contra el RUC de cada una, en su URL, sin emitir nada).
function TokenMifact({ info, servicio, ruc, esProd, onCambio }: { info: EmisorRespuesta["token"]; servicio: NonNullable<EmisorRespuesta["servicio"]>; ruc: string; esProd: boolean; onCambio: (r: EmisorRespuesta) => void }) {
  const [nuevo, setNuevo] = useState("");
  const [url, setUrl] = useState("");
  const urlLimpia = url.trim();
  const [busy, setBusy] = useState("");
  const [aviso, setAviso] = useState<{ tono: "ok" | "error" | "info"; texto: string } | null>(null);
  const [resultados, setResultados] = useState<PruebaToken[] | null>(null);
  const limpio = nuevo.trim();

  async function correr(accion: string, fn: () => Promise<void>) {
    setBusy(accion); setAviso(null);
    try { await fn(); }
    catch (e) { setAviso({ tono: "error", texto: (e as Error).message || "No se pudo completar." }); }
    finally { setBusy(""); }
  }
  const guardar = () => correr("guardar", async () => {
    const r = await apiEmisor.setToken(limpio);
    onCambio(r); setNuevo(""); setResultados(null);
    setAviso(r.verificacion.ok
      ? { tono: "ok", texto: "Token guardado y verificado con MiFact para este RUC." }
      : { tono: "info", texto: `Token guardado, pero no se pudo verificar: ${r.verificacion.mensaje}` });
  });
  const quitar = () => {
    if (!confirm("¿Quitar el token de MiFact de esta empresa? No podrá emitir en producción hasta cargar otro.")) return;
    void correr("quitar", async () => { onCambio(await apiEmisor.quitarToken()); setResultados(null); setAviso({ tono: "info", texto: "Token quitado." }); });
  };
  const guardarUrl = () => correr("url", async () => {
    const r = await apiEmisor.setUrl(urlLimpia);
    onCambio(r); setUrl(""); setResultados(null);
    setAviso(r.verificacion.ok
      ? { tono: "ok", texto: "URL guardada: el token actual de esta empresa funciona en ella." }
      : { tono: r.verificacion.ok === false ? "error" : "info", texto: r.verificacion.mensaje });
  });
  const quitarUrl = () => {
    if (!confirm("¿Volver a la URL por defecto del servidor para esta empresa?")) return;
    void correr("quitarUrl", async () => { onCambio(await apiEmisor.quitarUrl()); setResultados(null); setAviso({ tono: "info", texto: "Se usará la URL por defecto del servidor." }); });
  };
  const probarActual = () => correr("probar", async () => setResultados((await apiEmisor.probarToken()).resultados));
  const identificar = () => correr("identificar", async () => setResultados((await apiEmisor.probarToken(limpio)).resultados));

  const estado = !info.cargado
    ? <Badge tone="red">Sin token de producción</Badge>
    : <Badge tone="green">Token cargado ••••{info.final}{info.origen === "servidor" ? " (desde el servidor)" : ""}</Badge>;
  const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50";

  return (
    <Card className="p-5">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500"><KeyRound size={16} /> Conexión con MiFact (URL y token de esta empresa)</h3>
      <p className="mb-4 text-xs text-slate-400">
        Cada RUC tiene su propia URL del servicio y su propio token de producción, que entrega MiFact. Primero guarda la URL y después el token: al guardarlo se verifica que corresponda al RUC {ruc || "de esta empresa"}; después no se vuelve a mostrar.
        {esProd ? "" : " En DEMO se emite con la URL y el token demo; estos se usan cuando el servidor pase a producción."} Las pruebas solo consultan MiFact, no emiten nada.
      </p>

      {/* 1. URL del servicio */}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-600">1. URL del servicio:</span>
        {servicio.url ? <code className="break-all rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{servicio.url}</code> : null}
        {servicio.origen === "emisor" ? <Badge tone="green">Propia de esta empresa</Badge>
          : servicio.origen === "servidor" ? <Badge tone="gray">Por defecto del servidor</Badge>
          : <Badge tone="red">Sin URL de producción</Badge>}
        {servicio.origen === "emisor" ? (
          <button className={`${btn} hover:text-rose-600`} disabled={!!busy} onClick={quitarUrl}><Trash2 size={15} /> {busy === "quitarUrl" ? "…" : "Usar la del servidor"}</button>
        ) : null}
      </div>
      <div className="mb-5 flex flex-wrap items-end gap-2">
        <div className="min-w-[260px] flex-1">
          <Campo label={servicio.origen === "emisor" ? "Cambiar URL" : "URL que MiFact dio para este RUC"} hint="Solo si MiFact te dio una distinta, p. ej. https://mifact.net.pe/mifactapi48/invoiceService.svc/ (se comprueba antes de guardar).">
            <input type="url" autoComplete="off" spellCheck={false} className={inputCls} value={url} onChange={(e) => { setUrl(e.target.value); setAviso(null); }} placeholder="https://mifact.net.pe/…/invoiceService.svc/" />
          </Campo>
        </div>
        <button disabled={!urlLimpia || !!busy} onClick={guardarUrl}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
          <Link2 size={15} /> {busy === "url" ? "Comprobando…" : "Guardar URL"}
        </button>
      </div>

      {/* 2. Token */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-600">2. Token:</span>
        {estado}
        {info.cargado ? (
          <button className={btn} disabled={!!busy} onClick={probarActual}><SearchCheck size={15} /> {busy === "probar" ? "Probando…" : "Probar token actual"}</button>
        ) : null}
        {info.origen === "emisor" ? (
          <button className={`${btn} hover:text-rose-600`} disabled={!!busy} onClick={quitar}><Trash2 size={15} /> {busy === "quitar" ? "…" : "Quitar"}</button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[260px] flex-1">
          <Campo label={info.cargado ? "Reemplazar token" : "Token de MiFact"} hint="Pégalo tal como lo envió MiFact (p. ej. termina en ==).">
            <input type="password" autoComplete="off" spellCheck={false} className={inputCls} value={nuevo} onChange={(e) => { setNuevo(e.target.value); setAviso(null); }} placeholder="••••••••••••••••" />
          </Campo>
        </div>
        <button disabled={!limpio || !!busy} onClick={guardar}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
          <Save size={15} /> {busy === "guardar" ? "Verificando…" : "Guardar token"}
        </button>
        <button className={btn} disabled={!limpio || !!busy} onClick={identificar}><SearchCheck size={15} /> {busy === "identificar" ? "Buscando…" : "¿De qué empresa es?"}</button>
      </div>
      {aviso ? (
        <p className={`mt-3 text-sm ${aviso.tono === "ok" ? "text-emerald-600" : aviso.tono === "error" ? "text-rose-600" : "text-amber-600"}`}>{aviso.texto}</p>
      ) : null}
      {resultados ? (
        <div className="mt-4 space-y-2">
          {resultados.map((r) => (
            <div key={r.ruc} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm">
              <div className="min-w-[200px]"><div className="font-semibold text-slate-700">{r.nombre}</div><div className="text-xs text-slate-400">RUC {r.ruc}</div></div>
              <Badge tone={r.ok ? "green" : r.ok === false ? "gray" : "amber"}>{r.ok ? "Le pertenece" : r.ok === false ? "No es de esta empresa" : "Sin confirmar"}</Badge>
              {r.ok === null ? <span className="text-xs text-slate-500">{r.mensaje}</span> : null}
            </div>
          ))}
          {resultados.length > 1 && !resultados.some((r) => r.ok) ? <p className="text-xs text-rose-600">El token no corresponde a ninguna empresa registrada. Revísalo con MiFact.</p> : null}
        </div>
      ) : null}
    </Card>
  );
}

function Numeracion({ items, onFijar }: { items: CorrelativoTipo[]; onFijar: (tipoDoc: string, desde: number) => Promise<void> }) {
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [busyTipo, setBusyTipo] = useState("");
  async function fijar(t: CorrelativoTipo) {
    const val = Number(edit[t.tipoDoc]);
    if (!val || val < 1) { alert("Ingresa un número válido (1 o mayor)."); return; }
    setBusyTipo(t.tipoDoc);
    try { await onFijar(t.tipoDoc, val); setEdit((e) => ({ ...e, [t.tipoDoc]: "" })); }
    finally { setBusyTipo(""); }
  }
  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-500">Numeración (correlativo por tipo)</h3>
      <p className="mb-4 text-xs text-slate-400">Cada tipo de comprobante lleva su propio contador por serie. El correlativo solo puede avanzar (no bajar), para no repetir números ya emitidos. Fija el número inicial antes de emitir en producción.</p>
      <div className="space-y-2">
        {items.map((t) => (
          <div key={t.tipoDoc} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3">
            <div className="min-w-[130px]">
              <div className="text-sm font-semibold text-slate-700">{t.etiqueta}</div>
              <div className="text-xs text-slate-400">Serie {t.serie}</div>
            </div>
            <div className="text-sm text-slate-500">Próximo: <span className="tabular font-bold text-slate-800">{t.serie}-{t.siguiente}</span></div>
            <div className="ml-auto flex items-center gap-2">
              <input type="number" min="1" placeholder="Fijar desde…" value={edit[t.tipoDoc] ?? ""} onChange={(e) => setEdit((s) => ({ ...s, [t.tipoDoc]: e.target.value }))}
                className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-right text-sm tabular outline-none focus:border-brand-500" />
              <button disabled={busyTipo === t.tipoDoc} onClick={() => fijar(t)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50">
                {busyTipo === t.tipoDoc ? "…" : "Fijar"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
