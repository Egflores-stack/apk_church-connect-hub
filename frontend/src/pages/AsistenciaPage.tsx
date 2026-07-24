import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Loader2, Search, Users, XCircle, CalendarIcon, Lock, Unlock, UserPlus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { NinoForm } from "@/components/ninos/NinoForm";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfWeek, differenceInWeeks } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  closeAttendance,
  getAsistencias,
  getAsistenciasMaestros,
  getMaestros,
  getNinos,
  getServicios,
  reopenAttendance,
  saveAsistencia,
  saveAsistenciaMaestro,
  getAulasStatus,
  createReopenRequest,
  getReopenRequests,
  resolveReopenRequest,
  generarResumenServicio,
} from "@/lib/api";
import { canAccessAllAulas, getAllowedAula, getAllowedTurno } from "@/lib/aulas";
import { hasPermission, getDefaultRoute } from "@/lib/auth";
import { useAuth } from "@/context/AuthContext";
import type { Maestro, Nino, Turno, Servicio } from "@/types";

const DEFAULT_GROUP = "3-6";

const REFERENCE_DATE = new Date("2026-06-24T12:00:00");
const ROTATION_GROUPS: Turno[] = ["grupo-d", "grupo-a", "grupo-b", "grupo-c"];

function calculateCurrentGroup(date: Date): Turno {
  const startOfRef = startOfWeek(REFERENCE_DATE, { weekStartsOn: 3 });
  const startOfSelected = startOfWeek(date, { weekStartsOn: 3 });
  const weeksDiff = differenceInWeeks(startOfSelected, startOfRef);
  const index = ((weeksDiff % 4) + 4) % 4;
  return ROTATION_GROUPS[index];
}

export default function AsistenciaPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const hasAccess = hasPermission("attendance.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [fecha, setFecha] = useState("");
  const [grupoTrabajo, setGrupoTrabajo] = useState<Turno>(() => {
    if (user?.role === 'maestro' && user.grupoTrabajo) return user.grupoTrabajo as Turno;
    return "grupo-a";
  });
  const [servicioId, setServicioId] = useState<string>("");
  const [isCerrada, setIsCerrada] = useState(false);
  const [grupo, setGrupo] = useState(() => {
    if (user?.role === 'maestro' && user.aula) return user.aula;
    return DEFAULT_GROUP;
  });
  const [maestroId, setMaestroId] = useState<string>("");
  const [attendance, setAttendance] = useState<Record<number, boolean>>({});
  const [teacherAttendance, setTeacherAttendance] = useState<Record<number, boolean>>({});
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [loading, setLoading] = useState(true);
  const loadingRef = useRef(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savingTeacherId, setSavingTeacherId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [ninoDialogOpen, setNinoDialogOpen] = useState(false);
  const [aulasStatus, setAulasStatus] = useState<{ grupo: string; cerrada: boolean; cerradaPor: string; cerradaEn: string }[]>([]);
  const [reopenRequests, setReopenRequests] = useState<{ id: number; grupo: string; solicitado_por: string; estado: string; }[]>([]);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastAttendanceLoadRef = useRef<{ grupo?: string; fecha?: string; servicioId?: string } | null>(null);

  const isAdminOrSupervisor = user?.role === "admin" || user?.role === "supervisor";

  const [generatingResumen, setGeneratingResumen] = useState(false);

  const handleGenerateResumenIA = async () => {
    if (!servicioId || !fecha) {
      toast.error("Servicio y fecha son requeridos para generar el resumen.");
      return;
    }

    setGeneratingResumen(true);
    try {
      await generarResumenServicio(Number(servicioId), fecha);
      toast.success("Resumen IA generado correctamente. Podrás verlo en el Dashboard.");
    } catch (error: any) {
      toast.error(error.message || "No se pudo generar el resumen IA.");
    } finally {
      setGeneratingResumen(false);
    }
  };

  const specialServiceDates = useMemo(() => {
    if (!Array.isArray(servicios)) return [];
    return servicios
      .filter((s) => s && s.tipo === "especial" && s.fechaEspecial)
      .map((s) => s.fechaEspecial!.slice(0, 10));
  }, [servicios]);

  const isServiceDate = (date: Date) => {
    if (!date || isNaN(date.getTime())) return false;
    const day = date.getDay();
    // 0 = Sunday, 3 = Wednesday
    if (day === 0 || day === 3) {
      return true;
    }

    // Format local date as YYYY-MM-DD
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;

    return specialServiceDates.includes(dateStr);
  };

  // Bug 2 fix: Load servicios, niños and maestros in a single parallel effect so
  // the list of children appears immediately without waiting for servicios first.
  useEffect(() => {
    if (!hasAccess) return;
    let cancelled = false;

    async function loadInitialData() {
      try {
        setLoading(true);
        loadingRef.current = true;

        // Bug 2: fetch servicios, niños and maestros all in parallel
        // Nota: maestros se carga sin filtro de grupo para que el fallback
        // de matching por email pueda encontrar al maestro
        // incluso cuando user.aula llega null por falta de maestro_id.
        const [serviciosData, ninosData, maestrosData] = await Promise.all([
          getServicios({ estado: "activo" }).catch(() => []),
          getNinos({ estado: "activo", grupo }).catch(() => []),
          getMaestros({ estado: "activo" }).catch(() => []),
        ]);

        if (cancelled) return;

        // ── Servicios ─────────────────────────────────────────
        const activeServicios = Array.isArray(serviciosData)
          ? serviciosData.filter((s) => s.estado === "activo")
          : [];
        setServicios(activeServicios);

        if (activeServicios.length > 0) {
          setServicioId(String(activeServicios[0].id));
        }

        // Compute initial date from servicios (closest past service day)
        const specialDates = Array.isArray(serviciosData)
          ? serviciosData
              .filter((s) => s.tipo === "especial" && s.fechaEspecial)
              .map((s) => s.fechaEspecial!.slice(0, 10))
          : [];

        let initialDate = "";
        const today = new Date();
        for (let i = 0; i < 7; i++) {
          const d = new Date(today);
          d.setDate(today.getDate() - i);
          const day = d.getDay();
          if (day === 0 || day === 3) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const dd = String(d.getDate()).padStart(2, "0");
            initialDate = `${yyyy}-${mm}-${dd}`;
            break;
          }
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, "0");
          const dd = String(d.getDate()).padStart(2, "0");
          const dateStr = `${yyyy}-${mm}-${dd}`;
          if (specialDates.includes(dateStr)) {
            initialDate = dateStr;
            break;
          }
        }
        if (!initialDate) {
          initialDate = today.toISOString().split("T")[0];
        }
        setFecha(initialDate);

        // ── Niños y Maestros ──────────────────────────────────
        const ninosListLocal = Array.isArray(ninosData) ? ninosData : [];
        const maestrosListLocal = Array.isArray(maestrosData) ? maestrosData : [];
        setNinos(ninosListLocal);
        setMaestros(maestrosListLocal);

        // Fallback: If maestro user doesn't have aula/grupoTrabajo in session,
        // use the loaded maestros list to find their profile by email.
        if (user?.role === "maestro" && (!user.aula || !user.grupoTrabajo)) {
          const maestroProfile = maestrosListLocal.find(
            (m) => m.email?.toLowerCase() === user.email.toLowerCase()
          );
          if (maestroProfile) {
            if (!user.aula && maestroProfile.grupo) setGrupo(maestroProfile.grupo);
            if (!user.grupoTrabajo && (maestroProfile.grupoTrabajo || maestroProfile.turno)) {
              setGrupoTrabajo((maestroProfile.grupoTrabajo || maestroProfile.turno) as Turno);
            }
          }
        }

        // ── Tambien load aulas status, assistencias, IDs de maestros y solicitudes de reapertura //
        const servicioIdToUse = activeServicios.length > 0 ? String(activeServicios[0].id) : servicioId;
        if (initialDate && servicioIdToUse && grupo) {
          const [statusData, childRecords, teacherRecords, reopenReqsData] = await Promise.all([
            getAulasStatus(initialDate, Number(servicioIdToUse)),
            getAsistencias(initialDate, "", { grupo, servicioId: servicioIdToUse }).catch(() => []),
            getAsistenciasMaestros(initialDate, "", { servicioId: servicioIdToUse, grupo }).catch(() => []),
            isAdminOrSupervisor ? getReopenRequests(initialDate, Number(servicioIdToUse)) : Promise.resolve([]),
          ]);

          if (cancelled) return;
          setAulasStatus(statusData);

          const nextAttendance: Record<number, boolean> = {};
          const nextTeacherAttendance: Record<number, boolean> = {};
          let cerradaFlag = false;

          if (Array.isArray(childRecords)) {
            for (const record of childRecords) {
              if (record && record.ninoId) {
                nextAttendance[record.ninoId] = record.presente;
                if (record.maestroId) {
                  setMaestroId(String(record.maestroId));
                }
                if (record.cerrada) cerradaFlag = true;
              }
            }
          }

          if (Array.isArray(teacherRecords)) {
            for (const record of teacherRecords) {
              if (record && record.maestroId) {
                nextTeacherAttendance[record.maestroId] = record.presente;
                if (record.cerrada) cerradaFlag = true;
              }
            }
          }

          setAttendance(nextAttendance);
          setTeacherAttendance(nextTeacherAttendance);
          setIsCerrada(cerradaFlag);

          setReopenRequests(reopenReqsData);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : "No se pudo cargar la asistencia.");
        }
      } finally {
        if (!cancelled) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    }

    loadInitialData();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupo]);

  const ninosList = useMemo(() => (Array.isArray(ninos) ? ninos : []), [ninos]);
  const maestrosList = useMemo(() => (Array.isArray(maestros) ? maestros : []), [maestros]);
  const canSeeAll = canAccessAllAulas(user);
  const allowedAula = useMemo(() => getAllowedAula(user, maestrosList), [user, maestrosList]);
  const allowedTurno = useMemo(() => getAllowedTurno(user, maestrosList), [user, maestrosList]);

  const aulasStandard = ["3-6", "7-9", "10-12"];

  useEffect(() => {
    if (!canSeeAll && allowedAula && grupo !== allowedAula) {
      setGrupo(allowedAula);
    }
  }, [allowedAula, canSeeAll, grupo]);

  useEffect(() => {
    if (fecha) {
      try {
        const selectedDate = new Date(fecha + "T12:00:00");
        if (!isNaN(selectedDate.getTime())) {
          const autoGroup = calculateCurrentGroup(selectedDate);
          setGrupoTrabajo(autoGroup);
        }
      } catch (e) {
        console.error("Error calculating auto group", e);
      }
    }
  }, [fecha]);

  const ninosDelAula = useMemo(
    () =>
      ninosList.filter(
        (nino) =>
          nino.grupo === grupo &&
          nino.estado === "activo" &&
          (canSeeAll || nino.grupo === allowedAula),
      ),
    [allowedAula, canSeeAll, ninosList, grupo],
  );

  const ninosFiltrados = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    if (!normalizedSearch) {
      return ninosDelAula;
    }

    return ninosDelAula.filter((nino) => nino.nombre?.toLowerCase().includes(normalizedSearch));
  }, [ninosDelAula, search]);

  const maestrosFiltradosPorGrupoYAula = useMemo(
    () =>
      maestrosList.filter(
        (maestro) =>
          (maestro.grupoTrabajo === grupoTrabajo || maestro.turno === grupoTrabajo) &&
          (maestro.grupo || "") === grupo &&
          maestro.estado === "activo" &&
          (canSeeAll || (maestro.grupo || "") === allowedAula),
      ),
    [allowedAula, canSeeAll, maestrosList, grupoTrabajo, grupo],
  );

  const maestrosDelAula = maestrosFiltradosPorGrupoYAula;

  useEffect(() => {
    // Bug 3: Si el usuario actual es un maestro de este grupo/aula, seleccionarlo automáticamente
    const currentUserAsMaestro = maestrosDelAula.find(
      (m) => m.email?.toLowerCase() === user?.email?.toLowerCase()
    );

    if (currentUserAsMaestro) {
      setMaestroId(String(currentUserAsMaestro.id));
      return;
    }

    if (maestrosDelAula.length === 1) {
      setMaestroId(String(maestrosDelAula[0].id));
      return;
    }

    if (!maestrosDelAula.some((maestro) => String(maestro.id) === maestroId)) {
      setMaestroId("");
    }
  }, [grupo, grupoTrabajo, maestrosDelAula, user?.email, maestroId]);

  useEffect(() => {
    if (!hasAccess || loadingRef.current) return;
    // Bug 1 fix: Use a cancelled flag so that if the effect re-fires before the
    // previous async request completes, the stale response is discarded and does
    // NOT overwrite the fresh teacherAttendance state that the newer call returns.
    let cancelled = false;

    async function loadAttendance() {
      if (!servicioId || !fecha || !grupo) return;
      try {
        const currentKey = `${grupo}|${fecha}|${servicioId}`;
        if (lastAttendanceLoadRef.current?.grupo === grupo &&
            lastAttendanceLoadRef.current?.fecha === fecha &&
            lastAttendanceLoadRef.current?.servicioId === servicioId) {
          return; // Evitar recargas innecesarias del mismo conjunto de datos
        }
        const [childRecords, teacherRecords] = await Promise.all([
          getAsistencias(fecha, "", { grupo, servicioId }).catch(() => []),
          getAsistenciasMaestros(fecha, "", { servicioId, grupo }).catch(() => []),
        ]);

        if (cancelled) return; // discard stale response

        const nextAttendance: Record<number, boolean> = {};
        const nextTeacherAttendance: Record<number, boolean> = {};

        let cerradaFlag = false;
        if (Array.isArray(childRecords)) {
          for (const record of childRecords) {
            if (record && record.ninoId) {
              nextAttendance[record.ninoId] = record.presente;
              if (record.maestroId) {
                setMaestroId(String(record.maestroId));
              }
              if (record.cerrada) cerradaFlag = true;
            }
          }
        }

        if (Array.isArray(teacherRecords)) {
          for (const record of teacherRecords) {
            if (record && record.maestroId) {
              nextTeacherAttendance[record.maestroId] = record.presente;
              if (record.cerrada) cerradaFlag = true;
            }
          }
        }

        setAttendance(nextAttendance);
        setTeacherAttendance(nextTeacherAttendance);
        setIsCerrada(cerradaFlag);
        
        lastAttendanceLoadRef.current = { grupo, fecha, servicioId };
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : "No se pudo consultar la asistencia.");
        }
      }
    }

    if (grupo && fecha && servicioId) {
      loadAttendance();
    }

    return () => { cancelled = true; };
  // Bug 1 fix: grupoTrabajo removed from deps — it is no longer used as a query
  // filter, so keeping it caused a double-fire that raced and cleared teacher state.
  }, [fecha, grupo, servicioId]);

  // Sincronizar isCerrada desde aulasStatus para evitar desincronización
  useEffect(() => {
    const status = aulasStatus.find(a => a.grupo === grupo);
    if (status) {
      setIsCerrada(status.cerrada);
    }
  }, [aulasStatus, grupo]);

  useEffect(() => {
    if (!hasAccess || loadingRef.current) return;
    let cancelled = false;

    async function loadStatus() {
      if (!fecha || !servicioId) return;
      try {
        const [statusData, reqsData] = await Promise.all([
          getAulasStatus(fecha, Number(servicioId)),
          isAdminOrSupervisor ? getReopenRequests(fecha, Number(servicioId)) : Promise.resolve([])
        ]);
        if (!cancelled) {
          setAulasStatus(statusData);
          setReopenRequests(reqsData);
        }
      } catch (err) {
        console.error("Error cargando status:", err);
      }
    }

    loadStatus();

    // Polling cada 15s para que los maestros vean cambios de reapertura sin recargar
    // Usar getReopenRequests separado para polling para evitar llamadas a AulasStatus innecesarias
    pollingRef.current = setInterval(() => {
      if (!loadingRef.current && !cancelled && isAdminOrSupervisor) {
        getReopenRequests(fecha, Number(servicioId))
          .then(newReqs => {
            if (!cancelled) setReopenRequests(newReqs);
          })
          .catch(err => console.error("Error en polling de reapertura:", err));
      }
    }, 15000);

    return () => {
      cancelled = true;
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [fecha, servicioId, isAdminOrSupervisor]);

  async function marcarAsistenciaNino(ninoId: number, presente: boolean) {
    if (isCerrada) return;
    const maestroSeleccionado = maestroId ? Number(maestroId) : null;

    if (!maestroSeleccionado && !isAdminOrSupervisor && user?.role !== "maestro") {
      toast.error("Selecciona primero el maestro del aula.");
      return;
    }

    setAttendance((current) => ({ ...current, [ninoId]: presente }));
    setSavingId(ninoId);

    try {
      await saveAsistencia({
        fecha,
        turno: grupoTrabajo,
        servicioId: Number(servicioId),
        ninoId,
        maestroId: maestroSeleccionado,
        presente,
        maestroPresente: true,
        registradoPor: user?.email ?? "admin@iglesia.com",
      });
    } catch (err) {
      setAttendance((current) => ({ ...current, [ninoId]: !presente }));
      toast.error(err instanceof Error ? err.message : "No se pudo registrar la asistencia del nino.");
    } finally {
      setSavingId(null);
    }
  }

  async function marcarAsistenciaMaestro(maestroIdValue: number, presente: boolean) {
    if (isCerrada) return;
    setTeacherAttendance((current) => ({ ...current, [maestroIdValue]: presente }));
    setSavingTeacherId(maestroIdValue);

    try {
      await saveAsistenciaMaestro({
        fecha,
        turno: grupoTrabajo,
        servicioId: Number(servicioId),
        maestroId: maestroIdValue,
        presente,
        registradoPor: user?.email ?? "admin@iglesia.com",
      });
    } catch (err) {
      setTeacherAttendance((current) => ({ ...current, [maestroIdValue]: !presente }));
      toast.error(err instanceof Error ? err.message : "No se pudo registrar la asistencia del maestro.");
    } finally {
      setSavingTeacherId(null);
    }
  }

  const handleCloseAttendance = async (general: boolean = false, force: boolean = false) => {
    if (!window.confirm(`¿Estás seguro de cerrar la asistencia ${general ? 'general (todas las aulas)' : 'de esta aula'}? No podrás modificar los registros después.`)) return;
    try {
      await closeAttendance(fecha, Number(servicioId), general ? undefined : grupo, force);
      if (!general) setIsCerrada(true);
      setAulasStatus(prev => prev.map(a => (!general && a.grupo !== grupo) ? a : { ...a, cerrada: true, cerradaPor: user?.nombre || user?.email || "" }));
      toast.success("Asistencia cerrada correctamente.");
    } catch (error: any) {
      if (error.context?.code === "SHIFT_ACTIVE") {
        if (window.confirm(`${error.message}\n\n¿Deseas forzar el cierre de todas formas?`)) {
          handleCloseAttendance(general, true);
          return;
        }
      } else {
        toast.error(error.message || "No se pudo cerrar la asistencia.");
      }
    }
  };

  const handleReopenAttendance = async (targetGrupo?: string) => {
    try {
      await reopenAttendance(fecha, Number(servicioId), targetGrupo);
      // Refrescar estado completo desde backend
      if (fecha && servicioId) {
        const statusData = await getAulasStatus(fecha, Number(servicioId));
        setAulasStatus(statusData);
      }
      toast.success("Asistencia reabierta correctamente.");
    } catch (error) {
      toast.error("No se pudo reabrir la asistencia.");
    }
  };

  const handleRequestReopen = async () => {
    try {
      await createReopenRequest(fecha, Number(servicioId), grupo);
      toast.success("Solicitud de reapertura enviada al supervisor.");
    } catch (error) {
      toast.error("No se pudo enviar la solicitud de reapertura.");
    }
  };

  const handleResolveReopen = async (id: number, estado: 'aprobada' | 'rechazada') => {
    try {
      await resolveReopenRequest(id, estado);
      setReopenRequests(prev => prev.filter(r => r.id !== id));
      if (estado === 'aprobada') {
        // Refrescar estado completo desde backend en vez de manejar estado local
        if (fecha && servicioId) {
          const statusData = await getAulasStatus(fecha, Number(servicioId));
          setAulasStatus(statusData);
        }
      }
      toast.success(`Solicitud ${estado}.`);
    } catch (error) {
      toast.error(`No se pudo resolver la solicitud.`);
    }
  };

  const handleNinoCreated = (nuevoNino: Nino) => {
    setNinos((current) => [...(Array.isArray(current) ? current : []), nuevoNino]);
    setNinoDialogOpen(false);
    toast.success(`${nuevoNino.nombre} ha sido registrado y agregado a la lista.`);
  };

  const presentesNinos = Object.entries(attendance || {}).filter(([, presente]) => presente).length;
  const presentesMaestros = Object.entries(teacherAttendance || {}).filter(([, presente]) => presente).length;

  const formattedDate = useMemo(() => {
    if (!fecha) return "Seleccionar fecha";
    try {
      const d = new Date(fecha + "T12:00:00");
      if (isNaN(d.getTime())) return "Fecha inválida";
      return format(d, "PPP", { locale: es });
    } catch (e) {
      return "Error de fecha";
    }
  }, [fecha]);

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader
        title="Asistencia por Aula y Grupo"
        description="El maestro marca ninos por nombre en su aula y el supervisor marca los maestros presentes del grupo"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="gap-2 border-primary/50 text-primary hover:bg-primary/5"
              onClick={() => setNinoDialogOpen(true)}
            >
              <UserPlus className="h-4 w-4" /> Registrar Niño Nuevo
            </Button>
            {isCerrada ? (
              isAdminOrSupervisor ? (
                <Button variant="outline" className="gap-2" onClick={() => handleReopenAttendance(grupo)}>
                  <Unlock className="h-4 w-4" /> Reabrir Aula Actual
                </Button>
              ) : (
                <Button variant="outline" className="gap-2" onClick={handleRequestReopen}>
                  <Unlock className="h-4 w-4" /> Solicitar Reapertura
                </Button>
              )
            ) : (
              <Button variant="destructive" className="gap-2" onClick={() => handleCloseAttendance(false)}>
                <Lock className="h-4 w-4" /> Cerrar Aula Actual
              </Button>
            )}
            {isAdminOrSupervisor && (
              <Button variant="destructive" className="gap-2" onClick={() => handleCloseAttendance(true)}>
                <Lock className="h-4 w-4" /> Cierre General
              </Button>
            )}
            {isAdminOrSupervisor && (
              <Button
                variant="outline"
                className="gap-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50"
                onClick={handleGenerateResumenIA}
                disabled={generatingResumen}
              >
                {generatingResumen ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Generando...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Generar Resumen IA
                  </>
                )}
              </Button>
            )}
            {/* <Button disabled className="gap-2">
              <Users className="h-4 w-4" /> Actualizacion inmediata
            </Button> */}
          </div>
        }
      />

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Cargando datos de asistencia...</p>
        </div>
      ) : (
      <><div className="mb-6 grid grid-cols-1 gap-4 items-center rounded-xl border border-border/50 bg-card p-4 shadow-sm lg:grid-cols-5">
        <div className="space-y-2">
          <Label>Servicio</Label>
          <Select value={servicioId} onValueChange={setServicioId}>
            <SelectTrigger><SelectValue placeholder="Seleccionar servicio" /></SelectTrigger>
            <SelectContent>
              {(servicios || []).map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>{s.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Fecha</Label>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn(
                  "w-full justify-start text-left font-normal h-10 border-input",
                  !fecha && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                <span>{formattedDate}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={fecha ? new Date(fecha + "T12:00:00") : undefined}
                onSelect={(date) => {
                  if (date) {
                    const yyyy = date.getFullYear();
                    const mm = String(date.getMonth() + 1).padStart(2, "0");
                    const dd = String(date.getDate()).padStart(2, "0");
                    setFecha(`${yyyy}-${mm}-${dd}`);
                    setCalendarOpen(false);
                  }
                }}
                disabled={(date) => !isServiceDate(date)}
                initialFocus
              />
            </PopoverContent>
          </Popover>
        </div>
        <div className="space-y-2">
          <Label>Grupo</Label>
          <Select value={grupoTrabajo} onValueChange={(value) => setGrupoTrabajo(value as Turno)}>
            <SelectTrigger disabled={!isAdminOrSupervisor}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="grupo-a">Grupo A</SelectItem>
              <SelectItem value="grupo-b">Grupo B</SelectItem>
              <SelectItem value="grupo-c">Grupo C</SelectItem>
              <SelectItem value="grupo-d">Grupo D</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Aula</Label>
          <Select value={grupo} onValueChange={setGrupo}>
            <SelectTrigger disabled={!isAdminOrSupervisor}><SelectValue /></SelectTrigger>
            <SelectContent>
              {aulasStandard.map((item) => (
                <SelectItem key={item} value={item}>{item} años</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Maestro del Aula</Label>
          <Select value={maestroId} onValueChange={setMaestroId}>
            <SelectTrigger disabled={!isAdminOrSupervisor && user?.role === "maestro"}>
              <SelectValue placeholder="Selecciona un maestro" />
            </SelectTrigger>
            <SelectContent>
              {(maestrosDelAula || []).map((maestro) => (
                <SelectItem key={maestro.id} value={String(maestro.id)}>
                  {maestro.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-6 rounded-xl border border-border/50 bg-card px-5 py-4 shadow-sm">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-success" />
          <span className="text-sm text-muted-foreground">
            Niños presentes en {grupo}: <strong className="text-foreground">{presentesNinos}/{ninosDelAula.length}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          <span className="text-sm text-muted-foreground">
            Maestros presentes en grupo: <strong className="text-foreground">{presentesMaestros}/{maestrosFiltradosPorGrupoYAula.length}</strong>
          </span>
        </div>
        <div className="text-sm text-muted-foreground">Cada check se guarda al momento en backend.</div>
      </div>

      <div className="mb-6 rounded-xl border border-border/50 bg-card shadow-sm animate-fade-in p-5">
        <h3 className="font-semibold text-foreground mb-4">Estado de Aulas</h3>
        {isAdminOrSupervisor && reopenRequests.length > 0 && (
          <div className="mb-4 flex flex-col gap-3">
            {reopenRequests.map(req => (
              <div key={req.id} className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 p-3">
                <span className="text-sm">El maestro <strong>{req.solicitado_por}</strong> solicita reabrir la asistencia del <strong>Aula {req.grupo}</strong>.</span>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleResolveReopen(req.id, 'rechazada')}>Rechazar</Button>
                  <Button size="sm" onClick={() => handleResolveReopen(req.id, 'aprobada')}>Reabrir Aula</Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-3">
          {aulasStandard.map((aula) => {
            const status = aulasStatus.find(a => a.grupo === aula);
            const isClosed = status?.cerrada;
            return (
              <div key={aula} className="flex items-center gap-2">
                <div className={cn("h-3 w-3 rounded-full", isClosed ? "bg-destructive" : "bg-success")} />
                <span className="text-sm font-medium">Aula {aula}:</span>
                <span className="text-sm text-muted-foreground">
                  {isClosed 
                    ? `Cerrada${status?.cerradaPor ? ` por ${status.cerradaPor}` : ''}${status?.cerradaEn ? ` a las ${new Date(status.cerradaEn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                    : "Abierta"}
                </span>
                {isAdminOrSupervisor && isClosed && (
                  <Button size="sm" variant="link" className="h-auto p-0 ml-2" onClick={() => handleReopenAttendance(aula)}>
                    Reabrir
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={ninoDialogOpen} onOpenChange={setNinoDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Registrar Niño Nuevo</DialogTitle>
            <DialogDescription className="sr-only">Formulario para registrar un nuevo niño desde la asistencia</DialogDescription>
          </DialogHeader>
          <NinoForm
            onSuccess={handleNinoCreated}
            onCancel={() => setNinoDialogOpen(false)}
            canSeeAll={canSeeAll}
            defaultValues={{
              grupo: grupo,
              servicioId: servicioId,
            }}
          />
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm animate-fade-in">
          <div className="space-y-4 border-b border-border/50 bg-muted/30 px-5 py-4">
            <h3 className="text-sm font-semibold text-foreground">Niños del Aula {grupo}</h3>
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar niño por nombre..."
                className="h-12 rounded-lg pl-12 text-base"
              />
            </div>
          </div>
          {ninosFiltrados.length > 0 ? (
            <div className="divide-y divide-border/30">
              {ninosFiltrados.map((nino) => {
                const presente = attendance[nino.id] || false;
                const isSaving = savingId === nino.id;

                return (
                  <label key={nino.id} className="flex cursor-pointer items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/20">
                    <Checkbox
                      checked={presente}
                      disabled={(!maestroId && !isAdminOrSupervisor && user?.role !== "maestro") || isSaving || isCerrada || !hasPermission("attendance.manage")}
                      onCheckedChange={(checked) => marcarAsistenciaNino(nino.id, Boolean(checked))}
                    />
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <span className="text-xs font-bold text-primary">{nino.nombre?.charAt(0) || "?"}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{nino.nombre || "Sin nombre"}</p>
                      <p className="text-xs text-muted-foreground">{(nino.edad !== undefined && nino.edad !== null) ? nino.edad : "?"} años - Aula {nino.grupo || "S/A"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isSaving ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Guardando
                        </span>
                      ) : presente ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Presente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <XCircle className="h-3.5 w-3.5" /> Pendiente
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {ninosDelAula.length === 0 ? "No hay niños activos en esta aula para el grupo seleccionado." : "No hay niños que coincidan con la búsqueda."}
            </p>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm animate-fade-in">
          <div className="border-b border-border/50 bg-muted/30 px-5 py-4">
            <h3 className="text-sm font-semibold text-foreground">Maestros del Grupo {grupoTrabajo === 'grupo-a' ? 'A' : grupoTrabajo === 'grupo-b' ? 'B' : grupoTrabajo === 'grupo-c' ? 'C' : grupoTrabajo === 'grupo-d' ? 'D' : grupoTrabajo} - Aula {grupo}</h3>
          </div>
          {maestrosFiltradosPorGrupoYAula.length > 0 ? (
            <div className="divide-y divide-border/30">
              {maestrosFiltradosPorGrupoYAula.map((maestro) => {
                const presente = teacherAttendance[maestro.id] || false;
                const isSaving = savingTeacherId === maestro.id;

                const formatTurnoValue = (t: string) => {
                  if (t === "grupo-a") return "Grupo A";
                  if (t === "grupo-b") return "Grupo B";
                  if (t === "grupo-c") return "Grupo C";
                  if (t === "grupo-d") return "Grupo D";
                  return t;
                };

                return (
                  <label key={maestro.id} className="flex cursor-pointer items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/20">
                    <Checkbox
                      checked={presente}
                      disabled={isSaving || isCerrada || !hasPermission("attendance.manage")}
                      onCheckedChange={(checked) => marcarAsistenciaMaestro(maestro.id, Boolean(checked))}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{maestro.nombre || "Sin nombre"}</p>
                      <p className="text-xs text-muted-foreground">Aula {maestro.grupo || "Sin aula"} - {formatTurnoValue(maestro.turno || "")}</p>
                    </div>
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    ) : presente ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <XCircle className="h-4 w-4 text-muted-foreground/40" />
                    )}
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">No hay maestros activos en este grupo.</p>
          )}
        </div>
      </div>
      </>)}
    </AppLayout>
  );
}
