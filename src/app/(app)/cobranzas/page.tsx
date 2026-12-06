"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Wallet, AlertTriangle, Clock, CheckCircle2, X, Upload, FileDown, Trash2, Paperclip, FileText, Image as ImageIcon, Landmark, ArrowRight, FileMinus, Sparkles } from "lucide-react";
import { PageHeader, StatCard, Badge } from "@/components/ui";
import { DataTable, type Column, type Filter } from "@/components/DataTable";
import { LeerConIa, MarcaIa } from "@/components/LeerConIa";
import { useData } from "@/lib/store";
import { apiCobranzas, fileToBase64, downloadBase64, type CamposIa, type LecturaIa } from "@/lib/api";
import { mismoValor, registrarResultadoIa } from "@/lib/ia";
import { dinero, fecha, diasRestantes, hoyPeru, ordenComprobantes } from "@/lib/format";
import { r2, totalDe, detraccionDe, aDepositarSoles, responsableSegunCobro, responsableDe, etiquetaResponsable, detraccionDepositada, notasCreditoPorFactura, notasDe, creditoDe, anuladaPorNc, saldoDe, docDe, cobradoDe, pendienteDe, type Responsable, type NotasPorFactura } from "@/lib/detraccion";
import type { Factura } from "@/lib/types";

type EstadoCobro = "Pagada" | "Vencida" | "Por vencer" | "Vigente";
type Vista = "pendientes" | "pagadas" | "anuladas";
// Vence en la fecha de vencimiento (crédito) o, si es al contado, en la fecha de emisión.
const venceDe = (f: Factura) => String(f.fechaVencimiento || f.fecha).slice(0, 10);

function estadoCobro(f: Factura): EstadoCobro {
  if (f.pagada) return "Pagada";
  const d = diasRestantes(venceDe(f));
  if (d < 0) return "Vencida";
  if (d <= 7) return "Por vencer";
  return "Vigente";
}

function BadgeCobro({ f }: { f: Factura }) {
  const e = estadoCobro(f);
  const d = diasRestantes(venceDe(f));
  if (e === "Pagada") return <Badge tone="green">Pagada</Badge>;
  if (e === "Vencida") return <Badge tone="red">Vencida hace {Math.abs(d)} d</Badge>;
  if (e === "Por vencer") return <Badge tone="amber">{d === 0 ? "Vence hoy" : `Vence en ${d} d`}</Badge>;
  return <Badge tone="blue">Vence en {d} d</Badge>;
}

export default function CobranzasPage() {
  const { facturas, reload } = useData();
  const [vista, setVista] = useState<Vista>("pendientes");
  const [selId, setSelId] = useState<string | null>(null);

  // Facturas y boletas aceptadas por SUNAT (las notas de crédito/débito y lo anulado no se cobran).
  const cobrables = useMemo(
    () => ordenComprobantes(facturas.filter((f) => f.tipo !== "N. Crédito" && f.tipo !== "N. Débito" && (f.estadoDocumento === "102" || f.estadoDocumento === "103"))),
    [facturas],
  );
  // Notas de crédito aceptadas, por factura: las que anulan la operación la sacan de la cobranza.
  const notas = useMemo(() => notasCreditoPorFactura(facturas), [facturas]);
  const anuladas = cobrables.filter((f) => anuladaPorNc(f, notas));
  const vigentes = cobrables.filter((f) => !anuladaPorNc(f, notas));
  const pendientes = vigentes.filter((f) => !f.pagada);
  const pagadas = vigentes.filter((f) => f.pagada);
  const vencidas = pendientes.filter((f) => estadoCobro(f) === "Vencida");
  const porVencer = pendientes.filter((f) => estadoCobro(f) === "Por vencer");
  // Por cobrar: lo que falta de cada factura (descontando pagos a cuenta); en Pagadas, lo cobrado.
  const suma = (xs: Factura[], mon: "PEN" | "USD") => r2(xs.filter((f) => (f.moneda === "USD" ? "USD" : "PEN") === mon).reduce((s, f) => s + (f.pagada ? cobradoDe(f) : pendienteDe(f, notas)), 0));
  const aCuenta = pendientes.filter((f) => cobradoDe(f) > 0);
  const montoHint = (xs: Factura[]) => { const usd = suma(xs, "USD"); return usd > 0 ? `+ ${dinero(usd, "USD")}` : undefined; };

  const sel = facturas.find((f) => f.id === selId) || null;
  const filas = vista === "pendientes" ? pendientes : vista === "pagadas" ? pagadas : anuladas;
  const ncTexto = (f: Factura) => notasDe(f, notas).map(docDe).join(", ");

  const columns: Column<Factura>[] = [
    { key: "doc", header: "Comprobante", sortable: true, value: (f) => `${f.serie}-${f.correlativo}`, render: (f) => <span className="font-semibold text-slate-900">{f.serie}-{f.correlativo}</span> },
    { key: "cliente", header: "Cliente", sortable: true, render: (f) => <span className="block max-w-[240px] truncate" title={f.cliente}>{f.cliente}</span> },
    { key: "fecha", header: "Emisión", sortable: true, value: (f) => String(f.fecha), render: (f) => <span className="tabular whitespace-nowrap">{fecha(f.fecha)}</span> },
    // En "Pagadas" el estado siempre es Pagada y el vencimiento ya no importa: su lugar lo
    // ocupan la fecha de pago y lo cobrado (así la tabla no se desborda).
    ...(vista === "pendientes"
      ? [
          { key: "vence", header: "Vence", sortable: true, value: (f: Factura) => venceDe(f), render: (f: Factura) => <span className="tabular whitespace-nowrap">{fecha(venceDe(f))}</span> } as Column<Factura>,
          { key: "estado", header: "Estado", sortable: true, value: (f: Factura) => estadoCobro(f), render: (f: Factura) => <BadgeCobro f={f} /> } as Column<Factura>,
        ]
      : []),
    { key: "total", header: "Total", align: "right", sortable: true, value: (f) => totalDe(f), render: (f) => <span className="tabular">{dinero(totalDe(f), f.moneda)}</span> },
    ...(vista === "anuladas"
      ? [
          {
            key: "nc", header: "Nota de crédito", sortable: true, value: (f: Factura) => ncTexto(f),
            render: (f: Factura) => (
              <span className="block whitespace-nowrap">
                <span className="tabular font-semibold text-rose-600">{ncTexto(f)}</span>
                <span className="block text-[11px] text-slate-400">{notasDe(f, notas).map((n) => fecha(n.fecha)).join(", ")}</span>
              </span>
            ),
          } as Column<Factura>,
        ]
      : [
          {
            key: "neto", header: vista === "pendientes" ? "Por cobrar" : "Neto a cobrar", align: "right", sortable: true,
            value: (f: Factura) => (vista === "pendientes" ? pendienteDe(f, notas) : saldoDe(f, notas)),
            render: (f: Factura) => (
              <span className="block whitespace-nowrap">
                <span className="tabular font-semibold">{dinero(vista === "pendientes" ? pendienteDe(f, notas) : saldoDe(f, notas), f.moneda)}</span>
                {creditoDe(f, notas) ? <span className="tabular block text-[11px] text-rose-500">NC {ncTexto(f)} −{dinero(creditoDe(f, notas), f.moneda)}</span> : null}
                {vista === "pendientes" && cobradoDe(f) > 0 ? <span className="tabular block text-[11px] text-emerald-700">a cuenta {dinero(cobradoDe(f), f.moneda)} de {dinero(saldoDe(f, notas), f.moneda)}</span> : null}
              </span>
            ),
          } as Column<Factura>,
        ]),
    ...(vista === "pagadas"
      ? [
          // Lo cobrado y, debajo, cuándo se pagó (una sola columna para que la tabla no se desborde).
          {
            key: "pago", header: "Cobro", align: "right", sortable: true, value: (f: Factura) => String(f.fechaPago || ""),
            render: (f: Factura) => (
              <span className="block whitespace-nowrap">
                {cobradoDe(f) ? <span className="tabular font-semibold text-emerald-700">{dinero(cobradoDe(f), f.moneda)}</span> : <span className="text-slate-300">—</span>}
                <span className="tabular block text-[11px] text-slate-400">{f.fechaPago ? fecha(f.fechaPago) : "sin fecha"}{(f.abonos?.length || 0) > 1 ? ` · ${f.abonos!.length} pagos` : ""}</span>
              </span>
            ),
          } as Column<Factura>,
        ]
      : []),
    { key: "docs", header: "Docs.", align: "center", value: (f) => adjuntosDe(f, "documento").length, render: (f) => (adjuntosDe(f, "documento").length ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-steel-700" title="Documentos para el cobro"><FileText size={13} /> {adjuntosDe(f, "documento").length}</span> : <span className="text-slate-300">—</span>) },
    { key: "comp", header: "Comprob.", align: "center", render: (f) => (adjuntosDe(f, "pago").length ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600" title="Comprobantes de pago"><Paperclip size={13} /> {adjuntosDe(f, "pago").length}</span> : <span className="text-slate-300">—</span>) },
  ];
  const filters: Filter<Factura>[] = [
    { key: "cliente", label: "Cliente", value: (f) => f.cliente },
    ...(vista === "pendientes" ? [{ key: "estado", label: "Estado", value: (f: Factura) => estadoCobro(f) }] : []),
  ];

  const tab = (v: Vista, txt: string, n: number) => (
    <button onClick={() => setVista(v)} className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${vista === v ? "bg-brand-500 text-white" : "border border-slate-300 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-600"}`}>
      {txt} <span className={`ml-1 rounded-full px-1.5 text-xs ${vista === v ? "bg-white/25" : "bg-slate-100"}`}>{n}</span>
    </button>
  );

  return (
    <div>
      <PageHeader modulo="09" title="Cobranzas" subtitle="Control de las facturas emitidas: qué falta cobrar, qué está vencido, los documentos que pide el cliente y los comprobantes de pago recibidos." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Por cobrar (neto)" value={dinero(suma(pendientes, "PEN"), "PEN")} icon={Wallet} tone="blue" hint={montoHint(pendientes) || `${pendientes.length} factura(s)${aCuenta.length ? ` · ${aCuenta.length} con pagos a cuenta` : ""}`} />
        <StatCard label="Vencidas" value={vencidas.length} icon={AlertTriangle} tone="red" hint={vencidas.length ? `${dinero(suma(vencidas, "PEN"), "PEN")}${montoHint(vencidas) ? " " + montoHint(vencidas) : ""}` : "al día"} />
        <StatCard label="Vencen en 7 días" value={porVencer.length} icon={Clock} tone="amber" hint={porVencer.length ? dinero(suma(porVencer, "PEN"), "PEN") : undefined} />
        <StatCard label="Pagadas" value={pagadas.length} icon={CheckCircle2} tone="green" hint={pagadas.length ? dinero(suma(pagadas, "PEN"), "PEN") : undefined} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tab("pendientes", "Por cobrar", pendientes.length)}
        {tab("pagadas", "Pagadas", pagadas.length)}
        {anuladas.length ? tab("anuladas", "Anuladas por NC", anuladas.length) : null}
        <span className="ml-auto text-xs text-slate-400">
          Neto a cobrar = total − detracción (la detracción se deposita en el Banco de la Nación).{" "}
          <Link href="/detracciones" className="font-semibold text-brand-600 hover:text-brand-700">Control de detracciones</Link>
        </span>
      </div>

      <DataTable
        title={vista === "pendientes" ? "Facturas por cobrar" : vista === "pagadas" ? "Facturas pagadas" : "Facturas anuladas con nota de crédito"}
        exportName={vista === "pendientes" ? "facturas-por-cobrar" : vista === "pagadas" ? "facturas-pagadas" : "facturas-anuladas-nc"}
        columns={columns}
        rows={filas}
        filters={filters}
        dateField={(f) => String(f.fecha)}
        dateLabel="Emisión"
        minWidth="min-w-[1000px]"
        searchPlaceholder="Buscar por comprobante o cliente…"
        onRowClick={(f) => setSelId(f.id)}
        rowActions={(f) => <button onClick={() => setSelId(f.id)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-600">Gestionar</button>}
      />

      {sel ? <CobroModal f={sel} notas={notas} porCobrar={pendientes} onElegir={setSelId} onClose={() => setSelId(null)} onChanged={() => reload("facturas")} /> : null}
    </div>
  );
}

function Dato({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm"><span className="text-slate-500">{k}</span><span className="text-right font-medium text-slate-800">{v}</span></div>;
}

const ACEPTA = "image/jpeg,image/png,image/webp,application/pdf";
// Documentos que pide el cliente para pagar (guías firmadas, conformidad…): también Word y Excel.
const ACEPTA_DOC = ACEPTA + ",application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const adjuntosDe = (f: Factura, tipo: "pago" | "documento") => (f.comprobantesPago || []).filter((c) => (c.tipo || "pago") === tipo);

// Constancia leída con IA: lo que llenó en el formulario (para medir correcciones), los valores que
// había antes (para descartar) y el archivo, que se adjunta a la factura al registrar el pago.
interface LecturaPago { id: string; leido: CamposIa; aplicados: CamposIa; antes: { fechaPago: string; monto: string; nota: string }; archivo: File }

function CobroModal({ f, notas, porCobrar, onElegir, onClose, onChanged }: {
  f: Factura; notas: NotasPorFactura; porCobrar: Factura[]; onElegir: (id: string) => void; onClose: () => void; onChanged: () => Promise<void> | void;
}) {
  const [fechaPago, setFechaPago] = useState(hoyPeru());
  const [nota, setNota] = useState("");
  const [monto, setMonto] = useState(String(pendienteDe(f, notas)));
  const [ia, setIa] = useState<LecturaPago | null>(null);
  // "" = automático: sigue al monto cobrado hasta que el usuario elija a mano.
  const [respManual, setRespManual] = useState<Responsable | "">("");
  // null = automático: el pago cierra la factura si cubre lo que falta; se puede forzar a mano.
  const [cerrarManual, setCerrarManual] = useState<boolean | null>(null);
  const [busy, setBusy] = useState("");

  // Neto ya rebajado por las notas de crédito parciales (si las hay).
  const neto = saldoDe(f, notas);
  const total = totalDe(f);
  const ncs = notasDe(f, notas);
  const anulada = anuladaPorNc(f, notas);
  const detraccion = detraccionDe(f);
  const abonos = f.abonos || [];
  const previo = cobradoDe(f); // pagos a cuenta ya registrados
  const restante = pendienteDe(f, notas);
  const cobrado = r2(Number(String(monto).replace(",", ".")) || 0); // este pago
  const totalCobrado = r2(previo + cobrado);
  const cerrar = cerrarManual ?? cobrado >= restante - 0.01;
  const responsable = respManual || responsableSegunCobro(totalCobrado, neto, detraccion);
  // Al cerrar, lo cobrado no es ni el neto ni el total: comisión bancaria o un error de tipeo.
  const montoRaro = cerrar && cobrado > 0 && Math.abs(totalCobrado - neto) > 1 && Math.abs(totalCobrado - total) > 1;
  const aDepositar = aDepositarSoles(f);

  // ── Constancia leída con IA ──
  const monedaFactura = f.moneda === "USD" ? "USD" : "PEN";
  const montoLeido = typeof ia?.leido.monto === "number" ? ia.leido.monto : 0;
  const monedaLeida = typeof ia?.leido.moneda === "string" ? ia.leido.moneda : "";
  // Si lo pagado no cuadra con esta factura, se sugieren las pendientes cuyo saldo es exactamente ese monto.
  const cuadra = !montoLeido || Math.abs(montoLeido - restante) <= 0.01 || Math.abs(montoLeido - r2(total - previo)) <= 0.01;
  const coincidencias = cuadra ? [] : porCobrar.filter((o) =>
    o.id !== f.id && (o.moneda === "USD" ? "USD" : "PEN") === (monedaLeida || monedaFactura) && Math.abs(pendienteDe(o, notas) - montoLeido) <= 0.01,
  ).slice(0, 3);
  const enIa = (campo: string, valor: unknown) => !!ia && campo in ia.aplicados && mismoValor(ia.aplicados[campo], valor);

  function aplicarLectura(lectura: LecturaIa, archivo: File) {
    const c = lectura.campos;
    if (!lectura.id || !Object.keys(c).length) return; // nada que aplicar: el aviso dice que se complete a mano
    const aplicados: CamposIa = {};
    const antes = { fechaPago, monto, nota };
    if (typeof c.fecha === "string") { setFechaPago(c.fecha); aplicados.fecha = c.fecha; }
    if (typeof c.monto === "number") { setMonto(String(c.monto)); aplicados.monto = c.monto; }
    const textoNota = [c.banco, c.numeroOperacion ? `op. ${c.numeroOperacion}` : ""].filter(Boolean).join(" ");
    if (textoNota) { setNota(textoNota); aplicados.nota = textoNota; }
    setIa({ id: lectura.id, leido: c, aplicados, antes, archivo });
  }
  function descartarLectura() {
    if (!ia) return;
    setFechaPago(ia.antes.fechaPago); setMonto(ia.antes.monto); setNota(ia.antes.nota);
    registrarResultadoIa(ia.id, "descartada", ia.aplicados);
    setIa(null);
  }

  async function correr(nombre: string, fn: () => Promise<unknown>) {
    setBusy(nombre);
    try { await fn(); await onChanged(); }
    catch (e) { alert((e as Error).message || "No se pudo completar la operación."); }
    finally { setBusy(""); }
  }
  function registrarPago() {
    if (!(cobrado > 0)) { alert("Ingresa el monto cobrado (mayor a 0)."); return; }
    correr("pago", async () => {
      await apiCobranzas.abono(f.id, {
        fecha: fechaPago, monto: cobrado, nota: nota.trim(), cerrar,
        detraccionResponsable: cerrar && f.sujetoDetraccion ? responsable : undefined,
      });
      if (ia) {
        // La constancia leída queda adjunta a esta factura y se registra qué se corrigió de lo que llenó la IA.
        await apiCobranzas.subir(f.id, { base64: await fileToBase64(ia.archivo), nombre: ia.archivo.name, mime: ia.archivo.type, tipo: "pago" });
        registrarResultadoIa(ia.id, "aceptada", ia.aplicados, { fecha: fechaPago, monto: cobrado, nota: nota.trim() });
        setIa(null);
      }
      setNota(""); setCerrarManual(null); setMonto(String(Math.max(0, r2(restante - cobrado))));
    });
  }
  const quitarAbono = (aid: string) => { if (confirm("¿Quitar este pago? La factura vuelve a quedar por cobrar con el saldo que corresponda.")) correr("abono" + aid, () => apiCobranzas.quitarAbono(f.id, aid)); };
  const marcarPendiente = () => { if (confirm("¿Volver a marcar esta factura como pendiente de pago?")) correr("pago", () => apiCobranzas.pago(f.id, { pagada: false })); };

  async function subir(files: FileList | null, tipo: "pago" | "documento") {
    if (!files?.length) return;
    const acepta = (tipo === "documento" ? ACEPTA_DOC : ACEPTA).split(",");
    await correr("subir-" + tipo, async () => {
      for (const file of Array.from(files)) {
        if (!acepta.includes(file.type)) throw new Error(`"${file.name}" no es ${tipo === "documento" ? "JPG, PNG, PDF, Word o Excel" : "JPG, PNG o PDF"}.`);
        if (file.size > 10 * 1024 * 1024) throw new Error(`"${file.name}" supera 10 MB.`);
        await apiCobranzas.subir(f.id, { base64: await fileToBase64(file), nombre: file.name, mime: file.type, tipo });
      }
    });
  }
  const bajar = (cid: string) => correr("bajar" + cid, async () => { const r = await apiCobranzas.descargar(f.id, cid); downloadBase64(r.nombre, r.mime, r.base64); });
  const quitar = (cid: string, nombre: string) => { if (confirm(`¿Quitar el archivo "${nombre}"?`)) correr("quitar" + cid, () => apiCobranzas.quitar(f.id, cid)); };

  // Lista de adjuntos de un tipo, con su botón de subida.
  const seccionAdjuntos = (tipo: "pago" | "documento", titulo: string, boton: string, vacio: string) => {
    const lista = adjuntosDe(f, tipo);
    return (
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{titulo}</span>
          <label className={`${btn} cursor-pointer border border-slate-300 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-600 ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <Upload size={14} /> {busy === "subir-" + tipo ? "Subiendo…" : boton}
            <input type="file" accept={tipo === "documento" ? ACEPTA_DOC : ACEPTA} multiple className="hidden" onChange={(e) => { subir(e.target.files, tipo); e.target.value = ""; }} />
          </label>
        </div>
        {lista.length ? (
          <div className="space-y-1.5">
            {lista.map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                {c.mime.startsWith("image/") ? <ImageIcon size={15} className="shrink-0 text-steel-600" /> : <FileText size={15} className={`shrink-0 ${c.mime === "application/pdf" ? "text-rose-500" : "text-steel-600"}`} />}
                <span className="min-w-0 flex-1 truncate text-slate-700" title={c.nombre}>{c.nombre}</span>
                <span className="shrink-0 text-xs text-slate-400">{fecha(c.createdAt)}</span>
                <button disabled={!!busy} onClick={() => bajar(c.id)} title="Descargar" className="rounded p-1 text-slate-400 hover:text-brand-600"><FileDown size={15} /></button>
                <button disabled={!!busy} onClick={() => quitar(c.id, c.nombre)} title="Quitar" className="rounded p-1 text-slate-400 hover:text-rose-600"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 px-3 py-3 text-center text-xs text-slate-400">{vacio}</p>
        )}
      </div>
    );
  };

  const btn = "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50";
  const inp = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-6" onClick={onClose}>
      <div className="mt-8 w-full max-w-lg rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{f.serie}-{f.correlativo}</h2>
              {anulada ? <Badge tone="red">Anulada por NC</Badge> : <BadgeCobro f={f} />}
            </div>
            <p className="mt-0.5 text-sm text-slate-500">{f.cliente} · RUC {f.ruc}</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X size={20} /></button>
        </div>

        <div className="px-6 py-3">
          <Dato k="Emisión" v={fecha(f.fecha)} />
          <Dato k="Vence" v={fecha(venceDe(f))} />
          <Dato k="Total" v={dinero(totalDe(f), f.moneda)} />
          {f.sujetoDetraccion && !anulada ? <Dato k="Detracción (Banco de la Nación)" v={<span className="text-rose-500">− {dinero(f.montoDetraccion || 0, f.moneda)}</span>} /> : null}
          {ncs.map((n) => (
            <Dato key={n.id} k={`Nota de crédito ${docDe(n)}${n.motivo ? ` · ${n.motivo}` : ""}`} v={<span className="text-rose-500">− {dinero(totalDe(n), n.moneda)}</span>} />
          ))}
          <Dato k="Neto a cobrar" v={<b>{dinero(neto, f.moneda)}</b>} />
          {!f.pagada && previo > 0 ? (
            <>
              <Dato k="Pagado a cuenta" v={<span className="text-emerald-700">− {dinero(previo, f.moneda)}</span>} />
              <Dato k="Falta cobrar" v={<b>{dinero(restante, f.moneda)}</b>} />
            </>
          ) : null}

          {anulada ? (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <FileMinus size={16} className="mt-0.5 shrink-0" />
              <span>
                Factura anulada con la nota de crédito <b>{ncs.map(docDe).join(", ")}</b>: no se cobra{f.sujetoDetraccion ? " ni se deposita su detracción" : ""}.
                {f.pagada ? " Estaba marcada como pagada: si el cliente ya pagó, corresponde devolverle el importe." : ""}
              </span>
            </div>
          ) : null}

          {/* Pago */}
          <div className={`mt-4 rounded-xl border border-slate-200 p-4 ${anulada && !f.pagada ? "hidden" : ""}`}>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Pagos</div>
            {abonos.length ? (
              <div className="mb-3 space-y-1">
                {abonos.map((a) => (
                  <div key={a.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
                    <span className="tabular text-slate-500">{fecha(a.fecha)}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-slate-400" title={a.nota}>{a.nota}</span>
                    <span className="tabular font-semibold text-emerald-700">{dinero(a.monto, f.moneda)}</span>
                    <button disabled={!!busy} onClick={() => quitarAbono(a.id)} title="Quitar este pago" className="rounded p-1 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            ) : null}
            {f.pagada ? (
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={16} /> Pagada el <b>{f.fechaPago ? fecha(f.fechaPago) : "—"}</b></div>
                {previo ? <div className="text-slate-600">Cobrado: <b className="tabular">{dinero(previo, f.moneda)}</b>{abonos.length > 1 ? ` en ${abonos.length} pagos` : ""}</div> : null}
                <button disabled={!!busy} onClick={marcarPendiente} className={`${btn} border border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-600`}>Marcar como pendiente</button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!ia ? <LeerConIa tipo="comprobante_pago" entidadId={f.id} etiqueta="Leer constancia con IA" onLeido={aplicarLectura} className="sm:col-span-2" /> : null}
                {ia ? (
                  <div className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800 ring-1 ring-inset ring-violet-200 sm:col-span-2">
                    <Sparkles size={14} className="mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <b>Leído por la IA:</b> revisa los campos marcados antes de registrar.
                      <span className="block text-violet-700">
                        {[montoLeido ? dinero(montoLeido, monedaLeida || monedaFactura) : "", typeof ia.leido.fecha === "string" ? fecha(ia.leido.fecha) : "", ia.aplicados.nota, ia.leido.ordenante ? `pagó ${ia.leido.ordenante}` : ""].filter(Boolean).join(" · ")}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-violet-600"><Paperclip size={11} /> {ia.archivo.name} se adjuntará a Comprobantes de pago al registrar el pago.</span>
                    </div>
                    <button type="button" onClick={descartarLectura} className="shrink-0 font-semibold text-violet-700 hover:underline">Descartar</button>
                  </div>
                ) : null}
                {ia && monedaLeida && monedaLeida !== monedaFactura ? (
                  <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700 ring-1 ring-inset ring-amber-200 sm:col-span-2">
                    La constancia está en {monedaLeida === "USD" ? "dólares" : "soles"} y la factura en {monedaFactura === "USD" ? "dólares" : "soles"}: revisa el monto.
                  </p>
                ) : null}
                {coincidencias.length ? (
                  <div className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700 ring-1 ring-inset ring-amber-200 sm:col-span-2">
                    El monto leído no cuadra con esta factura, pero sí con lo pendiente de:
                    {coincidencias.map((o) => (
                      <button key={o.id} type="button" onClick={() => onElegir(o.id)} className="ml-1.5 font-semibold underline hover:text-amber-900">
                        {docDe(o)} · {o.cliente}
                      </button>
                    ))}
                  </div>
                ) : null}
                <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Fecha de pago<MarcaIa visible={enIa("fecha", fechaPago)} /></span><input type="date" className={inp} value={fechaPago} onChange={(e) => setFechaPago(e.target.value)} /></label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Monto de este pago ({f.moneda === "USD" ? "US$" : "S/"})<MarcaIa visible={enIa("monto", monto)} /></span>
                  <input type="number" step="0.01" min="0" className={`${inp} tabular`} value={monto} onChange={(e) => setMonto(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-1.5 sm:col-span-2 -mt-1">
                  <button type="button" onClick={() => setMonto(String(restante))} className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-brand-300 hover:text-brand-600">{previo > 0 ? "Lo que falta" : "Neto"} {dinero(restante, f.moneda)}</button>
                  {f.sujetoDetraccion ? <button type="button" onClick={() => setMonto(String(r2(total - previo)))} className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-brand-300 hover:text-brand-600">Total {dinero(r2(total - previo), f.moneda)}</button> : null}
                </div>
                <label className="flex items-start gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" className="mt-0.5" checked={cerrar} onChange={(e) => setCerrarManual(e.target.checked)} />
                  <span>
                    <span className="font-medium text-slate-700">Con este pago la factura queda cancelada</span>
                    <span className="block text-xs text-slate-400">
                      {cerrar
                        ? cobrado < restante - 0.01 ? `Se cierra aunque falten ${dinero(r2(restante - cobrado), f.moneda)} (p. ej. comisión del banco).` : "Pasa a Pagadas."
                        : `Pago a cuenta: quedará por cobrar ${dinero(Math.max(0, r2(restante - cobrado)), f.moneda)}.`}
                    </span>
                  </span>
                </label>
                {montoRaro ? (
                  <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700 ring-1 ring-inset ring-amber-200 sm:col-span-2">
                    El monto no coincide con el neto ({dinero(neto, f.moneda)}) ni con el total ({dinero(total, f.moneda)}). Revisa si es un pago parcial o si hubo comisión bancaria.
                  </p>
                ) : null}

                {/* Quién deposita la detracción: se deduce de lo cobrado al cerrar y se puede corregir. */}
                {f.sujetoDetraccion && cerrar ? (
                  <label className="text-sm sm:col-span-2">
                    <span className="mb-1 block font-medium text-slate-700">
                      ¿Quién deposita la detracción{aDepositar ? ` (S/ ${aDepositar.toLocaleString("es-PE")})` : ""}?
                      {!respManual ? <span className="ml-1 font-normal text-slate-400">— sugerido según el monto</span> : null}
                    </span>
                    <select className={inp} value={responsable} onChange={(e) => setRespManual(e.target.value as Responsable)}>
                      <option value="Cliente">El cliente (pagó el neto: descontó la detracción)</option>
                      <option value="Empresa">Nosotros (el cliente pagó el total)</option>
                    </select>
                    {responsable === "Empresa" ? (
                      <span className="mt-1 block text-xs text-rose-600">La empresa recibió el dinero de la detracción: hay que depositarla en el Banco de la Nación.</span>
                    ) : null}
                  </label>
                ) : null}

                <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium text-slate-700">Nota (banco / N° operación)<MarcaIa visible={enIa("nota", nota)} /></span><input className={inp} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="BCP op. 123456" /></label>
                <button disabled={!!busy} onClick={registrarPago} className={`${btn} justify-center bg-emerald-600 text-white hover:bg-emerald-700 sm:col-span-2`}><CheckCircle2 size={15} /> {busy === "pago" ? "Guardando…" : cerrar ? "Registrar pago y cerrar la factura" : "Registrar pago a cuenta"}</button>
              </div>
            )}
          </div>

          {/* Detracción: estado del depósito (se registra en Detracciones) */}
          {f.sujetoDetraccion && f.pagada ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm">
              <Landmark size={15} className="shrink-0 text-slate-400" />
              <span className="text-slate-600">Detracción: la deposita <b>{etiquetaResponsable(responsableDe(f)).toLowerCase()}</b></span>
              {detraccionDepositada(f)
                ? <Badge tone="green">Depositada · N° {f.detraccionNumero}</Badge>
                : <Badge tone={responsableDe(f) === "Empresa" ? "red" : "amber"}>Sin depositar</Badge>}
              <Link href="/detracciones" className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">Ir a detracciones <ArrowRight size={13} /></Link>
            </div>
          ) : null}

          {/* Documentos que pide el cliente para pagar y constancias de pago */}
          {seccionAdjuntos("documento", "Documentos para el cobro", "Subir documento", "Guías de remisión firmadas, conformidad del servicio u otros documentos que pide el cliente para pagar (PDF, JPG, Word o Excel).")}
          <div className="mb-2">
            {seccionAdjuntos("pago", "Comprobantes de pago", "Subir JPG / PDF", "Aún no hay comprobantes. Sube la captura del depósito/transferencia (JPG, PNG) o el PDF.")}
          </div>
        </div>
      </div>
    </div>
  );
}
