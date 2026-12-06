"use client";

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { api, getToken, ApiError } from "./api";
import { useAuth } from "./auth";
import type {
  Vehiculo, Conductor, OrdenTrabajo, Repuesto, Neumatico, Viaje, Factura, Empleado, Usuario, Combustible,
} from "./types";

interface DataState {
  vehiculos: Vehiculo[];
  conductores: Conductor[];
  ordenes: OrdenTrabajo[];
  repuestos: Repuesto[];
  neumaticos: Neumatico[];
  viajes: Viaje[];
  facturas: Factura[];
  empleados: Empleado[];
  usuarios: Usuario[];
  combustible: Combustible[];
}

interface DataCtx extends DataState {
  loading: boolean;
  offline: boolean;
  addVehiculo: (v: Omit<Vehiculo, "id">) => Promise<void>;
  addConductor: (c: Omit<Conductor, "id">) => Promise<void>;
  addOrden: (o: Omit<OrdenTrabajo, "id">) => Promise<void>;
  addRepuesto: (r: Omit<Repuesto, "id">) => Promise<void>;
  addNeumatico: (n: Omit<Neumatico, "id">) => Promise<void>;
  addViaje: (v: Omit<Viaje, "id">) => Promise<void>;
  addFactura: (f: Omit<Factura, "id">) => Promise<void>;
  addEmpleado: (e: Omit<Empleado, "id">) => Promise<void>;
  addUsuario: (u: Omit<Usuario, "id">) => Promise<void>;
  addCombustible: (c: Omit<Combustible, "id">) => Promise<void>;
  updateVehiculo: (id: string, body: Partial<Vehiculo>) => Promise<void>;
  updateConductor: (id: string, body: Partial<Conductor>) => Promise<void>;
  updateViaje: (id: string, body: Partial<Viaje>) => Promise<void>;
  updateOrden: (id: string, body: Partial<OrdenTrabajo>) => Promise<void>;
  updateRepuesto: (id: string, body: Partial<Repuesto>) => Promise<void>;
  updateNeumatico: (id: string, body: Partial<Neumatico>) => Promise<void>;
  updateUsuario: (id: string, body: Partial<Usuario>) => Promise<void>;
  removeVehiculo: (id: string) => Promise<void>;
  removeConductor: (id: string) => Promise<void>;
  removeViaje: (id: string) => Promise<void>;
  removeUsuario: (id: string) => Promise<void>;
  removeOrden: (id: string) => Promise<void>;
  removeRepuesto: (id: string) => Promise<void>;
  removeNeumatico: (id: string) => Promise<void>;
  updateCombustible: (id: string, body: Partial<Combustible>) => Promise<void>;
  removeCombustible: (id: string) => Promise<void>;
  // Vuelve a pedir al servidor solo las listas indicadas (p. ej. reload("facturas")); sin argumentos, todas.
  reload: (...listas: Lista[]) => Promise<void>;
}

export type Lista = keyof DataState;

const KEYS: { key: keyof DataState; path: string }[] = [
  { key: "vehiculos", path: "/vehiculos" },
  { key: "conductores", path: "/conductores" },
  { key: "ordenes", path: "/ordenes" },
  { key: "repuestos", path: "/repuestos" },
  { key: "neumaticos", path: "/neumaticos" },
  { key: "viajes", path: "/viajes" },
  { key: "facturas", path: "/facturas" },
  { key: "empleados", path: "/empleados" },
  { key: "usuarios", path: "/usuarios" },
  { key: "combustible", path: "/combustible" },
];

const EMPTY: DataState = {
  vehiculos: [], conductores: [], ordenes: [], repuestos: [],
  neumaticos: [], viajes: [], facturas: [], empleados: [], usuarios: [], combustible: [],
};

// Modo demo (datos de prueba y cambios solo en pantalla cuando no hay servidor): existe solo en
// desarrollo. En producción el import se elimina del build y un corte de conexión nunca se muestra
// como guardado.
const DEMO = process.env.NODE_ENV !== "production";
async function mockState(): Promise<DataState> {
  if (process.env.NODE_ENV !== "production") {
    const m = await import("./mock-data");
    return {
      vehiculos: m.VEHICULOS, conductores: m.CONDUCTORES, ordenes: m.ORDENES, repuestos: m.REPUESTOS,
      neumaticos: m.NEUMATICOS, viajes: m.VIAJES, facturas: m.FACTURAS, empleados: m.EMPLEADOS, usuarios: m.USUARIOS, combustible: [],
    };
  }
  return EMPTY;
}

const SIN_CONEXION = "No hay conexión con el servidor: el cambio no se guardó. Revisa tu internet e inténtalo de nuevo.";

// Aviso de un cambio que el servidor rechazó. El 401 no se avisa: ya se está redirigiendo al login.
function avisarRechazo(e: unknown, texto: string) {
  const err = e as ApiError;
  if (err?.status !== 401 && typeof window !== "undefined") alert(err?.network ? SIN_CONEXION : err?.message || texto);
}

function newId() {
  try { return crypto.randomUUID(); } catch { return "id-" + Math.floor(Math.random() * 1e9).toString(36); }
}

const Ctx = createContext<DataCtx | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const [state, setState] = useState<DataState>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);

  const loadAll = useCallback(async () => {
    // Sin token → modo demo con datos de prueba (solo en desarrollo).
    if (!getToken()) {
      setState(await mockState());
      setOffline(DEMO);
      return;
    }
    setLoading(true);
    const results = await Promise.allSettled(KEYS.map((k) => api.get<any[]>(k.path)));
    const networkDown = results.some((r) => r.status === "rejected" && (r.reason as ApiError)?.network);
    if (networkDown && DEMO) {
      setState(await mockState());
      setOffline(true);
      setLoading(false);
      return;
    }
    // En producción se muestra lo que sí llegó y se avisa: una lista vacía por falta de conexión no
    // debe confundirse con "no hay datos".
    if (networkDown && typeof window !== "undefined") alert("No hay conexión con el servidor: algunos datos no se cargaron. Recarga la página en unos minutos.");
    const next = { ...EMPTY } as DataState;
    results.forEach((r, i) => {
      (next as any)[KEYS[i].key] = r.status === "fulfilled" ? r.value : [];
    });
    setState(next);
    setOffline(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (user) loadAll();
    else setState(EMPTY);
  }, [ready, user, loadAll]);

  // Recarga solo las listas que cambiaron (guardar un pago no vuelve a bajar flota, viajes ni planilla).
  // Una lista que falla se deja como estaba; sin argumentos se recarga todo como al entrar.
  const reload = useCallback(async (...listas: Lista[]) => {
    if (!listas.length) return loadAll();
    if (DEMO && (!getToken() || offline)) return; // modo demo: los datos son locales
    const pedidas = KEYS.filter((k) => listas.includes(k.key));
    const results = await Promise.allSettled(pedidas.map((k) => api.get<any[]>(k.path)));
    setState((s) => {
      const next = { ...s };
      results.forEach((r, i) => { if (r.status === "fulfilled") (next as any)[pedidas[i].key] = r.value; });
      return next;
    });
  }, [loadAll, offline]);

  const prepend = useCallback((key: keyof DataState, item: any) => {
    setState((s) => ({ ...s, [key]: [item, ...(s[key] as any[])] }));
  }, []);

  const add = useCallback(
    async (key: keyof DataState, path: string, body: any) => {
      if (DEMO && (!getToken() || offline)) {
        prepend(key, { ...body, id: newId() });
        return;
      }
      try {
        const created = await api.post<any>(path, body);
        prepend(key, created);
      } catch (e) {
        const err = e as ApiError;
        if (err?.network && DEMO) {
          // Backend no disponible en desarrollo → se refleja localmente (modo demo).
          prepend(key, { ...body, id: newId() });
        } else {
          // El backend respondió con un error (p. ej. placa duplicada) o no hay conexión: avisar y NO
          // agregar. El 401 (sesión expirada) no se avisa: ya se está redirigiendo al login.
          avisarRechazo(err, "No se pudo guardar el registro.");
        }
      }
    },
    [offline, prepend],
  );

  const patchLocal = useCallback((key: keyof DataState, id: string, body: any) => {
    setState((s) => ({ ...s, [key]: (s[key] as any[]).map((it) => (it.id === id ? { ...it, ...body } : it)) }));
  }, []);

  // Si el servidor rechaza el cambio, se avisa y la pantalla NO lo muestra como guardado (antes se
  // aplicaba igual y quedaba a la vista algo que no se guardó). Sin conexión, igual: solo el modo
  // demo de desarrollo lo refleja localmente.
  const updateItem = useCallback(
    async (key: keyof DataState, path: string, id: string, body: any) => {
      if (DEMO && (!getToken() || offline)) { patchLocal(key, id, body); return; }
      try {
        const updated = await api.patch<any>(`${path}/${id}`, body);
        setState((s) => ({ ...s, [key]: (s[key] as any[]).map((it) => (it.id === id ? updated : it)) }));
      } catch (e) {
        if ((e as ApiError)?.network && DEMO) patchLocal(key, id, body);
        else avisarRechazo(e, "No se pudo guardar el cambio.");
      }
    },
    [offline, patchLocal],
  );

  const removeItem = useCallback(
    async (key: keyof DataState, path: string, id: string) => {
      const del = () => setState((s) => ({ ...s, [key]: (s[key] as any[]).filter((it) => it.id !== id) }));
      if (DEMO && (!getToken() || offline)) { del(); return; }
      try { await api.del(`${path}/${id}`); del(); }
      catch (e) {
        if ((e as ApiError)?.network && DEMO) del();
        else avisarRechazo(e, "No se pudo eliminar el registro.");
      }
    },
    [offline],
  );

  const value: DataCtx = {
    ...state,
    loading,
    offline,
    updateVehiculo: (id, body) => updateItem("vehiculos", "/vehiculos", id, body),
    updateConductor: (id, body) => updateItem("conductores", "/conductores", id, body),
    updateViaje: (id, body) => updateItem("viajes", "/viajes", id, body),
    updateOrden: (id, body) => updateItem("ordenes", "/ordenes", id, body),
    updateRepuesto: (id, body) => updateItem("repuestos", "/repuestos", id, body),
    updateNeumatico: (id, body) => updateItem("neumaticos", "/neumaticos", id, body),
    updateUsuario: (id, body) => updateItem("usuarios", "/usuarios", id, body),
    removeVehiculo: (id) => removeItem("vehiculos", "/vehiculos", id),
    removeConductor: (id) => removeItem("conductores", "/conductores", id),
    removeViaje: (id) => removeItem("viajes", "/viajes", id),
    removeUsuario: (id) => removeItem("usuarios", "/usuarios", id),
    removeOrden: (id) => removeItem("ordenes", "/ordenes", id),
    removeRepuesto: (id) => removeItem("repuestos", "/repuestos", id),
    removeNeumatico: (id) => removeItem("neumaticos", "/neumaticos", id),
    updateCombustible: (id, body) => updateItem("combustible", "/combustible", id, body),
    removeCombustible: (id) => removeItem("combustible", "/combustible", id),
    addVehiculo: (v) => add("vehiculos", "/vehiculos", v),
    addConductor: (c) => add("conductores", "/conductores", c),
    addOrden: (o) => add("ordenes", "/ordenes", o),
    addRepuesto: (r) => add("repuestos", "/repuestos", r),
    addNeumatico: (n) => add("neumaticos", "/neumaticos", n),
    addViaje: (v) => add("viajes", "/viajes", v),
    addFactura: (f) => add("facturas", "/facturas", f),
    addEmpleado: (e) => add("empleados", "/empleados", e),
    addUsuario: (u) => add("usuarios", "/usuarios", u),
    addCombustible: (c) => add("combustible", "/combustible", c),
    reload,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useData debe usarse dentro de DataProvider");
  return ctx;
}
