import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Baby, Users, ClipboardCheck, Cake, BellRing, CalendarIcon, Sparkles, Loader2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getAppNotifications, getAdvancedReport, getDashboard, getUpcomingBirthdays, getServicios, getIaPrediccionAsistencia, ajustarIaPrediccionAsistencia } from "@/lib/api";
import { hasPermission } from "@/lib/auth";
import type { AdvancedReportResponse, AppNotification, DashboardSummary, UpcomingBirthday, Servicio } from "@/types";
import { MarkdownRenderer } from "@/components/shared/MarkdownRenderer";
import { toast } from "sonner";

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

import { getDefaultRoute } from "@/lib/auth";

export default function DashboardPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("dashboard.view");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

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

  interface PredictionMessage {
    id: string;
    sender: "user" | "ia";
    text: string;
    timestamp: Date;
  }

  const [predictionMessages, setPredictionMessages] = useState<PredictionMessage[]>([]);
  const [predictionInput, setPredictionInput] = useState("");
  const [loadingPrediction, setLoadingPrediction] = useState(false);
  const [loadingPredictionAdjustment, setLoadingPredictionAdjustment] = useState(false);
  const [originalHistoryData, setOriginalHistoryData] = useState<any[]>([]);

  useEffect(() => {
    if (!hasAccess) return;
    let mounted = true;

    async function fetchPrediction() {
      setLoadingPrediction(true);
      try {
        const data = await getIaPrediccionAsistencia(selectedServicioId);
        if (mounted) {
          setPredictionMessages([
            {
              id: "initial",
              sender: "ia",
              text: data.prediccion,
              timestamp: new Date(),
            }
          ]);
          setOriginalHistoryData(data.historyData || []);
        }
      } catch (err) {
        console.error("Error fetching IA prediction:", err);
        if (mounted) {
          setPredictionMessages([
            {
              id: "error",
              sender: "ia",
              text: "No se pudo cargar la predicción de asistencia de IA.",
              timestamp: new Date(),
            }
          ]);
          setOriginalHistoryData([]);
        }
      } finally {
        if (mounted) {
          setLoadingPrediction(false);
        }
      }
    }

    fetchPrediction();

    return () => {
      mounted = false;
    };
  }, [selectedServicioId, hasAccess]);

  const handlePredictionAdjustment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!predictionInput.trim() || loadingPredictionAdjustment) return;

    const textToSend = predictionInput.trim();
    const userMsg: PredictionMessage = {
      id: Math.random().toString(36).substring(7),
      sender: "user",
      text: textToSend,
      timestamp: new Date(),
    };

    setPredictionMessages((prev) => [...prev, userMsg]);
    setPredictionInput("");
    setLoadingPredictionAdjustment(true);

    try {
      const historyToSend = predictionMessages.map(m => ({ sender: m.sender, text: m.text }));
      const data = await ajustarIaPrediccionAsistencia({
        message: textToSend,
        history: historyToSend,
        historyData: originalHistoryData,
        servicioId: selectedServicioId,
      });

      const iaMsg: PredictionMessage = {
        id: Math.random().toString(36).substring(7),
        sender: "ia",
        text: data.prediccion,
        timestamp: new Date(),
      };

      setPredictionMessages((prev) => [...prev, iaMsg]);
    } catch (err) {
      console.error("Error adjusting prediction:", err);
      toast.error("Error al ajustar la predicción con IA.");

      const errMsg: PredictionMessage = {
        id: Math.random().toString(36).substring(7),
        sender: "ia",
        text: "Lo siento, ocurrió un error al intentar ajustar la predicción. Por favor, intenta de nuevo.",
        timestamp: new Date(),
      };
      setPredictionMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoadingPredictionAdjustment(false);
    }
  };

  useEffect(() => {
    if (!hasAccess) return;
    async function loadServicios() {
      try {
        const data = await getServicios({ estado: "activo" });
        setServicios(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Error loading servicios", err);
      }
    }
    loadServicios();
  }, [hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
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
  }, [selectedFecha, selectedServicioId, hasAccess]);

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
          detail: b.cargo || "Staff",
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

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader title="Dashboard" description="Resumen general del ministerio" />

      {error && <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

      {birthdayHighlights.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-white shadow-sm overflow-hidden animate-fade-in flex flex-col">
          <div className="h-1.5 w-full bg-amber-500" />
          <div className="p-5">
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
                  <div key={notification.id} className="rounded-xl border border-amber-200/70 bg-amber-50/50 px-4 py-3">
                    <p className="text-sm font-semibold text-slate-800">{notification.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{notification.message}</p>
                    <p className="mt-2 text-xs font-bold text-amber-700 bg-amber-100/50 px-2.5 py-0.5 rounded-full w-fit">
                      Fecha: {formatBirthdayDate(notification.birthdayDate)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden animate-fade-in flex flex-col">
        <div className="h-1.5 w-full bg-primary" />
        <div className="p-6">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ClipboardCheck className="h-5 w-5 text-primary" />
                <h3 className="text-xl font-bold font-display text-[#1e293b]">Resumen por Servicio</h3>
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
              <div className="rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden animate-fade-in flex flex-col">
                <div className="h-1.5 w-full bg-[#1e293b]" />
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="bg-primary/10 p-2 rounded-lg">
                      <ClipboardCheck className="h-6 w-6 text-[#1e293b]" />
                    </div>
                    <h4 className="text-xl font-bold font-display text-[#1e293b]">TOTAL GENERAL DEL SERVICIO</h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Niños */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Baby className="h-5 w-5 text-primary" />
                        <span className="font-bold font-display text-slate-700 uppercase tracking-wider text-sm">👶 Niños</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-sm text-muted-foreground">Varones:</span>
                          <span className="font-bold text-slate-800">{dashboard.ultimoServicio.totalGeneralServicio.ninos.varones}</span>
                        </div>
                        <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-sm text-muted-foreground">Mujeres:</span>
                          <span className="font-bold text-slate-800">{dashboard.ultimoServicio.totalGeneralServicio.ninos.mujeres}</span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-3 rounded-xl bg-primary/5 border border-primary/10 mt-1">
                          <span className="font-bold text-primary">Total:</span>
                          <span className="text-3xl font-bold font-display text-primary text-right">{dashboard.ultimoServicio.totalGeneralServicio.ninos.total}</span>
                        </div>
                      </div>
                    </div>

                    {/* Personal */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Users className="h-5 w-5 text-success" />
                        <span className="font-bold font-display text-slate-700 uppercase tracking-wider text-sm">👥 Personal (Adultos)</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-sm text-muted-foreground">Varones:</span>
                          <span className="font-bold text-slate-800">{dashboard.ultimoServicio.totalGeneralServicio.adultos.varones}</span>
                        </div>
                        <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-sm text-muted-foreground">Mujeres:</span>
                          <span className="font-bold text-slate-800">{dashboard.ultimoServicio.totalGeneralServicio.adultos.mujeres}</span>
                        </div>
                        <div className="flex justify-between items-center px-4 py-3 rounded-xl bg-success/5 border border-success/10 mt-1">
                          <span className="font-bold text-success">Total:</span>
                          <span className="text-3xl font-bold font-display text-success text-right">{dashboard.ultimoServicio.totalGeneralServicio.adultos.total}</span>
                        </div>
                      </div>
                    </div>

                    {/* Gran Total */}
                    <div className="flex flex-col justify-center items-center p-6 rounded-2xl bg-slate-50 border border-slate-200 shadow-inner">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">🏆 Gran Total</span>
                      <span className="text-6xl font-black font-display text-primary mb-1">{dashboard.ultimoServicio.totalGeneralServicio.granTotal}</span>
                      <span className="text-xs font-bold text-slate-600 uppercase">Personas en total</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Resumen Inteligente del Servicio (IA) */}
            {dashboard.ultimoServicio.resumenIA && (
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/25 p-6 shadow-sm animate-fade-in flex flex-col space-y-4">
                <div className="flex items-center gap-2 text-emerald-800 border-b border-emerald-100/50 pb-3">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  <h4 className="font-bold text-lg font-display text-emerald-950">Resumen Inteligente del Servicio (IA)</h4>
                </div>
                <div className="text-sm text-foreground/90 leading-relaxed space-y-3">
                  <MarkdownRenderer content={dashboard.ultimoServicio.resumenIA} />
                </div>
              </div>
            )}

            {/* Sección Niños Presentes por Aula */}
            <div>
              <h4 className="text-md font-semibold text-foreground mb-4 flex items-center gap-2">
                <Baby className="h-4 w-4 text-primary" /> Niños Presentes por Aula
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {dashboard.ultimoServicio.stats.map((stat) => (
                  <div key={stat.grupo} className="rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
                    <div className={cn(
                      "h-2 w-full",
                      stat.grupo === '3-6' ? "bg-blue-500" :
                      stat.grupo === '7-9' ? "bg-amber-500" : "bg-emerald-500"
                    )} />
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="flex justify-between items-start">
                        <p className="font-display font-bold text-lg text-[#1e293b]">Aula {stat.grupo}</p>
                        <span className="text-3xl font-bold font-display text-primary text-right">{stat.totalPresentes}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Baby className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>niños presentes</span>
                      </div>

                      <div className="space-y-2 border-t pt-3">
                        <div className="flex justify-between items-center text-sm">
                          <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
                            <div className="w-2 h-2 rounded-full bg-blue-500"></div> Varones
                          </span>
                          <span className="font-bold text-slate-700 text-sm">{stat.ninosPresentes}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
                            <div className="w-2 h-2 rounded-full bg-pink-400"></div> Mujeres
                          </span>
                          <span className="font-bold text-slate-700 text-sm">{stat.ninasPresentes}</span>
                        </div>
                        {(stat.sinEspecificarPresentes || 0) > 0 && (
                          <div className="flex justify-between items-center text-sm">
                            <span className="text-muted-foreground text-xs">Sin especificar</span>
                            <span className="font-bold text-slate-700 text-sm">{stat.sinEspecificarPresentes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Total General Niños */}
                <div className="rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
                  <div className="h-2 w-full bg-primary" />
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="flex justify-between items-start">
                      <p className="font-display font-bold text-lg text-[#1e293b]">Total General</p>
                      <span className="text-3xl font-bold font-display text-primary text-right">
                        {dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.totalPresentes, 0)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Baby className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>gran total de niños</span>
                    </div>

                    <div className="space-y-2 border-t border-primary/10 pt-3">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground text-xs">Varones</span>
                        <span className="font-bold text-blue-600 text-sm">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.ninosPresentes, 0)}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground text-xs">Mujeres</span>
                        <span className="font-bold text-pink-500 text-sm">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + s.ninasPresentes, 0)}</span>
                      </div>
                      {dashboard.ultimoServicio.stats.reduce((acc, s) => acc + (s.sinEspecificarPresentes || 0), 0) > 0 && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground text-xs">Sin especificar</span>
                          <span className="font-bold text-slate-700 text-sm">{dashboard.ultimoServicio.stats.reduce((acc, s) => acc + (s.sinEspecificarPresentes || 0), 0)}</span>
                        </div>
                      )}
                    </div>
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
      </div>

      <div className="mt-8 rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden animate-fade-in flex flex-col">
        <div className="h-1.5 w-full bg-violet-500" />
        <div className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-violet-600">
            <Sparkles className="h-5 w-5" />
            <h3 className="font-bold font-display text-lg text-[#1e293b]">Predicción IA — Próximo Servicio</h3>
          </div>
          {loadingPrediction ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
              <span>Calculando predicción con IA...</span>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Conversational flow */}
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                {predictionMessages.map((msg) => {
                  const isUser = msg.sender === "user";
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      {!isUser && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-600">
                          <Sparkles className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`rounded-2xl px-4 py-3 max-w-[85%] text-sm leading-relaxed shadow-sm ${
                          isUser
                            ? "bg-violet-600 text-white rounded-tr-none"
                            : "bg-slate-50 border border-slate-100 text-foreground rounded-tl-none"
                        }`}
                      >
                        {isUser ? msg.text : <MarkdownRenderer content={msg.text} />}
                        <div
                          className={`text-[10px] mt-1 ${
                            isUser ? "text-violet-200 text-right" : "text-muted-foreground text-left"
                          }`}
                        >
                          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {loadingPredictionAdjustment && (
                  <div className="flex items-start gap-3 justify-start animate-pulse">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-600">
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                    </div>
                    <div className="rounded-2xl px-4 py-3 bg-slate-50 border border-slate-100 text-sm text-muted-foreground rounded-tl-none flex items-center gap-2">
                      <span>Ajustando predicción con IA...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Follow up box */}
              <form onSubmit={handlePredictionAdjustment} className="flex gap-2 pt-2 border-t">
                <Input
                  value={predictionInput}
                  onChange={(e) => setPredictionInput(e.target.value)}
                  placeholder="¿Deseas que ajuste las predicciones considerando algún factor adicional? (ej: lluvia, evento especial, feriado...)"
                  disabled={loadingPredictionAdjustment}
                  className="flex-1 text-sm h-10 rounded-xl"
                />
                <Button
                  type="submit"
                  disabled={loadingPredictionAdjustment || !predictionInput.trim()}
                  className="h-10 px-4 bg-violet-600 hover:bg-violet-700 text-white rounded-xl shrink-0"
                >
                  Enviar
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-border/50 bg-white shadow-sm overflow-hidden animate-fade-in flex flex-col">
        <div className="h-1.5 w-full bg-rose-500" />
        <div className="p-6">
          <div className="mb-4 flex items-center gap-2 text-rose-500">
            <Cake className="h-4 w-4" />
            <h3 className="font-bold font-display text-lg text-[#1e293b]">Cumpleaños del Ministerio</h3>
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
                <div key={`${birthdayTab}-${item.id}`} className="flex items-center justify-between rounded-2xl border border-border/50 px-4 py-3 bg-white shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-500 overflow-hidden border border-rose-100">
                      {item.fotoUrl ? (
                        <img src={item.fotoUrl} alt={item.nombre} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold font-display">{item.nombre.charAt(0)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1e293b] truncate font-display">{item.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.detail ? `${item.detail} • ` : ""}
                        {formatBirthdayShort(item.dateStr)}
                      </p>
                    </div>
                  </div>
                  {item.daysUntil !== undefined && (
                    item.daysUntil === 0 ? (
                      <span className="ml-2 shrink-0 text-xs font-bold text-red-700 bg-red-100 px-3 py-1 rounded-full select-none shadow-sm animate-pulse">
                        ¡Hoy! 🎂
                      </span>
                    ) : (
                      <span className="ml-2 shrink-0 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full select-none shadow-sm">
                        En {item.daysUntil} d
                      </span>
                    )
                  )}
                </div>
              ))
            ) : (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No hay cumpleaños en este periodo.</p>
            )}
          </div>
        </div>
      </div>

    </AppLayout>
  );
}
