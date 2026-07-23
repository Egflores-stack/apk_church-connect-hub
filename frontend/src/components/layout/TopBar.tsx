import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Baby,
  ChevronDown,
  HandHeart,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from "lucide-react";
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

const MODULE_PARENTS: Record<string, string> = {
  "/ministerio-infantil": "/",
  "/servidores": "/",
  "/ofrendas-diezmo": "/",
  "/ingreso-datos": "/ministerio-infantil",
  "/usuarios": "/ministerio-infantil",
  "/maestros": "/ministerio-infantil",
  "/staff": "/ministerio-infantil",
  "/ninos": "/ministerio-infantil",
  "/asistencia": "/ministerio-infantil",
  "/eventos": "/ministerio-infantil",
  "/asistente-ia": "/ministerio-infantil",
  "/walkie-talkie": "/ministerio-infantil",
  "/reportes": "/ministerio-infantil",
  "/coordinadores": "/ministerio-infantil",
  "/parametrizacion": "/ministerio-infantil",
};

const MODULE_LABELS: Record<string, string> = {
  "/": "Inicio",
  "/ministerio-infantil": "Ministerio Infantil",
  "/servidores": "Servidores",
  "/ofrendas-diezmo": "Ofrendas y Diezmo",
};

const MOBILE_LINKS = [
  { path: "/", label: "Inicio", icon: LayoutDashboard, permission: "dashboard.view" },
  { path: "/ministerio-infantil", label: "Ministerio Infantil", icon: Baby, permission: "dashboard.view" },
  { path: "/servidores", label: "Servidores", icon: Users },
  { path: "/ofrendas-diezmo", label: "Ofrendas y Diezmo", icon: HandHeart },
];

function getBackTarget(pathname: string, state: unknown): { path: string; label: string } | null {
  if (pathname === "/") return null;

  const from = (state as { from?: string })?.from;
  if (from && MODULE_PARENTS[from] !== undefined) {
    const label = MODULE_LABELS[from] || from;
    return { path: from, label };
  }

  const parent = MODULE_PARENTS[pathname];
  if (parent !== undefined) {
    const label = MODULE_LABELS[parent] || parent;
    return { path: parent, label };
  }

  if (pathname.startsWith("/eventos/")) {
    return { path: "/eventos", label: "Eventos" };
  }

  return { path: "/", label: "Inicio" };
}

export function TopBar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const initials = (user?.nombre || user?.email || "AD")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const backTarget = getBackTarget(location.pathname, location.state);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 border-b border-border bg-card shadow-sm">
      <div className="flex h-full items-center justify-between px-4 md:px-6 lg:px-8">
        <div className="flex items-center gap-2 min-w-0">
          {backTarget && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(backTarget.path)}
              className="gap-1 text-muted-foreground hover:text-foreground shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline text-xs">{backTarget.label}</span>
            </Button>
          )}
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 text-foreground hover:text-primary transition-colors shrink-0"
          >
            <span className="text-sm font-bold font-display tracking-wide">LIDERA</span>
          </Link>
          {location.pathname !== "/" && (
            <span className="hidden sm:inline text-xs text-muted-foreground ml-2 truncate">
              / {MODULE_LABELS[location.pathname] || location.pathname.replace("/", "").replace(/-/g, " ")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {(hasPermission("dashboard.view") || hasPermission("attendance.manage") || hasPermission("ninos.manage")) && <BirthdayBell />}
          {hasPermission("chats.view") && <ChatBell />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-9 gap-2 px-2 sm:px-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {initials}
                </span>
                <span className="hidden max-w-32 truncate text-sm sm:inline">{user?.nombre || "Admin"}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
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
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Cerrar menú" : "Abrir menú"}
            className="rounded-md border border-border/50 bg-muted/30 p-2 text-foreground transition-colors hover:bg-muted lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-border bg-card px-3 pb-3 pt-3 lg:hidden shadow-lg">
          {MOBILE_LINKS
            .filter((link) => !link.permission || hasPermission(link.permission))
            .map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  location.pathname === link.path
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <link.icon className="h-4 w-4" />
                {link.label}
              </Link>
            ))}
        </nav>
      )}
    </header>
  );
}
