import { useEffect, useMemo, useState } from "react";
import { Baby, Users, ClipboardCheck, Cake, TrendingUp, Calendar, BellRing } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatCard } from "@/components/shared/StatCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { getAppNotifications, getDashboard, getNinos, getMaestros, getUsers } from "@/lib/api";
import type { AppNotification, DashboardSummary, Nino, Maestro, User } from "@/types";

function getMonthFromIsoDate(value?: string) {
  if (!value || typeof value !== "string") {
    return null;
  }

  const parts = value.split("-");
  if (parts.length < 2) {
    return null;
  }

  const month = Number(parts[1]);
  return Number.isNaN(month) ? null : month;
}

function formatBirthdayDate(value?: string) {
  if (!value || typeof value !== "string") {
    return "Fecha no disponible";
  }

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return "Fecha no disponible";
  }

  return date.toLocaleDateString("es-NI");
}

function formatBirthdayShort(dateStr?: string) {
  if (!dateStr) return "Fecha no disponible";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length < 3) return dateStr;
  const months = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const day = Number(parts[2]);
  const monthIndex = Number(parts[1]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return dateStr;
  return `${day} de ${months[monthIndex]}`;
}

function getDaysUntil(dateStr?: string) {
  if (!dateStr) return undefined;
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length < 3) return undefined;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const birthMonth = Number(parts[1]) - 1;
  const birthDay = Number(parts[2]);

  const nextBirthday = new Date(today.getFullYear(), birthMonth, birthDay);
  if (nextBirthday < today) {
    nextBirthday.setFullYear(today.getFullYear() + 1);
  }

  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((nextBirthday.getTime() - today.getTime()) / oneDay);
}

interface BirthdayListItem {
  id: number;
  nombre: string;
  dateStr: string;
  detail: string | null;
  daysUntil: number;
}

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [birthdayFilter, setBirthdayFilter] = useState<"mes" | "semana">("mes");
  const [birthdayTab, setBirthdayTab] = useState<"ninos" | "maestros" | "staff">("ninos");

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      try {
        const [dashboardData, ninosData, maestrosData, usersData, notificationsData] = await Promise.all([
          getDashboard(),
          getNinos({ estado: "activo" }),
          getMaestros(),
          getUsers(),
          getAppNotifications(4),
        ]);
        if (!mounted) {
          return;
        }

        setDashboard(dashboardData);
        setNinos(ninosData);
        setMaestros(maestrosData);
        setUsers(usersData);
        setNotifications(notificationsData);
        setError("");
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el dashboard.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    setLoading(true);
    loadData();
    const intervalId = window.setInterval(loadData, 10000);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const ninosList = Array.isArray(ninos) ? ninos : [];
  const maestrosList = Array.isArray(maestros) ? maestros : [];
  const usersList = Array.isArray(users) ? users : [];
  const notificationsList = Array.isArray(notifications) ? notifications : [];

  // Filter and format birthdays list
  const displayList = useMemo(() => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;

    let items: BirthdayListItem[] = [];

    if (birthdayTab === "ninos") {
      items = ninosList.map((n) => ({
        id: n.id,
        nombre: n.nombre,
        dateStr: n.fechaNacimiento,
        detail: n.grupo ? `Aula ${n.grupo}` : "Sin aula",
        daysUntil: getDaysUntil(n.fechaNacimiento) ?? 999,
      }));
    } else if (birthdayTab === "maestros") {
      items = maestrosList.map((m) => ({
        id: m.id,
        nombre: m.nombre,
        dateStr: m.fechaCumpleanos,
        detail: m.grupo ? `Maestro ${m.grupo}` : "Maestro",
        daysUntil: getDaysUntil(m.fechaCumpleanos) ?? 999,
      }));
    } else {
      // Staff / Users
      items = usersList
        .filter((u) => u.fechaCumpleanos)
        .map((u) => ({
          id: u.id,
          nombre: u.nombre,
          dateStr: u.fechaCumpleanos!,
          detail: u.role ? `Rol: ${u.role}` : "Staff",
          daysUntil: getDaysUntil(u.fechaCumpleanos) ?? 999,
        }));
    }

    // Apply Filter (mes vs semana)
    return items
      .filter((item) => {
        if (birthdayFilter === "mes") {
          const month = getMonthFromIsoDate(item.dateStr);
          return month === currentMonth;
        } else {
          // week (next 7 days)
          return item.daysUntil >= 0 && item.daysUntil < 7;
        }
      })
      .sort((a, b) => {
        // Sort by birth day/month ascending (ignoring year)
        const partsA = a.dateStr.slice(0, 10).split("-");
        const partsB = b.dateStr.slice(0, 10).split("-");
        const mA = Number(partsA[1]) || 0;
        const dA = Number(partsA[2]) || 0;
        const mB = Number(partsB[1]) || 0;
        const dB = Number(partsB[2]) || 0;

        if (mA !== mB) {
          return mA - mB;
        }
        return dA - dB;
      });
  }, [birthdayTab, birthdayFilter, ninosList, maestrosList, usersList]);

  // Overall birthday highlights in system
  const birthdayHighlights = notificationsList.filter((notification) => notification.type === "birthday");

  // Cumpleanos del mes counter for children stats
  const cumplesMesNinos = ninosList.filter((nino) => {
    const month = getMonthFromIsoDate(nino.fechaNacimiento);
    return month === (new Date().getMonth() + 1);
  });

  return (
    <AppLayout>
      <PageHeader title="Dashboard" description="Resumen general del ministerio" />

      {error && <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

      {birthdayHighlights.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-orange-50 p-5 shadow-sm animate-fade-in">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <BellRing className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-amber-900">Recordatorios de cumpleaños</p>
                  <p className="text-xs text-amber-700">La app los recalcula automáticamente todos los días.</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {birthdayHighlights.length === 1
                  ? "Tienes 1 cumpleaños próximo para revisar."
                  : `Tienes ${birthdayHighlights.length} cumpleaños próximos para revisar.`}
              </p>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-2">
              {birthdayHighlights.map((notification) => (
                <div key={notification.id} className="rounded-xl border border-amber-200/70 bg-white/80 px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">{notification.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{notification.message}</p>
                  <p className="mt-2 text-xs font-medium text-amber-700">
                    Fecha: {formatBirthdayDate(notification.birthdayDate)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 mb-8 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Niños Activos" value={dashboard?.totalNinosActivos ?? 0} subtitle={loading ? "Cargando..." : "Inscritos este periodo"} icon={Baby} variant="primary" />
        <StatCard
          title="Maestros Hoy"
          value={`${dashboard?.maestrosPresentesHoy ?? 0}/${dashboard?.totalMaestrosActivos ?? 0}`}
          subtitle={loading ? "Cargando..." : "Presentes en el grupo"}
          icon={Users}
          variant="success"
        />
        <StatCard
          title="Asistencia Hoy"
          value={`${dashboard?.presentesHoy ?? 0}/${dashboard?.asistenciasRegistradasHoy ?? 0}`}
          subtitle={loading ? "Cargando..." : "Registros del dia"}
          icon={ClipboardCheck}
          variant="warning"
        />
        <StatCard title="Niños Cumpleañeros" value={cumplesMesNinos.length} subtitle={`En ${new Date().toLocaleDateString("es", { month: "long" })}`} icon={Cake} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Asistencia Reciente</h3>
          </div>
          <div className="space-y-3">
            {(dashboard?.recientes ?? []).map((registro) => (
              <div key={registro.id} className="flex items-center justify-between border-b border-border/50 py-3 last:border-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{registro.fecha}</p>
                    <p className="text-xs text-muted-foreground">
                      {registro.ninoNombre} - {registro.turno === "grupo-a" ? "Grupo A" : registro.turno === "grupo-b" ? "Grupo B" : registro.turno === "grupo-c" ? "Grupo C" : registro.turno === "grupo-d" ? "Grupo D" : registro.turno}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-foreground">{registro.presente ? "Presente" : "Ausente"}</p>
                  <p className="text-xs text-muted-foreground">{registro.maestroNombre || "Sin maestro asignado"}</p>
                </div>
              </div>
            ))}
            {!loading && (dashboard?.recientes?.length ?? 0) === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">Aun no hay registros recientes.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <Cake className="h-4 w-4 text-secondary" />
            <h3 className="font-semibold text-foreground">Cumpleaños del Ministerio</h3>
          </div>

          <div className="mb-4 flex items-center justify-between">
            <div className="flex gap-1.5">
              <Button
                variant={birthdayTab === "ninos" ? "default" : "outline"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setBirthdayTab("ninos")}
              >
                Niños
              </Button>
              <Button
                variant={birthdayTab === "maestros" ? "default" : "outline"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setBirthdayTab("maestros")}
              >
                Maestros
              </Button>
              <Button
                variant={birthdayTab === "staff" ? "default" : "outline"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setBirthdayTab("staff")}
              >
                Staff
              </Button>
            </div>
            <div className="flex gap-0.5 rounded-lg border p-0.5 bg-muted">
              <Button
                variant={birthdayFilter === "mes" ? "secondary" : "ghost"}
                size="sm"
                className="h-6 px-2 text-[10px] font-semibold"
                onClick={() => setBirthdayFilter("mes")}
              >
                Mes
              </Button>
              <Button
                variant={birthdayFilter === "semana" ? "secondary" : "ghost"}
                size="sm"
                className="h-6 px-2 text-[10px] font-semibold"
                onClick={() => setBirthdayFilter("semana")}
              >
                Semana
              </Button>
            </div>
          </div>

          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {displayList.length > 0 ? (
              displayList.map((item) => (
                <div key={`${birthdayTab}-${item.id}`} className="flex items-center justify-between py-2 border-b border-border/30 last:border-0">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/10 text-secondary">
                      <span className="text-xs font-bold">{item.nombre.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{item.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.detail ? `${item.detail} • ` : ""}
                        {formatBirthdayShort(item.dateStr)}
                      </p>
                    </div>
                  </div>
                  {item.daysUntil !== undefined && (
                    <span className="text-[10px] font-semibold text-muted-foreground px-2 py-0.5 rounded bg-muted">
                      {item.daysUntil === 0 ? "¡Hoy!" : `En ${item.daysUntil} d`}
                    </span>
                  )}
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay cumpleaños en este periodo.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-foreground">Conteo General por Aula</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(dashboard?.asistenciaPorGrupo ?? []).map((item) => (
            <div key={item.grupo} className="rounded-lg border border-border/50 bg-muted/20 px-4 py-3">
              <p className="text-sm font-semibold text-foreground">Aula {item.grupo} años</p>
              <p className="text-xs text-muted-foreground">
                Presentes hoy: <strong className="text-foreground">{item.presentes}/{item.total}</strong>
              </p>
            </div>
          ))}
          {!loading && (dashboard?.asistenciaPorGrupo?.length ?? 0) === 0 && (
            <p className="text-sm text-muted-foreground">Todavia no hay asistencia registrada hoy por aula.</p>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
