"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, LogOut, ChevronDown, Building2, Check, TriangleAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { api, apiGetSedes, apiDevoluciones, type Sede } from "@/lib/api";
import { diasRestantes } from "@/lib/format";
import { NAV, canAccess } from "@/lib/nav";

const LOGO: Record<string, string> = { mgr: "/sedes/mgr.jpg", mjg: "/sedes/mjg.jpg", mgrsi: "/sedes/mgr.jpg" };

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout, cambiarSede } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [busy, setBusy] = useState(false);
  const [citas, setCitas] = useState(0);
  const [memos, setMemos] = useState(0);

  useEffect(() => {
    if (menuOpen && sedes.length === 0) {
      apiGetSedes().then(setSedes).catch(() => setSedes([]));
    }
  }, [menuOpen, sedes.length]);

  // Alerta global de citas y MEMO por vencer. Refresca cada 90s. Solo se consulta lo que el rol
  // puede abrir (Devoluciones y Operaciones): el backend rechaza el resto y el aviso no llevaría a nada.
  const verCitas = !!user && canAccess(user.rol, "/devoluciones");
  const verMemos = !!user && canAccess(user.rol, "/operaciones");
  useEffect(() => {
    let alive = true;
    const cerrado = ["Culminado", "Devuelto", "Cancelado"];
    const cargar = () => {
      if (verCitas) {
        apiDevoluciones.list()
          .then((ds) => { if (alive) setCitas(ds.filter((d) => d.citaFecha && d.estadoDevolucion !== "Devuelto" && diasRestantes(d.citaFecha) <= 1).length); })
          .catch(() => { if (alive) setCitas(0); });
      } else setCitas(0);
      if (verMemos) {
        api.get<any[]>("/viajes")
          .then((vs) => { if (alive) setMemos(vs.filter((v) => v.memo && !cerrado.includes(v.estado) && diasRestantes(v.memo) <= 3).length); })
          .catch(() => { if (alive) setMemos(0); });
      } else setMemos(0);
    };
    cargar();
    const t = setInterval(cargar, 90000);
    return () => { alive = false; clearInterval(t); };
  }, [user?.sede?.id, verCitas, verMemos]);

  async function elegirSede(sedeId: string) {
    if (busy || sedeId === user?.sede?.id) { setMenuOpen(false); return; }
    setBusy(true);
    try {
      const r = await cambiarSede(sedeId);
      if (!r.ok) alert(r.error || "No se pudo cambiar de sede.");
    } finally { setBusy(false); setMenuOpen(false); }
  }

  const current = NAV.find((n) => n.href === pathname);
  const iniciales = (user?.nombre || "?")
    .split(" ")
    .slice(0, 2)
    .map((s) => s[0])
    .join("");

  function salir() {
    logout();
    router.replace("/login");
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
      <div className="flex items-center gap-3">
        <button onClick={onMenu} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Abrir menú">
          <Menu size={20} />
        </button>
        <div className="text-sm font-semibold text-slate-700">{current?.label ?? "Panel"}</div>
        {citas > 0 ? (
          <button
            onClick={() => router.push("/devoluciones")}
            title="Hay citas de devolución por vencer"
            className="cita-blink inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white shadow-sm"
          >
            <TriangleAlert size={14} /> {citas} cita{citas === 1 ? "" : "s"} por vencer
          </button>
        ) : null}
        {memos > 0 ? (
          <button
            onClick={() => router.push("/operaciones")}
            title="Hay MEMO por vencer (72h)"
            className="cita-blink inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white shadow-sm"
          >
            <TriangleAlert size={14} /> {memos} MEMO por vencer
          </button>
        ) : null}
        {user?.sede ? (
          <div className="ml-1 hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
            {LOGO[user.sede.codigo] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={LOGO[user.sede.codigo]} alt={user.sede.nombre} className="h-6 w-6 rounded object-contain" />
            ) : null}
            <span className="max-w-[220px] truncate text-xs font-medium text-slate-500">{user.sede.nombre}</span>
          </div>
        ) : null}
      </div>

      <div className="relative">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-2 transition hover:bg-slate-100"
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-steel-600 text-xs font-bold text-white">
            {iniciales}
          </span>
          <span className="hidden text-left sm:block">
            <span className="block text-sm font-medium leading-4 text-slate-800">{user?.nombre}</span>
            <span className="block text-[11px] text-slate-400">{user?.rol}</span>
          </span>
          <ChevronDown size={16} className="text-slate-400" />
        </button>

        {menuOpen ? (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
            <div className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              <div className="border-b border-slate-100 px-4 py-3">
                <div className="text-sm font-semibold text-slate-800">{user?.nombre}</div>
                <div className="text-xs text-slate-400">{user?.email}</div>
              </div>

              {sedes.length > 1 ? (
                <div className="border-b border-slate-100 py-1.5">
                  <div className="flex items-center gap-1.5 px-4 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    <Building2 size={13} /> Cambiar sede
                  </div>
                  {sedes.map((s) => {
                    const activa = s.id === user?.sede?.id;
                    return (
                      <button
                        key={s.id}
                        disabled={busy}
                        onClick={() => elegirSede(s.id)}
                        className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm disabled:opacity-60 ${activa ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}
                      >
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-slate-100 text-[9px] font-bold uppercase text-slate-500">{s.codigo.slice(0, 2)}</span>
                        <span className="flex-1 truncate">{s.nombre}</span>
                        {activa ? <Check size={15} className="shrink-0 text-brand-600" /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <button
                onClick={salir}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-rose-600 hover:bg-rose-50"
              >
                <LogOut size={16} /> Cerrar sesión
              </button>
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}
