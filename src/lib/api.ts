// Cliente HTTP hacia el backend NestJS.
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:3001/api";

const TOKEN_KEY = "ft_token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(t: string) {
  try {
    localStorage.setItem(TOKEN_KEY, t);
  } catch {
    /* ignore */
  }
}
export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

const USER_KEY = "ft_user";

// Sesión inválida o expirada (401): limpia la sesión y manda al login,
// en vez de dejar al usuario en una pantalla vacía con un error suelto.
function handleUnauthorized() {
  clearToken();
  try { localStorage.removeItem(USER_KEY); } catch { /* ignore */ }
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    window.location.replace("/login?expirado=1");
  }
}

export class ApiError extends Error {
  status: number;
  network: boolean;
  constructor(message: string, status = 0, network = false) {
    super(message);
    this.status = status;
    this.network = network;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor.", 0, true);
  }

  if (!res.ok) {
    // Token vencido/ inválido en cualquier llamada (menos el propio login): cerrar sesión.
    if (res.status === 401 && path !== "/auth/login") handleUnauthorized();
    let msg = `Error ${res.status}`;
    try {
      const data = await res.json();
      msg = Array.isArray(data.message) ? data.message.join(", ") : data.message || msg;
    } catch {
      /* ignore */
    }
    throw new ApiError(msg, res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

export interface Sede {
  id: string;
  codigo: string;
  nombre: string;
  ruc: string;
}

export async function apiGetSedes() {
  return request<Sede[]>("GET", "/sedes");
}

export async function apiLogin(email: string, password: string, sedeId: string) {
  return request<{ access_token: string; user: any }>("POST", "/auth/login", { email, password, sedeId });
}

export async function apiCambiarSede(sedeId: string) {
  return request<{ access_token: string; user: any }>("POST", "/auth/cambiar-sede", { sedeId });
}

// --- Catálogos (menú Archivo) ---
export interface TipoOperacion { id: string; nombre: string; activo: boolean; }
export const apiTipos = {
  list: () => api.get<TipoOperacion[]>("/tipos-operacion"),
  create: (nombre: string) => api.post<TipoOperacion>("/tipos-operacion", { nombre }),
  update: (id: string, nombre: string) => api.patch<TipoOperacion>(`/tipos-operacion/${id}`, { nombre }),
  remove: (id: string) => api.del<void>(`/tipos-operacion/${id}`),
};

export interface Cliente { id: string; nombre: string; ruc: string; email?: string; telefono?: string; contacto?: string; direccion?: string; }
export const apiClientes = {
  list: () => api.get<Cliente[]>("/clientes"),
  create: (b: { nombre: string; ruc?: string; email?: string; telefono?: string; contacto?: string; direccion?: string }) => api.post<Cliente>("/clientes", b),
  update: (id: string, b: Partial<{ nombre: string; ruc: string; email: string; telefono: string; contacto: string; direccion: string }>) => api.patch<Cliente>(`/clientes/${id}`, b),
  remove: (id: string) => api.del<void>(`/clientes/${id}`),
};

export interface Agenda { id: string; fecha: string; cliente: string; empresa?: string; origen: string; destino: string; devolucion: string; tipoCarga: string; tipoCarreta: string; unidades: number; observacion: string; estado: string; }
export const apiAgenda = {
  list: () => api.get<Agenda[]>("/agenda"),
  create: (b: Partial<Omit<Agenda, "id">>) => api.post<Agenda>("/agenda", b),
  update: (id: string, b: Partial<Omit<Agenda, "id">>) => api.patch<Agenda>(`/agenda/${id}`, b),
  remove: (id: string) => api.del<void>(`/agenda/${id}`),
};

export interface Peaje { id: string; destino: string; ejes: number; monto: number; }
export const apiPeajes = {
  list: () => api.get<Peaje[]>("/peajes"),
  create: (b: { destino: string; ejes?: number; monto?: number }) => api.post<Peaje>("/peajes", b),
  update: (id: string, b: Partial<{ destino: string; ejes: number; monto: number }>) => api.patch<Peaje>(`/peajes/${id}`, b),
  remove: (id: string) => api.del<void>(`/peajes/${id}`),
};

export interface Proveedor { id: string; razonSocial: string; ruc: string; direccion: string; contacto: string; telefono: string; }
export const apiProveedores = {
  list: () => api.get<Proveedor[]>("/proveedores"),
  create: (b: { razonSocial: string; ruc?: string; direccion?: string; contacto?: string; telefono?: string }) => api.post<Proveedor>("/proveedores", b),
  update: (id: string, b: Partial<Omit<Proveedor, "id">>) => api.patch<Proveedor>(`/proveedores/${id}`, b),
  remove: (id: string) => api.del<void>(`/proveedores/${id}`),
};

export interface Puerto { id: string; nombre: string; }
export const apiPuertos = {
  list: () => api.get<Puerto[]>("/puertos"),
  create: (b: { nombre: string }) => api.post<Puerto>("/puertos", b),
  update: (id: string, nombre: string) => api.patch<Puerto>(`/puertos/${id}`, { nombre }),
  remove: (id: string) => api.del<void>(`/puertos/${id}`),
};

export const apiViajePorCodigo = (codigo: string) => api.get<any>(`/viajes/codigo/${encodeURIComponent(codigo)}`);

// --- Comisiones / Bonos ---
export interface Tarifa { id: string; destino: string; gral: number; imo: number; reefer: number; }
export interface ResumenViaje { id: string; codigo: string; origen: string; destino: string; tipoCarga: string; comisionChofer: number; comisionPagada: boolean; comisionFechaPago: string | null; createdAt: string; }
export interface ResumenChofer { conductor: string; pendiente: number; pagado: number; viajes: ResumenViaje[]; }
export const apiComisiones = {
  tarifario: () => api.get<Tarifa[]>("/comisiones"),
  crearTarifa: (b: { destino: string; gral?: number; imo?: number; reefer?: number }) => api.post<Tarifa>("/comisiones", b),
  actualizarTarifa: (id: string, b: Partial<Tarifa>) => api.patch<Tarifa>(`/comisiones/${id}`, b),
  borrarTarifa: (id: string) => api.del<void>(`/comisiones/${id}`),
  resumen: () => api.get<ResumenChofer[]>("/comisiones/resumen"),
  pagarViaje: (viajeId: string) => api.post<any>(`/comisiones/pagar/${viajeId}`, {}),
  pagarConductor: (conductor: string) => api.post<{ pagados: number }>("/comisiones/pagar-conductor", { conductor }),
};

// --- Planilla semanal por conductor ---
export interface PlanillaLinea {
  id?: string;
  fecha: string;
  cliente: string;
  origen: string;
  destino: string;
  sueldoDia: number;
  comision: number;
  viaticos: number;
  concepto: string;
  viajeId: string;
  orden: number;
}
export interface PlanillaDescuento {
  id?: string;
  concepto: string;
  monto: number;
  orden?: number;
}
export type EstadoPlanilla = "Borrador" | "Generada" | "Aprobada" | "Pagada";
export interface Planilla {
  id: string;
  conductor: string;
  semanaDesde: string;
  semanaHasta: string;
  sueldoDia: number;
  descuentoPlanilla: number; // heredado
  descuentos: PlanillaDescuento[];
  estado: EstadoPlanilla;
  aprobadaPor: string;
  aprobadaEn: string | null;
  lineas: PlanillaLinea[];
  totalSueldo: number;
  totalComision: number;
  totalViaticos: number;
  totalPagar: number;
  totalDescuento: number;
  aDepositar: number;
}
export const apiPlanillas = {
  config: () => api.get<{ sueldoDia: number }>("/planillas/config"),
  setConfig: (sueldoDia: number) => api.patch<{ sueldoDia: number }>("/planillas/config", { sueldoDia }),
  list: () => api.get<Planilla[]>("/planillas"),
  get: (id: string) => api.get<Planilla>(`/planillas/${id}`),
  generar: (b: { conductor: string; semanaDesde: string; semanaHasta: string }) => api.post<Planilla>("/planillas/generar", b),
  update: (id: string, b: Partial<{ sueldoDia: number; estado: string; lineas: PlanillaLinea[]; descuentos: PlanillaDescuento[] }>) => api.patch<Planilla>(`/planillas/${id}`, b),
  aprobar: (id: string) => api.post<Planilla>(`/planillas/${id}/aprobar`, {}),
  pagar: (id: string) => api.post<Planilla>(`/planillas/${id}/pagar`, {}),
  reversar: (id: string) => api.post<Planilla>(`/planillas/${id}/reversar`, {}),
  remove: (id: string) => api.del<void>(`/planillas/${id}`),
};

// --- Facturación electrónica: datos del emisor (MiFact / SUNAT) ---
export interface EmisorConfig {
  id: string;
  sedeId: string;
  ruc: string;
  razonSocial: string;
  nombreComercial: string;
  ubigeo: string;
  direccionFiscal: string;
  codAnexo: string;
  serieFactura: string;
  serieBoleta: string;
  serieNotaCredito: string;
  serieNotaDebito: string;
  serieGuiaTransportista: string;
  registroMtc: string;
  puntoVenta: string;
  ctaDetraccion: string;
  porcDetraccion: number;
  codDetraccion: string;
  umbralDetraccion: number;
  formatoImpresion: string;
  correoEnvio: string;
  activo: boolean;
}
export interface CorrelativoTipo {
  tipoDoc: string; // 01 · 03 · 07
  etiqueta: string; // Factura · Boleta · Nota de crédito
  serie: string;
  siguiente: string; // próximo correlativo (8 dígitos)
}
export interface EmisorRespuesta {
  config: EmisorConfig;
  correlativos: CorrelativoTipo[];
  ambiente: "demo" | "prod";
  esProd: boolean;
  integracionConfigurada: boolean; // hay URL base + token de ESTA empresa para el ambiente actual
  // Token de producción de MiFact de la empresa (nunca viene el token, solo su estado).
  // origen: "emisor" = cargado en esta pantalla · "servidor" = variable de entorno · "" = falta.
  token: { cargado: boolean; origen: "emisor" | "servidor" | ""; final: string };
  // URL de PRODUCCIÓN del servicio de MiFact de la empresa (MiFact asigna una por RUC).
  // origen: "emisor" = cargada en esta pantalla · "servidor" = la por defecto del servidor · "" = falta.
  servicio?: { url: string; origen: "emisor" | "servidor" | "" };
}
export interface PruebaToken { sedeId: string; nombre: string; ruc: string; ok: boolean | null; mensaje: string }
export const apiEmisor = {
  get: () => api.get<EmisorRespuesta>("/emisor"),
  update: (b: Partial<Omit<EmisorConfig, "id" | "sedeId">>) => api.patch<EmisorRespuesta>("/emisor", b),
  setCorrelativo: (tipoDoc: string, desde: number) => api.patch<EmisorRespuesta>("/emisor/correlativo", { tipoDoc, desde }),
  // Token de MiFact de la empresa en sesión: se verifica con MiFact antes de guardarlo.
  setToken: (token: string) => api.patch<EmisorRespuesta & { verificacion: { ok: boolean | null; mensaje: string } }>("/emisor/token", { token }),
  quitarToken: () => api.del<EmisorRespuesta>("/emisor/token"),
  // URL de producción del servicio de MiFact de la empresa: se comprueba con MiFact antes de guardarla.
  setUrl: (url: string) => api.patch<EmisorRespuesta & { verificacion: { ok: boolean | null; mensaje: string } }>("/emisor/url", { url }),
  quitarUrl: () => api.del<EmisorRespuesta>("/emisor/url"),
  // Sin token: prueba el de la empresa. Con token: dice a qué empresa pertenece.
  probarToken: (token?: string) => api.post<{ resultados: PruebaToken[] }>("/emisor/token/probar", token ? { token } : {}),
};

// --- Cuentas bancarias de la sede (salen en los comprobantes para el pago del cliente) ---
export interface CuentaBancaria {
  id: string;
  banco: string;
  moneda: string; // Soles | Dólares
  numero: string;
  cci: string;
  tipo: string; // Corriente | Ahorros
  orden: number;
  activo: boolean;
}
export const apiCuentas = {
  list: () => api.get<CuentaBancaria[]>("/cuentas-bancarias"),
  create: (b: Partial<Omit<CuentaBancaria, "id">>) => api.post<CuentaBancaria>("/cuentas-bancarias", b),
  update: (id: string, b: Partial<Omit<CuentaBancaria, "id">>) => api.patch<CuentaBancaria>(`/cuentas-bancarias/${id}`, b),
  remove: (id: string) => api.del<void>(`/cuentas-bancarias/${id}`),
};

// --- Valor referencial de la detracción (tablas del DS 022-2025-MTC) ---
export interface TarifasMeta {
  vigencia: string;
  tiposCarga: { key: string; etiqueta: string; porViaje: boolean }[];
  puertos: { puerto: string; zonas: string[] }[];
  rutas: { ruta: string; destinos: { destino: string; sxTM: number }[] }[];
}
export interface ValorRefInput {
  ambito: "local" | "nacional";
  pesoTM?: number;
  ruta?: string; destino?: string;
  puerto?: string; zona?: string; tipoCarga?: string;
}
export interface ValorRefResultado {
  valorReferencial: number;
  base: "viaje" | "tonelada";
  tarifa: number;
  pesoTM: number;
  detalle: string;
  vigencia: string;
}
export const apiTarifas = {
  meta: () => api.get<TarifasMeta>("/facturacion/tarifas/meta"),
  calcular: (input: ValorRefInput) => api.post<ValorRefResultado>("/facturacion/tarifas/valor-referencial", input),
};

// --- Cobranzas: pago de facturas y comprobantes de pago (JPG/PNG/PDF) ---
export const apiCobranzas = {
  pago: (id: string, body: { pagada: boolean; fechaPago?: string; notaPago?: string; montoCobrado?: number; detraccionResponsable?: "Cliente" | "Empresa" }) => api.patch<unknown>(`/facturas/${id}/pago`, body),
  // Depósito de la detracción (numero vacío = quitarlo) y/o a quién le toca depositarla.
  detraccion: (id: string, body: { responsable?: "Cliente" | "Empresa"; fecha?: string | null; numero?: string; monto?: number }) => api.patch<unknown>(`/facturas/${id}/detraccion`, body),
  subir: (id: string, body: { base64: string; nombre: string; mime: string; tipo?: "pago" | "documento" }) => api.post<unknown>(`/facturas/${id}/comprobantes-pago`, body),
  descargar: (id: string, cid: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/facturas/${id}/comprobantes-pago/${cid}`),
  quitar: (id: string, cid: string) => api.del<unknown>(`/facturas/${id}/comprobantes-pago/${cid}`),
  // Pago completo o a cuenta; cerrar = con este pago la factura queda cancelada.
  abono: (id: string, body: { fecha: string; monto: number; nota?: string; cerrar?: boolean; detraccionResponsable?: "Cliente" | "Empresa" }) => api.post<unknown>(`/facturas/${id}/abonos`, body),
  quitarAbono: (id: string, aid: string) => api.del<unknown>(`/facturas/${id}/abonos/${aid}`),
};

// Archivos planos de pago masivo de detracciones (formato SUNAT).
export interface DetraccionLote { id: string; numero: string; total: number; cantidad: number; facturas: string[]; createdAt: string }
export const apiDetracciones = {
  lotes: () => api.get<DetraccionLote[]>("/detracciones/lotes"),
  siguiente: () => api.get<{ numero: string }>("/detracciones/lotes/siguiente"),
  generar: (numero: string, facturaIds: string[]) => api.post<{ id: string; numero: string; total: number; cantidad: number; nombre: string; mime: string; base64: string }>("/detracciones/lotes", { numero, facturaIds }),
  archivo: (id: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/detracciones/lotes/${id}/archivo`),
  eliminar: (id: string) => api.del<{ ok: boolean }>(`/detracciones/lotes/${id}`),
};

// Acciones de facturación electrónica sobre un comprobante ya registrado.
export interface EmitirRespuesta { respuesta: { estado_documento: string; errors: string; sunat_description: string } }
export const apiFacturasE = {
  actualizar: (id: string, body: Record<string, unknown>) => api.patch<unknown>(`/facturas/${id}`, body),
  emitir: (id: string) => api.post<EmitirRespuesta>(`/facturas/${id}/emitir`, {}),
  estado: (id: string) => api.post<unknown>(`/facturas/${id}/estado`, {}),
  pdf: (id: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/facturas/${id}/pdf`),
  xml: (id: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/facturas/${id}/xml`),
  anular: (id: string, motivo: string) => api.post<unknown>(`/facturas/${id}/anular`, { motivo }),
  correo: (id: string, correo: string) => api.post<{ ok: boolean; mensaje: string }>(`/facturas/${id}/correo`, { correo }),
  revisarNumeracion: () => api.get<RevisionNumeracion>("/facturas/revisar-numeracion"),
  // Solo borradores que nunca se enviaron a SUNAT (el backend lo valida).
  eliminarBorrador: (id: string) => api.del<{ ok: boolean }>(`/facturas/${id}`),
};
// Comprobantes que existen en MiFact/SUNAT pero no en el sistema (huecos de numeración).
export interface RevisionNumeracion {
  consultas: number;
  truncado: boolean;
  hallazgos: {
    documento: string; tipoDoc: string; fecha: string; estado: string; descripcion: string;
    probableDuplicadoDe: { documento: string; cliente: string; ruc: string; total: number; moneda: string; fecha: string };
  }[];
  libres: string[];
}

// --- Guía de Remisión electrónica del transportista (GRE) ---
export interface GuiaTransportista {
  id: string;
  viajeId: string;
  serie: string;
  correlativo: string;
  estadoDocumento: string;
  sunatDescripcion: string;
  hash: string;
  fechaEmision: string | null;
  fechaTraslado: string | null;
  remitenteRazon: string;
  destinatarioRazon: string;
  pesoBruto: number;
  docRefNumero: string;
  // Contexto del viaje (para la pantalla de gestión)
  placaTracto?: string;
  conductorNombre?: string;
  partidaDir?: string;
  llegadaDir?: string;
  createdAt?: string;
}
export interface GuiaInput {
  fechaTraslado?: string;
  partidaDir?: string; partidaUbigeo?: string;
  llegadaDir?: string; llegadaUbigeo?: string;
  remitenteRuc?: string; remitenteRazon?: string;
  destinatarioRuc?: string; destinatarioRazon?: string;
  conductorNombre?: string; conductorDni?: string; conductorLicencia?: string;
  placaTracto?: string; tucTracto?: string; placaCarreta?: string; tucCarreta?: string;
  pesoBruto?: number; unidad?: string;
  docRefTipo?: string; docRefNumero?: string;
  pagadorFlete?: "remitente" | "tercero" | "subcontratado";
  terceroRuc?: string; terceroRazon?: string;
  observaciones?: string;
  items?: { descripcion: string; cantidad?: number; peso?: number; unidad?: string }[];
}
// Datos precargados del viaje para el formulario de GRE.
export interface GreDatos {
  viajeId: string; codigo: string;
  ambiente: "demo" | "prod"; esProd: boolean; greConfigurada: boolean;
  serie: string; correlativo: string;
  fechaTraslado: string; partidaDir: string; llegadaDir: string;
  remitenteRuc: string; remitenteRazon: string;
  conductorNombre: string; conductorDni: string; conductorLicencia: string;
  placaTracto: string; tucTracto: string; placaCarreta: string; tucCarreta: string;
  docRefNumero: string;
}
export const apiGre = {
  todas: () => api.get<GuiaTransportista[]>("/gre"),
  listar: (viajeId: string) => api.get<GuiaTransportista[]>(`/gre/viaje/${viajeId}`),
  datos: (viajeId: string) => api.get<GreDatos>(`/gre/viaje/${viajeId}/datos`),
  preview: (viajeId: string, body: GuiaInput) => api.post<{ ambiente: string; greConfigurada: boolean; payload: Record<string, unknown> }>(`/gre/viaje/${viajeId}/preview`, body),
  emitir: (viajeId: string, body: GuiaInput) => api.post<{ guia: GuiaTransportista; respuesta: { estado_documento: string; errors: string; sunat_description: string } }>(`/gre/viaje/${viajeId}/emitir`, body),
  estado: (id: string) => api.post<GuiaTransportista>(`/gre/${id}/estado`, {}),
  pdf: (id: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/gre/${id}/pdf`),
  anular: (id: string, motivo: string) => api.post<GuiaTransportista>(`/gre/${id}/anular`, { motivo }),
};

// --- Devolución de contenedores (importación) ---
export interface Devolucion {
  id: string;
  codigo: string;
  placaTracto: string;
  carreta: string;
  conductor: string;
  cliente: string;
  contenedor: string;
  tamanio: string;
  destino: string;
  devolucion: string;
  operacion: string;
  createdAt: string;
  citaFecha: string | null;
  citaHora: string;
  lugarGuardado: string;
  estadoDevolucion: string;
  devueltoEn: string | null;
  devueltoPor: string; // conductor que efectivamente devolvió
  devueltoPorEn: string | null; // cuándo se registró la devolución cruzada
  compensacionEstado: string; // "" | Pendiente | Compensada | Pagada
  compensacionMonto: number;
  compensacionNota: string;
  compensacionEn: string | null; // cuándo se saldó
  citaArchivos: { id: string; nombre: string; mime: string }[];
}
export interface CruceCompensacion {
  id: string; codigo: string; contenedor: string; conductor: string; devueltoPor: string;
  devueltoEn: string | null; devueltoPorEn: string | null; citaFecha: string | null;
  estadoDevolucion: string; compensacionEstado: string; compensacionMonto: number;
  compensacionNota: string; compensacionEn: string | null; cliente: string;
}
export interface SaldoCompensacion { conductor: string; aFavor: number; enContra: number; saldo: number; }
export interface CompensacionesResp { cruces: CruceCompensacion[]; saldos: SaldoCompensacion[]; }
export interface LugarGuardado { id: string; nombre: string; }
export const apiDevoluciones = {
  list: () => api.get<Devolucion[]>("/devoluciones"),
  update: (viajeId: string, b: Partial<{ citaFecha: string | null; citaHora: string; lugarGuardado: string; estadoDevolucion: string; devueltoPor: string }>) => api.patch<Devolucion>(`/devoluciones/${viajeId}`, b),
  compensar: (viajeId: string, b: { estado: string; monto?: number; nota?: string }) => api.patch<Devolucion>(`/devoluciones/${viajeId}/compensacion`, b),
  compensaciones: () => api.get<CompensacionesResp>("/devoluciones/compensaciones"),
  agregarArchivo: (viajeId: string, archivoBase64: string, nombre: string, mime: string) => api.post<Devolucion>(`/devoluciones/${viajeId}/archivos`, { archivoBase64, nombre, mime }),
  quitarArchivo: (viajeId: string, archivoId: string) => api.del<Devolucion>(`/devoluciones/${viajeId}/archivos/${archivoId}`),
  archivo: (viajeId: string, archivoId: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/devoluciones/${viajeId}/archivos/${archivoId}`),
};
export const apiLugares = {
  list: () => api.get<LugarGuardado[]>("/lugares-guardado"),
  create: (nombre: string) => api.post<LugarGuardado>("/lugares-guardado", { nombre }),
  remove: (id: string) => api.del<void>(`/lugares-guardado/${id}`),
};

// --- Gestor documental (carpetas + archivos) ---
export interface CarpetaLite { id: string; nombre: string; parentId: string | null; items: number; }
export interface ArchivoMeta { id: string; nombre: string; mime: string; size: number; createdAt: string; carpetaId: string; }
export interface ListarArchivos {
  carpeta: { id: string; nombre: string; parentId: string | null } | null;
  ruta: { id: string; nombre: string }[];
  subcarpetas: CarpetaLite[];
  archivos: ArchivoMeta[];
}
export const apiArchivos = {
  listar: (carpetaId?: string) => api.get<ListarArchivos>(`/archivos${carpetaId ? `?carpetaId=${encodeURIComponent(carpetaId)}` : ""}`),
  crearCarpeta: (nombre: string, parentId?: string) => api.post<CarpetaLite>("/archivos/carpetas", { nombre, parentId }),
  renombrar: (id: string, nombre: string) => api.patch<CarpetaLite>(`/archivos/carpetas/${id}`, { nombre }),
  borrarCarpeta: (id: string) => api.del<void>(`/archivos/carpetas/${id}`),
  crearMeses: (id: string, anio?: number) => api.post<{ creadas: number }>(`/archivos/carpetas/${id}/meses`, { anio }),
  sembrar: () => api.post<{ creada: boolean }>("/archivos/sembrar", {}),
  subir: (b: { carpetaId: string; nombre: string; mime?: string; base64: string }) => api.post<ArchivoMeta>("/archivos", b),
  descargar: (id: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/archivos/${id}/descargar`),
  renombrarArchivo: (id: string, nombre: string) => api.patch<ArchivoMeta>(`/archivos/${id}`, { nombre }),
  borrarArchivo: (id: string) => api.del<void>(`/archivos/${id}`),
  // Mueve archivos a otra carpeta; los que chocan de nombre con el destino no se mueven.
  mover: (ids: string[], carpetaId: string) =>
    api.post<{ movidos: number; conflictos: string[]; destino: { id: string; nombre: string } }>("/archivos/mover", { ids, carpetaId }),
};

// --- Documentos (conductores / vehículos) ---
export interface DocumentoInput {
  tipo: string; numero?: string; vencimiento: string;
  archivoBase64?: string; archivoNombre?: string; archivoMime?: string;
}
export const apiDocs = {
  add: (base: string, id: string, body: DocumentoInput) => api.post<any>(`/${base}/${id}/documentos`, body),
  renovar: (base: string, id: string, docId: string, body: Partial<DocumentoInput>) => api.patch<any>(`/${base}/${id}/documentos/${docId}`, body),
  remove: (base: string, id: string, docId: string) => api.del<any>(`/${base}/${id}/documentos/${docId}`),
  archivo: (base: string, id: string, docId: string) => api.get<{ nombre: string; mime: string; base64: string }>(`/${base}/${id}/documentos/${docId}/archivo`),
};

// Foto de conductor / vehículo (se guarda como binario en la BD).
export const apiFoto = {
  get: (base: "conductores" | "vehiculos", id: string) => api.get<{ mime: string; base64: string }>(`/${base}/${id}/foto`),
  set: (base: "conductores" | "vehiculos", id: string, fotoBase64: string, fotoMime: string) => api.patch<any>(`/${base}/${id}/foto`, { fotoBase64, fotoMime }),
  remove: (base: "conductores" | "vehiculos", id: string) => api.del<any>(`/${base}/${id}/foto`),
};

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export function downloadBase64(nombre: string, mime: string, base64: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Cotizaciones (documento interno, no va a SUNAT) ──
export interface CotizacionItem {
  id?: string;
  descripcion: string;
  cantidad: number;
  precio: number; // unitario sin impuesto
  descuento: number; // %
  operacion?: string;
  origen?: string;
  destino?: string;
  devolucion?: string;
  tamanio?: string;
  tipoCarga?: string;
}
export type EstadoCotizacion = "Borrador" | "Enviada" | "Aceptada" | "Rechazada" | "Convertida";
export interface Cotizacion {
  id: string;
  numero: number;
  codigo: string;
  fecha: string;
  validaHasta: string;
  estado: EstadoCotizacion;
  cliente: string;
  clienteRuc: string;
  clienteDireccion: string;
  empresaRazon: string;
  empresaRuc: string;
  empresaDireccion: string;
  contactoNombre: string;
  contactoEmail: string;
  contactoTelefono: string;
  moneda: "PEN" | "USD";
  tipoCambio: number;
  descuentoGlobal: number;
  igvPorc: number;
  subtotal: number;
  descuento: number;
  igv: number;
  total: number;
  notas: string;
  condiciones: string;
  viajes: string[];
  creadoPor: string;
  items: CotizacionItem[];
  createdAt: string;
}
export type CotizacionInput = Omit<Cotizacion, "id" | "numero" | "codigo" | "estado" | "empresaRazon" | "empresaRuc" | "empresaDireccion" | "subtotal" | "descuento" | "igv" | "total" | "viajes" | "creadoPor" | "createdAt">;
export const apiCotizaciones = {
  list: () => api.get<Cotizacion[]>("/cotizaciones"),
  get: (id: string) => api.get<Cotizacion>(`/cotizaciones/${id}`),
  siguiente: () => api.get<{ siguiente: number; codigo: string; empresaRazon: string; empresaRuc: string; empresaDireccion: string }>("/cotizaciones/siguiente"),
  fijarSiguiente: (desde: number) => api.patch<{ siguiente: number; codigo: string }>("/cotizaciones/siguiente", { desde }),
  create: (b: CotizacionInput) => api.post<Cotizacion>("/cotizaciones", b),
  update: (id: string, b: CotizacionInput) => api.patch<Cotizacion>(`/cotizaciones/${id}`, b),
  estado: (id: string, estado: Exclude<EstadoCotizacion, "Convertida">) => api.patch<Cotizacion>(`/cotizaciones/${id}/estado`, { estado }),
  convertir: (id: string, fechaViaje?: string) => api.post<Cotizacion>(`/cotizaciones/${id}/convertir`, { fechaViaje }),
  remove: (id: string) => api.del<{ ok: boolean }>(`/cotizaciones/${id}`),
};

// ── IA en los formularios: la IA propone campos y la persona los revisa; explica rechazos de SUNAT ──
export type TipoDocumentoIa =
  | "comprobante_pago" // Cobranzas
  | "vencimiento_documento" // Conductores y Flota
  | "constancia_detraccion" // Detracciones
  | "cita_guia" // Operaciones
  | "voucher_combustible"; // Combustible
export type CamposIa = Record<string, string | number>;
// id vacío y campos vacíos = la IA no leyó nada (apagada, sin cuota, ilegible): el aviso dice qué hacer.
export interface LecturaIa { id: string; campos: CamposIa; aviso: string }
// Qué pasó, por qué, qué dato corregir (uno de la lista del formulario u "Otro") y cómo.
export interface ExplicacionRechazo { resumen: string; causa: string; campo: string; pasos: string[] }
export interface RespuestaRechazoIa { id: string; explicacion: ExplicacionRechazo | null; aviso: string }
// Pedido del cliente ordenado en servicios. Sin precios: los pone la persona.
export interface ServicioPropuestoIa { operacion: string; tamanio: string; tipoCarga: string; cantidad: number; origen: string; destino: string; devolucion: string }
export interface PropuestaCotizacionIa { servicios: ServicioPropuestoIa[]; faltantes: string[] }
// cliente: reconocido en el catálogo por el RUC o el correo del mensaje (sin IA); null si no hay.
export interface RespuestaCotizacionIa { id: string; propuesta: PropuestaCotizacionIa | null; cliente: { nombre: string; ruc: string; direccion: string } | null; aviso: string }
// Pregunta del dashboard: la consulta del catálogo y sus parámetros. La respuesta la calcula la pantalla.
export type ConsultaPregunta = "por_cobrar" | "facturado" | "viajes" | "combustible" | "documentos_por_vencer";
export interface InterpretacionPregunta {
  consulta: ConsultaPregunta;
  cliente: string; // como lo escribió la persona
  placa: string;
  periodo: { desde: string; hasta: string; etiqueta: string } | null; // null = todas las fechas
}
export interface RespuestaPreguntaIa { id: string; interpretacion: InterpretacionPregunta | null; aviso: string }
export const apiIa = {
  estado: () => api.get<{ habilitada: boolean; proveedor: string; modelo: string }>("/ia/estado"),
  leer: (b: { tipo: TipoDocumentoIa; mime: string; base64: string; entidadId?: string }) => api.post<LecturaIa>("/ia/leer-documento", b),
  // El mensaje del rechazo lo toma el servidor del comprobante o la guía guardados.
  explicarRechazo: (b: { documento: "factura" | "guia"; id: string }) => api.post<RespuestaRechazoIa>("/ia/explicar-rechazo", b),
  // A la IA solo va la pregunta; vuelve qué consultar, no la respuesta.
  pregunta: (pregunta: string) => api.post<RespuestaPreguntaIa>("/ia/pregunta", { pregunta }),
  // El servidor oculta correos, teléfonos y números de documento antes de enviar el mensaje a la IA.
  redactarCotizacion: (b: { mensaje: string; cotizacionId?: string }) => api.post<RespuestaCotizacionIa>("/ia/redactar-cotizacion", b),
  // Qué hizo la persona con la propuesta: los campos que llenó la IA y lo que finalmente se guardó.
  resultado: (id: string, b: { estado: "aceptada" | "descartada"; aplicados?: CamposIa; final?: CamposIa }) => api.patch<unknown>(`/ia/sugerencias/${id}`, b),
};
