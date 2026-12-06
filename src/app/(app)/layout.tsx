"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { canAccess, homeFor } from "@/lib/nav";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { MonitorErrores } from "@/components/MonitorErrores";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
    } else if (!canAccess(user.rol, pathname)) {
      router.replace(homeFor(user.rol));
    }
  }, [ready, user, pathname, router]);

  if (!ready || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-400">
        Cargando…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <MonitorErrores />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-64">
        <Topbar onMenu={() => setSidebarOpen(true)} />
        {/* key = empresa en sesión: al cambiar de empresa la página se vuelve a montar y recarga sus
            datos. Sin esto seguía mostrando los de la empresa anterior y, al guardar, los escribía
            en la nueva (así se pisaron los Datos del emisor de una empresa con los de otra). */}
        <main key={user.sede?.id ?? ""} className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
