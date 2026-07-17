import { Link, useLocation } from "react-router-dom";
import {
  Baby,
  Church,
  CalendarDays,
  ClipboardCheck,
  FileBarChart,
  FolderPlus,
  LayoutDashboard,
  Radio,
  Settings,
  ShieldCheck,
  Users,
  Users2,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { hasPermission } from "@/lib/auth";

const navItems = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard.view" },
  { path: "/ingreso-datos", label: "Ingreso de Datos", icon: FolderPlus, permission: "ninos.manage" },
  { path: "/usuarios", label: "Usuarios", icon: ShieldCheck, permission: "users.manage" },
  { path: "/maestros", label: "Maestros", icon: Users, permission: "maestros.manage" },
  { path: "/staff", label: "Staff", icon: Users2, permission: "maestros.manage" },
  { path: "/ninos", label: "Ninos", icon: Baby, permission: "ninos.manage" },
  { path: "/asistencia", label: "Asistencia", icon: ClipboardCheck, permission: "attendance.manage" },
  { path: "/eventos", label: "Eventos", icon: CalendarDays, permission: "eventos.manage" },
  { path: "/asistente-ia", label: "Asistente", icon: Sparkles, permission: "users.manage" },
  { path: "/walkie-talkie", label: "Chat por Aula", icon: Radio, permission: "chats.view" },
  { path: "/reportes", label: "Reportes", icon: FileBarChart, permission: "reports.view" },
  { path: "/coordinadores", label: "Coordinadores", icon: Users, permission: "settings.manage" },
  { path: "/parametrizacion", label: "Parametrizacion", icon: Settings, permission: "settings.manage" },
];

export function AppSidebar() {
  const location = useLocation();

  return (
    <aside className="hidden min-h-screen w-64 flex-col border-r border-sidebar-border sidebar-gradient lg:flex">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-6 py-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-primary">
          <Church className="h-5 w-5 text-sidebar-primary-foreground" />
        </div>
        <div>
          <h1 className="text-sm font-bold tracking-wide text-sidebar-foreground">Gestion</h1>
          <p className="text-xs text-sidebar-muted">Ministerial</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.filter((item) => !item.permission || hasPermission(item.permission)).map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
              )}
            >
              <item.icon className={cn("h-4.5 w-4.5", isActive && "text-sidebar-primary")} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
