import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Baby, Users, ClipboardCheck, Cake, BellRing } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatCard } from "@/components/shared/StatCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { getAppNotifications, getAdvancedReport, getDashboard, getNinos, getMaestros, getStaff } from "@/lib/api";
import { hasPermission } from "@/lib/auth";
import type { AdvancedReportResponse, AppNotification, DashboardSummary, Nino, Maestro, StaffMember } from "@/types";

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

function formatDateLong(dateStr: string) {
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
  const year = parts[0];
  if (monthIndex < 0 || monthIndex > 11) return dateStr;
  return `${day} de ${months[monthIndex]} ${year}`;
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
  fotoUrl?: string;
  dateStr: string;
  detail: string | null;
  daysUntil: number;
}

export default function DashboardPage() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!hasPermission("dashboard.view")) {
      navigate("/asistencia", { replace: true });
    }
  }, [navigate]);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [report, setReport] = useState<AdvancedReportResponse | null>(null);
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [birthdayFilter, setBirthdayFilter] = useState<"mes" | "semana">("mes");
  const [birthdayTab, setBirthdayTab] = useState<"ninos" | "maestros" | "staff">("ninos");

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      try {
        const currentMonth = new Date().toISOString().slice(0, 7);
        const [dashboardData, reportData, ninosData, maestrosData, staffData, notificationsData] = await Promise.all([
          getDashboard(),
          getAdvancedReport(currentMonth),
          getNinos({ estado: "activo" }),
          getMaestros(),
          getStaff(),
          getAppNotifications(4),
        ]);
        if (!mounted) {
          return;
        }

        setDashboard(dashboardData);
        setReport(reportData);
        setNinos(ninosData);
        setMaestros(maestrosData);
        setStaffMembers(staffData);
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
  const staffList = Array.isArray(staffMembers) ? staffMembers : [];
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
        fotoUrl: n.fotoUrl,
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
      items = staffList
        .filter((s) => s.fechaCumpleanos)
        .map((s) => ({
          id: s.id,
          nombre: s.nombre,
          dateStr: s.fechaCumpleanos!,
          detail: s.cargo ? `${s.cargo}` : "Staff",
          daysUntil: getDaysUntil(s.fechaCumpleanos) ?? 999,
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
  }, [birthdayTab, birthdayFilter, ninosList, maestrosList, staffList]);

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

      <div className="grid grid-cols-1 gap-6 mb-8 lg:grid-cols-2">
        {/* Métricas de Alumnos */}
        <div className="rounded-2xl border border-border/50 bg-card p-6 shadow-sm flex flex-col hover:shadow-md transition-shadow">
          <div className="mb-5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Baby className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Resumen de Alumnos</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="rounded-xl border border-border/40 bg-muted/20 p-4">
              <p className="text-sm text-muted-foreground">Registros del mes</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{report?.summary.totalRegistros ?? 0}</p>
            </div>
            <div className="rounded-xl border border-border/40 bg-muted/20 p-4">
              <p className="text-sm text-muted-foreground">Presentes (mes)</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{report?.summary.totalPresentes ?? 0}</p>
            </div>
          </div>

          <div className="space-y-6 flex-1">
            {/* Proporción de Género */}
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-medium text-foreground">Proporción por Género</span>
                <span className="text-sm text-muted-foreground font-medium">{report?.summary.totalNinosActivos ?? 0} total</span>
              </div>
              <div className="h-2.5 w-full bg-pink-100 rounded-full overflow-hidden flex">
                <div 
                  className="h-full bg-blue-500" 
                  style={{ width: `${((report?.summary.totalNinosM || 0) / (report?.summary.totalNinosActivos || 1)) * 100}%` }}
                  title={`Niños varones: ${report?.summary.totalNinosM || 0}`}
                />
                <div 
                  className="h-full bg-pink-400"
                  style={{ width: `${((report?.summary.totalNinosH || 0) / (report?.summary.totalNinosActivos || 1)) * 100}%` }}
                  title={`Niñas: ${report?.summary.totalNinosH || 0}`}
                />
              </div>
              <div className="flex justify-between mt-2 text-xs font-medium text-muted-foreground">
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>Varones ({report?.summary.totalNinosM ?? 0})</div>
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-pink-400"></div>Niñas ({report?.summary.totalNinosH ?? 0})</div>
              </div>
            </div>

            {/* Asistencia General */}
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-medium text-foreground">Asistencia General</span>
                <span className="text-sm font-bold text-primary">{report?.summary.porcentajeGeneral ?? 0}%</span>
              </div>
              <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-500 ease-out" 
                  style={{ width: `${report?.summary.porcentajeGeneral ?? 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Métricas de Personal */}
        <div className="rounded-2xl border border-border/50 bg-card p-6 shadow-sm flex flex-col hover:shadow-md transition-shadow">
          <div className="mb-5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-success/10 text-success">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Resumen de Personal</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="rounded-xl bg-success/5 border border-success/10 p-4">
              <p className="text-sm text-muted-foreground">Total Maestros</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{report?.summary.totalMaestrosActivos ?? 0}</p>
            </div>
            <div className="rounded-xl bg-success/5 border border-success/10 p-4">
              <p className="text-sm text-muted-foreground">Staff Activo</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{staffList.length}</p>
            </div>
          </div>

          <div className="space-y-6 flex-1">
             {/* Proporción Maestros */}
             <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-medium text-foreground">Maestros por Género</span>
              </div>
              <div className="h-2.5 w-full bg-pink-100 rounded-full overflow-hidden flex">
                <div 
                  className="h-full bg-blue-500" 
                  style={{ width: `${((report?.summary.totalMaestrosM || 0) / (report?.summary.totalMaestrosActivos || 1)) * 100}%` }}
                />
                <div 
                  className="h-full bg-pink-400"
                  style={{ width: `${((report?.summary.totalMaestrosH || 0) / (report?.summary.totalMaestrosActivos || 1)) * 100}%` }}
                />
              </div>
              <div className="flex justify-between mt-2 text-xs font-medium text-muted-foreground">
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>Varones ({report?.summary.totalMaestrosM ?? 0})</div>
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-pink-400"></div>Mujeres ({report?.summary.totalMaestrosH ?? 0})</div>
              </div>
            </div>

             {/* Personal Presente */}
            <div>
              <div className="flex justify-between mb-2">
                <span className="text-sm font-medium text-foreground">Staff Presente (mes)</span>
                <span className="text-sm font-bold text-success">{report?.summary.totalStaffPresentes ?? 0}</span>
              </div>
              <div className="h-2.5 w-full bg-success/20 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-success transition-all duration-500 ease-out" 
                  style={{ width: '100%' }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Registros de asistencia del personal de apoyo</p>
            </div>
          </div>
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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 max-h-[520px] overflow-y-auto pr-1">
          {displayList.length > 0 ? (
            displayList.map((item) => (
              <div key={`${birthdayTab}-${item.id}`} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-secondary overflow-hidden">
                    {item.fotoUrl ? (
                      <img src={item.fotoUrl} alt={item.nombre} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-sm font-bold">{item.nombre.charAt(0)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{item.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.detail ? `${item.detail} • ` : ""}
                      {formatBirthdayShort(item.dateStr)}
                    </p>
                  </div>
                </div>
                {item.daysUntil !== undefined && (
                  <span className="ml-2 shrink-0 text-xs font-semibold text-muted-foreground px-2 py-1 rounded bg-muted">
                    {item.daysUntil === 0 ? "¡Hoy!" : `En ${item.daysUntil} d`}
                  </span>
                )}
              </div>
            ))
          ) : (
            <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No hay cumpleaños en este periodo.</p>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-foreground">Niños por Aula (Registrados)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs font-medium uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Aula</th>
                <th className="px-4 py-3">Niños (Varones)</th>
                <th className="px-4 py-3">Niñas</th>
                <th className="px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {(dashboard?.ninosPorAula ?? []).map((item) => (
                <tr key={item.grupo} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium text-foreground">Aula {item.grupo}</td>
                  <td className="px-4 py-3 text-muted-foreground">{item.ninos}</td>
                  <td className="px-4 py-3 text-muted-foreground">{item.ninas}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{item.total}</td>
                </tr>
              ))}
              <tr className="bg-muted/20 font-bold">
                <td className="px-4 py-3">Total General</td>
                <td className="px-4 py-3">
                  {(dashboard?.ninosPorAula ?? []).reduce((acc, item) => acc + item.ninos, 0)}
                </td>
                <td className="px-4 py-3">
                  {(dashboard?.ninosPorAula ?? []).reduce((acc, item) => acc + item.ninas, 0)}
                </td>
                <td className="px-4 py-3 text-primary">
                  {(dashboard?.ninosPorAula ?? []).reduce((acc, item) => acc + item.total, 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-success" />
            <h3 className="font-semibold text-foreground">Asistencia del Último Servicio por Aula</h3>
          </div>
          {dashboard?.ultimoServicio && (
            <p className="text-xs font-medium text-muted-foreground">
              {dashboard.ultimoServicio.servicioNombre} — {formatDateLong(dashboard.ultimoServicio.fecha)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(dashboard?.ultimoServicio?.stats ?? []).map((stat) => {
            const totalRegistradosAula = dashboard?.ninosPorAula.find(n => n.grupo === stat.grupo)?.total || 0;
            const porcentaje = totalRegistradosAula > 0 ? Math.round((stat.totalPresentes / totalRegistradosAula) * 100) : 0;

            return (
              <div key={stat.grupo} className="rounded-lg border border-border/50 bg-muted/20 p-4">
                <p className="mb-2 text-sm font-semibold text-foreground">Aula {stat.grupo}</p>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Niños presentes:</span>
                    <span className="font-medium text-foreground">{stat.ninosPresentes}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Niñas presentes:</span>
                    <span className="font-medium text-foreground">{stat.ninasPresentes}</span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-border/50 flex justify-between text-xs font-bold">
                    <span className="text-foreground">Total {stat.totalPresentes} de {totalRegistradosAula}</span>
                    <span className="text-primary">{porcentaje}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {dashboard?.ultimoServicio && (
          <div className="mt-4 rounded-lg bg-primary/5 p-3 text-center">
            <p className="text-sm font-bold text-primary">
              Total del servicio: {dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.totalPresentes, 0)} presentes de {dashboard.ninosPorAula.reduce((acc, n) => acc + n.total, 0)} registrados ({Math.round((dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.totalPresentes, 0) / dashboard.ninosPorAula.reduce((acc, n) => acc + n.total, 0)) * 100)}%)
            </p>
          </div>
        )}

        {!loading && !dashboard?.ultimoServicio && (
          <p className="text-sm text-muted-foreground py-4 text-center">No hay registros de asistencia recientes.</p>
        )}
      </div>

      <div className="mt-6 rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-foreground">Asistencia de Hoy por Aula</h3>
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
