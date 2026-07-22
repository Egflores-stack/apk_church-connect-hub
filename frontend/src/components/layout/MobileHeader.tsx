import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Baby,
  CalendarDays,
  ChevronDown,
  Church,
  ClipboardCheck,
  FileBarChart,
  FolderPlus,
  HandHeart,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Settings,
  ShieldCheck,
  Users,
  Users2,
  X,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { hasPermission } from "@/lib/auth";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { BirthdayBell } from "./BirthdayBell";
import { ChatBell } from "./ChatBell";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NavChild {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
}

interface NavGroup {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  path: string;
  permission?: string;
  children?: NavChild[];
}

const navGroups: NavGroup[] = [
  {
    label: "Inicio",
    icon: LayoutDashboard,
    path: "/",
    permission: "dashboard.view",
  },
  {
    label: "Dashboard",
    icon: Church,
    path: "/dashboard",
    permission: "dashboard.view",
  },
  {
    label: "Ministerio Infantil",
    icon: Baby,
    path: "/ministerio-infantil",
    permission: "dashboard.view",
    children: [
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
    ],
  },
  {
    label: "Servidores",
    icon: Users,
    path: "/servidores",
    children: [
      { path: "/staff", label: "Staff", icon: Users2, permission: "maestros.manage" },
      { path: "/coordinadores", label: "Coordinadores", icon: ShieldCheck, permission: "settings.manage" },
    ],
  },
  {
    label: "Ofrendas y Diezmo",
    icon: HandHeart,
    path: "/ofrendas-diezmo",
    children: [
      { path: "/reportes", label: "Reportes", icon: FileBarChart, permission: "reports.view" },
    ],
  },
];

export function MobileHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const initials = (user?.nombre || user?.email || "AD")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-card shadow-sm lg:bg-background">
      <div className="flex items-center justify-between px-4 py-3 md:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <Church className="h-5 w-5 text-primary lg:hidden" />
          <span className="text-sm font-bold text-foreground lg:hidden">Gestion Ministerial</span>
          <span className="hidden text-sm font-semibold text-muted-foreground lg:block">Gestion Ministerial</span>
        </div>
        <div className="flex items-center gap-2">
          {(hasPermission("dashboard.view") || hasPermission("attendance.manage") || hasPermission("ninos.manage")) && <BirthdayBell />}
          {hasPermission("chats.view") && <ChatBell />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-10 gap-2 px-2 sm:px-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {initials}
                </span>
                <span className="hidden max-w-40 truncate text-sm sm:inline">{user?.nombre || "Admin"}</span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <span className="block truncate text-sm font-medium">{user?.nombre || "Admin"}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">{user?.role || "Administrador"}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="gap-2 text-destructive focus:text-destructive">
                <LogOut className="h-4 w-4" />
                Cerrar sesion
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            onClick={() => setOpen(!open)}
            aria-label={open ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
            className="rounded-md border border-border/50 bg-muted/30 p-2 text-foreground transition-colors hover:bg-muted lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="space-y-1 border-t border-border px-3 pb-3 pt-3 lg:hidden">
          {navGroups
            .filter((group) => !group.permission || hasPermission(group.permission))
            .map((group) => {
              const isGroupActive = location.pathname === group.path;
              return (
                <div key={group.label}>
                  <Link
                    to={group.path}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      isGroupActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <group.icon className="h-4 w-4" />
                    {group.label}
                  </Link>

                  {group.children && (
                    <div className="ml-3 mt-1 space-y-1 border-l border-border pl-3">
                      {group.children
                        .filter((child) => !child.permission || hasPermission(child.permission))
                        .map((child) => {
                          const isChildActive = location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              onClick={() => setOpen(false)}
                              className={cn(
                                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                isChildActive
                                  ? "bg-primary/10 text-primary"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                              )}
                            >
                              <child.icon className="h-4 w-4" />
                              {child.label}
                            </Link>
                          );
                        })}
                    </div>
                  )}
                </div>
              );
            })}
        </nav>
      )}
    </header>
  );
}
