import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Baby, Users, ClipboardCheck, Cake, BellRing, CalendarIcon } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getAppNotifications, getAdvancedReport, getDashboard, getUpcomingBirthdays, getServicios } from "@/lib/api";
import { hasPermission } from "@/lib/auth";
import type { AdvancedReportResponse, AppNotification, DashboardSummary, UpcomingBirthday, Servicio } from "@/types";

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
  const [upcomingBirthdays, setUpcomingBirthdays] = useState<UpcomingBirthday[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [birthdayFilter, setBirthdayFilter] = useState<"mes" | "semana">("mes");
  const [birthdayTab, setBirthdayTab] = useState<"ninos" | "maestros" | "staff">("ninos");

  const [selectedFecha, setSelectedFecha] = useState<string>("");
  const [selectedServicioId, setSelectedServicioId] = useState<string>("auto");
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    async function loadServicios() {
      try {
        const data = await getServicios({ estado: "activo" });
        setServicios(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Error loading servicios", err);
      }
    }
    loadServicios();
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      try {
        const currentMonth = new Date().toISOString().slice(0, 7);
        const dashboardFilters = {
          fecha: selectedFecha || undefined,
          servicioId: selectedServicioId !== "auto" ? selectedServicioId : undefined,
        };

        const [dashboardData, reportData, birthdaysData, notificationsData] = await Promise.all([
          getDashboard(dashboardFilters),
          getAdvancedReport(currentMonth),
          getUpcomingBirthdays(30),
          getAppNotifications(4),
        ]);
        if (!mounted) {
          return;
        }

        setDashboard(dashboardData);
        setReport(reportData);
        setUpcomingBirthdays(birthdaysData);
        setNotifications(notificationsData);

        // Update local state if dashboard returned "auto" results
        if (dashboardData.ultimoServicio && selectedServicioId === "auto") {
          // We don't want to force set the select values to specific IDs if "auto" is selected
          // because it would prevent the user from seeing "Auto" in the dropdown.
          // But we could show what's actually being displayed in the header.
        }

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
    const intervalId = window.setInterval(loadData, 30000); // 30 seconds interval for dashboard

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [selectedFecha, selectedServicioId]);

  const notificationsList = Array.isArray(notifications) ? notifications : [];
  const birthdaysList = Array.isArray(upcomingBirthdays) ? upcomingBirthdays : [];

  // Filter and format birthdays list
  const displayList = useMemo(() => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;

    let items: BirthdayListItem[] = [];

    if (birthdayTab === "ninos") {
      items = birthdaysList
        .filter(b => b.entityType === "nino")
        .map((b) => ({
          id: b.entityId,
          nombre: b.nombre,
          dateStr: b.fechaCumpleanos,
          detail: b.grupo ? `Aula ${b.grupo}` : "Sin aula",
          daysUntil: b.daysUntil,
        }));
    } else if (birthdayTab === "maestros") {
      items = birthdaysList
        .filter(b => b.entityType === "maestro")
        .map((b) => ({
          id: b.entityId,
          nombre: b.nombre,
          dateStr: b.fechaCumpleanos,
          detail: b.grupo ? `Maestro ${b.grupo}` : "Maestro",
          daysUntil: b.daysUntil,
        }));
    } else {
      items = birthdaysList
        .filter(b => b.entityType === "staff")
        .map((b) => ({
          id: b.entityId,
          nombre: b.nombre,
          dateStr: b.fechaCumpleanos,
          detail: b.grupo ? `${b.grupo}` : "Staff",
          daysUntil: b.daysUntil,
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
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [birthdayTab, birthdayFilter, birthdaysList]);

  // Overall birthday highlights in system
  const birthdayHighlights = notificationsList.filter((notification) => notification.type === "birthday");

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

      <div className="mt-8 rounded-2xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              <h3 className="text-xl font-bold text-foreground">Resumen por Servicio</h3>
            </div>
            {dashboard?.ultimoServicio ? (
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{dashboard.ultimoServicio.servicioNombre}</span> — {formatDateLong(dashboard.ultimoServicio.fecha)}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Esperando datos del servicio...</p>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Fecha</Label>
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "w-[160px] justify-start text-left font-normal h-9",
                      !selectedFecha && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedFecha ? format(new Date(selectedFecha + "T12:00:00"), "PP", { locale: es }) : "Auto (Hoy)"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={selectedFecha ? new Date(selectedFecha + "T12:00:00") : undefined}
                    onSelect={(date) => {
                      if (date) {
                        setSelectedFecha(date.toISOString().split("T")[0]);
                      } else {
                        setSelectedFecha("");
                      }
                      setCalendarOpen(false);
                    }}
                    initialFocus
                  />
                  <div className="p-2 border-t">
                    <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => { setSelectedFecha(""); setCalendarOpen(false); }}>
                      Limpiar (Auto)
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Servicio</Label>
              <Select value={selectedServicioId} onValueChange={setSelectedServicioId}>
                <SelectTrigger className="w-[180px] h-9 text-sm">
                  <SelectValue placeholder="Servicio" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (Último)</SelectItem>
                  {servicios.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {dashboard?.ultimoServicio ? (
          <div className="space-y-8">
            {/* Tarjeta de Total General del Servicio */}
            {dashboard.ultimoServicio.totalGeneralServicio && (
              <div className="rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-background to-success/5 p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="bg-primary/10 p-2 rounded-lg">
                    <ClipboardCheck className="h-6 w-6 text-primary" />
                  </div>
                  <h4 className="text-lg font-bold text-foreground">TOTAL GENERAL DEL SERVICIO</h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {/* Niños */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Baby className="h-5 w-5 text-primary" />
                      <span className="font-bold text-muted-foreground uppercase tracking-wider text-sm">👶 Niños</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
                        <span className="text-sm">Varones:</span>
                        <span className="font-bold">{dashboard.ultimoServicio.totalGeneralServicio.ninos.varones}</span>
                      </div>
                      <div className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
                        <span className="text-sm">Mujeres:</span>
                        <span className="font-bold">{dashboard.ultimoServicio.totalGeneralServicio.ninos.mujeres}</span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-3 rounded-xl bg-primary/10 border-2 border-primary/20 mt-1">
                        <span className="font-bold text-primary">Total:</span>
                        <span className="text-xl font-black text-primary">{dashboard.ultimoServicio.totalGeneralServicio.ninos.total}</span>
                      </div>
                    </div>
                  </div>

                  {/* Personal */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-success" />
                      <span className="font-bold text-muted-foreground uppercase tracking-wider text-sm">👥 Personal (Adultos)</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
                        <span className="text-sm">Varones:</span>
                        <span className="font-bold">{dashboard.ultimoServicio.totalGeneralServicio.adultos.varones}</span>
                      </div>
                      <div className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
                        <span className="text-sm">Mujeres:</span>
                        <span className="font-bold">{dashboard.ultimoServicio.totalGeneralServicio.adultos.mujeres}</span>
                      </div>
                      <div className="flex justify-between items-center px-4 py-3 rounded-xl bg-success/10 border-2 border-success/20 mt-1">
                        <span className="font-bold text-success">Total:</span>
                        <span className="text-xl font-black text-success">{dashboard.ultimoServicio.totalGeneralServicio.adultos.total}</span>
                      </div>
                    </div>
                  </div>

                  {/* Gran Total */}
                  <div className="flex flex-col justify-center items-center p-6 rounded-2xl bg-foreground text-background shadow-xl border-4 border-primary/30">
                    <span className="text-xs font-black uppercase tracking-widest opacity-80 mb-2">🏆 Gran Total</span>
                    <span className="text-6xl font-black mb-1">{dashboard.ultimoServicio.totalGeneralServicio.granTotal}</span>
                    <span className="text-sm font-bold opacity-90 uppercase">Personas</span>
                  </div>
                </div>
              </div>
            )}

            {/* Sección Personal Presente */}
            <div>
              <h4 className="text-md font-semibold text-foreground mb-4 flex items-center gap-2">
                <Users className="h-4 w-4 text-success" /> Personal Presente
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Maestros Varones</p>
                  <p className="mt-1 text-2xl font-bold text-foreground">{dashboard.ultimoServicio.personal?.maestros.varones}</p>
                </div>
                <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Maestras Mujeres</p>
                  <p className="mt-1 text-2xl font-bold text-foreground">{dashboard.ultimoServicio.personal?.maestros.mujeres}</p>
                </div>
                <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Staff Varones</p>
                  <p className="mt-1 text-2xl font-bold text-foreground">{dashboard.ultimoServicio.personal?.staff.varones}</p>
                </div>
                <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Staff Mujeres</p>
                  <p className="mt-1 text-2xl font-bold text-foreground">{dashboard.ultimoServicio.personal?.staff.mujeres}</p>
                </div>
                <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Supervisores</p>
                  <p className="mt-1 text-2xl font-bold text-foreground">{dashboard.ultimoServicio.personal?.supervisores.total}</p>
                </div>
                {((dashboard.ultimoServicio.personal?.maestros.sinEspecificar || 0) > 0 ||
                  (dashboard.ultimoServicio.personal?.staff.sinEspecificar || 0) > 0 ||
                  (dashboard.ultimoServicio.personal?.supervisores.sinEspecificar || 0) > 0) && (
                  <div className="rounded-xl border border-border/40 bg-muted/5 p-4">
                    <p className="text-xs font-medium text-muted-foreground uppercase">Género no especif.</p>
                    <p className="mt-1 text-2xl font-bold text-foreground">
                      {(dashboard.ultimoServicio.personal?.maestros.sinEspecificar || 0) +
                       (dashboard.ultimoServicio.personal?.staff.sinEspecificar || 0) +
                       (dashboard.ultimoServicio.personal?.supervisores.sinEspecificar || 0)}
                    </p>
                  </div>
                )}
                <div className="rounded-xl bg-success/10 border border-success/20 p-4">
                  <p className="text-xs font-bold text-success uppercase">Total Personal</p>
                  <p className="mt-1 text-2xl font-bold text-success">
                    {(dashboard.ultimoServicio.personal?.maestros.total || 0) +
                     (dashboard.ultimoServicio.personal?.staff.total || 0) +
                     (dashboard.ultimoServicio.personal?.supervisores.total || 0)}
                  </p>
                </div>
              </div>
            </div>

            {/* Sección Niños Presentes por Aula */}
            <div>
              <h4 className="text-md font-semibold text-foreground mb-4 flex items-center gap-2">
                <Baby className="h-4 w-4 text-primary" /> Niños Presentes por Aula
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {dashboard.ultimoServicio.stats.map((stat) => (
                  <div key={stat.grupo} className="rounded-xl border border-border/40 bg-muted/10 p-5 hover:bg-muted/30 transition-colors">
                    <div className="flex justify-between items-center mb-3">
                      <p className="font-bold text-foreground">Aula {stat.grupo}</p>
                    </div>

                    <p className="text-3xl font-bold text-foreground mb-1">{stat.totalPresentes}</p>
                    <p className="text-xs font-medium text-muted-foreground mb-4">niños presentes</p>

                    <div className="space-y-2 border-t pt-3">
                      <div className="flex justify-between items-center text-sm">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <div className="w-2 h-2 rounded-full bg-blue-500"></div> Varones
                        </span>
                        <span className="font-semibold">{stat.ninosPresentes}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <div className="w-2 h-2 rounded-full bg-pink-400"></div> Mujeres
                        </span>
                        <span className="font-semibold">{stat.ninasPresentes}</span>
                      </div>
                      {(stat.sinEspecificarPresentes || 0) > 0 && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Sin especificar</span>
                          <span className="font-semibold">{stat.sinEspecificarPresentes}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Total General Niños */}
                <div className="rounded-xl bg-primary/5 border border-primary/20 p-5">
                  <p className="font-bold text-primary mb-3">Total General</p>
                  <p className="text-3xl font-bold text-foreground mb-1">
                    {dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.totalPresentes, 0)}
                  </p>
                  <p className="text-xs font-medium text-muted-foreground mb-4">gran total</p>
                  <div className="space-y-2 border-t border-primary/10 pt-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Varones</span>
                      <span className="font-semibold text-blue-600">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.ninosPresentes, 0)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Mujeres</span>
                      <span className="font-semibold text-pink-500">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.ninasPresentes, 0)}</span>
                    </div>
                    {dashboard.ultimoServicio.stats.reduce((acc, s) => acc + (s.sinEspecificarPresentes || 0), 0) > 0 && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Sin especificar</span>
                        <span className="font-semibold">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + (s.sinEspecificarPresentes || 0), 0)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          !loading && (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <p className="text-sm text-muted-foreground">No hay registros de asistencia recientes para mostrar.</p>
            </div>
          )
        )}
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

    </AppLayout>
  );
}
