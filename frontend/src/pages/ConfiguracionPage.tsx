import { useEffect, useState } from "react";
import { Bell, CalendarDays, Pencil, Plus, Save, Settings, Trash2, Phone, Users, History, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { getAuthUser, hasPermission, getDefaultRoute } from "@/lib/auth";
import { PageHeader } from "@/components/shared/PageHeader";
import { useNavigate } from "react-router-dom";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  apiFetch,
  createCoordinador,
  createServicio,
  deleteCoordinador,
  getCatalogSettings,
  getCoordinadores,
  getConfigRotacion,
  getGrupoActual,
  getNotificationSettings,
  getServicios,
  getUpcomingBirthdays,
  setWhatsAppGroup,
  syncBirthdayCalendar,
  updateCatalogSettings,
  updateCoordinador,
  updateConfigRotacion,
  updateNotificationSettings,
  updateServicio,
} from "@/lib/api";
import type { AgeRangeCatalogItem, CatalogSettings, ConfigRotacionCoordinadores, Coordinador, GrupoActualResponse, NotificationSettings, Servicio, UpcomingBirthday } from "@/types";

const defaultSettings: NotificationSettings = {
  appEnabled: true,
  googleCalendarEnabled: false,
  daysBefore: 7,
  googleCalendarId: "",
  googleServiceAccountJson: "",
  wasenderEnabled: false,
  wasenderBaseUrl: "https://www.wasenderapi.com",
  wasenderApiKey: "",
  coordinatorPhone: "",
  telefonoEncargadoArtes: "",
};

const defaultCatalogs: CatalogSettings = {
  aulas: ["3-6", "7-9", "10-12"],
  turnos: ["grupo-a", "grupo-b", "grupo-c", "grupo-d"],
  roles: ["admin", "supervisor", "digitador"],
  edades: [
    { label: "3-6 años", min: 3, max: 6 },
    { label: "7-9 años", min: 7, max: 9 },
    { label: "10-12 años", min: 10, max: 12 },
  ],
  whatsappGroups: {},
};

const emptyServiceForm: Omit<Servicio, "id"> = {
  nombre: "",
  diaSemana: "domingo",
  hora: "08:00",
  tipo: "regular",
  fechaEspecial: null,
  duracionMinutos: 90,
  cierreAutomatico: true,
  estado: "activo",
};

const diasSemana = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function updateCatalogList(list: string[], index: number, value: string) {
  return list.map((item, itemIndex) => (itemIndex === index ? value : item));
}

function updateAgeRange(list: AgeRangeCatalogItem[], index: number, patch: Partial<AgeRangeCatalogItem>) {
  return list.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}

function normalizeCatalogs(value: Partial<CatalogSettings> | null | undefined): CatalogSettings {
  return {
    ...defaultCatalogs,
    ...value,
    aulas: Array.isArray(value?.aulas) ? value.aulas : defaultCatalogs.aulas,
    turnos: Array.isArray(value?.turnos) ? value.turnos : defaultCatalogs.turnos,
    roles: Array.isArray(value?.roles) ? value.roles : defaultCatalogs.roles,
    edades: Array.isArray(value?.edades) ? value.edades : defaultCatalogs.edades,
    whatsappGroups: value?.whatsappGroups || defaultCatalogs.whatsappGroups,
  };
}

export default function ConfiguracionPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("settings.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [settings, setSettings] = useState<NotificationSettings>(defaultSettings);
  const [catalogs, setCatalogs] = useState<CatalogSettings>(defaultCatalogs);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [serviceForm, setServiceForm] = useState<Omit<Servicio, "id">>(emptyServiceForm);
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [birthdays, setBirthdays] = useState<UpcomingBirthday[]>([]);
  const [loading, setLoading] = useState(true);

  // WhatsApp states
  interface WhatsAppStatus {
    connected: boolean;
    status: string;
    qr: string | null;
    phone?: string | null;
    dailyLimit: number;
    sentToday: number;
  }
  const [whatsappStatus, setWhatsappStatus] = useState<WhatsAppStatus | null>(null);

  // WhatsApp history states
  interface WhatsAppLog {
    id: number;
    telefono: string;
    tipo: string;
    mensaje: string;
    estado: "Enviado" | "Fallido";
    error_interno: string | null;
    enviado_at: string;
  }
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [logs, setLogs] = useState<WhatsAppLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [expandedLogIds, setExpandedLogIds] = useState<number[]>([]);

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await apiFetch<{ logs: WhatsAppLog[] }>("/api/whatsapp/logs");
      setLogs(res.logs || []);
    } catch (err: any) {
      toast.error("Error al cargar el historial de envíos.");
    } finally {
      setLoadingLogs(false);
    }
  };

  const toggleExpandLog = (id: number) => {
    if (expandedLogIds.includes(id)) {
      setExpandedLogIds(expandedLogIds.filter((logId) => logId !== id));
    } else {
      setExpandedLogIds([...expandedLogIds, id]);
    }
  };

  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [sendingCoordinatorTest, setSendingCoordinatorTest] = useState(false);
  const [coordinatorTestMessage, setCoordinatorTestMessage] = useState("");

  // WhatsApp test message for Art Manager
  const [artesTestMessage, setArtesTestMessage] = useState("");
  const [sendingArtesTest, setSendingArtesTest] = useState(false);

  // Coordinadores (Fase 2)
  const [coordinadores, setCoordinadores] = useState<Coordinador[]>([]);
  const [grupoActual, setGrupoActual] = useState<GrupoActualResponse | null>(null);
  const [configRotacion, setConfigRotacion] = useState<ConfigRotacionCoordinadores>({ fecha_referencia: "", grupo_referencia: "A" });
  const [showCoordinadorForm, setShowCoordinadorForm] = useState(false);
  const [editingCoordinador, setEditingCoordinador] = useState<Coordinador | null>(null);
  const [coordinadorForm, setCoordinadorForm] = useState({ nombre: "", telefono: "", grupo: "A" });

  const handleSendCoordinatorTestMessage = async () => {
    if (!settings.coordinatorPhone) {
      toast.error("Por favor, configura el teléfono del coordinador primero.");
      return;
    }
    if (!coordinatorTestMessage) {
      toast.error("Por favor, escribe un mensaje de prueba.");
      return;
    }
    setSendingCoordinatorTest(true);
    try {
      const res = await apiFetch<{ success: boolean }>("/api/whatsapp/test", {
        method: "POST",
        body: JSON.stringify({
          phone: settings.coordinatorPhone,
          message: coordinatorTestMessage,
        }),
      });
      if (res.success) {
        toast.success("¡Mensaje de prueba enviado exitosamente al Coordinador!");
        setCoordinatorTestMessage("");
        fetchWhatsAppStatus();
      } else {
        toast.error("No se pudo enviar el mensaje. Verifica que el WhatsApp esté conectado.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error al enviar mensaje de prueba.");
    } finally {
      setSendingCoordinatorTest(false);
    }
  };

  const handleSendArtesTestMessage = async () => {
    if (!settings.telefonoEncargadoArtes) {
      toast.error("Por favor, configura el teléfono del Encargado de Artes primero.");
      return;
    }
    if (!artesTestMessage) {
      toast.error("Por favor, escribe un mensaje de prueba.");
      return;
    }
    setSendingArtesTest(true);
    try {
      const res = await apiFetch<{ success: boolean }>("/api/whatsapp/test", {
        method: "POST",
        body: JSON.stringify({
          phone: settings.telefonoEncargadoArtes,
          message: artesTestMessage,
        }),
      });
      if (res.success) {
        toast.success("¡Mensaje de prueba enviado exitosamente al Encargado de Artes!");
        setArtesTestMessage("");
        fetchWhatsAppStatus();
      } else {
        toast.error("No se pudo enviar el mensaje. Verifica que el WhatsApp esté conectado.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error al enviar mensaje de prueba.");
    } finally {
      setSendingArtesTest(false);
    }
  };

  const user = getAuthUser();
  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  async function handleToggleCierreAutomatico(servicio: Servicio) {
    try {
      const updated = await updateServicio(servicio.id, {
        nombre: servicio.nombre,
        diaSemana: servicio.diaSemana,
        hora: servicio.hora,
        tipo: servicio.tipo,
        fechaEspecial: servicio.fechaEspecial || null,
        duracionMinutos: servicio.duracionMinutos,
        estado: servicio.estado,
        cierreAutomatico: servicio.cierreAutomatico === false ? true : false,
      });
      setServicios((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(updated.cierreAutomatico ? "Cierre automático activado." : "Cierre automático desactivado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar el servicio.");
    }
  }

  const fetchWhatsAppStatus = async () => {
    if (!hasAccess) return;
    try {
      const data = await apiFetch<WhatsAppStatus>("/api/whatsapp/status");
      setWhatsappStatus(data);
    } catch (err) {
      console.error("Error al obtener estado de WhatsApp:", err);
    }
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone || !testMessage) {
      toast.error("Por favor ingresa un teléfono y un mensaje.");
      return;
    }
    setSendingTest(true);
    try {
      const res = await apiFetch<{ success: boolean }>("/api/whatsapp/test", {
        method: "POST",
        body: JSON.stringify({ phone: testPhone, message: testMessage }),
      });
      if (res.success) {
        toast.success("¡Mensaje de prueba enviado exitosamente!");
        setTestMessage("");
        fetchWhatsAppStatus();
      } else {
        toast.error("No se pudo enviar el mensaje. Verifica que el WhatsApp esté conectado.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error al enviar mensaje de prueba.");
    } finally {
      setSendingTest(false);
    }
  };

  const handleDesvincular = async () => {
    if (!window.confirm("¿Estás seguro de que deseas desvincular este número de WhatsApp? Se cerrará la sesión actual.")) {
      return;
    }
    setUnlinking(true);
    try {
      const res = await apiFetch<{ success: boolean }>("/api/whatsapp/desvincular", {
        method: "POST",
      });
      if (res.success) {
        toast.success("WhatsApp desvinculado con éxito.");
        setShowQr(false);
        fetchWhatsAppStatus();
      } else {
        toast.error("No se pudo desvincular. Intenta de nuevo.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error al desvincular WhatsApp.");
    } finally {
      setUnlinking(false);
    }
  };

  useEffect(() => {
    if (!hasAccess) return;
    fetchWhatsAppStatus();
    const interval = setInterval(fetchWhatsAppStatus, 10000);
    return () => clearInterval(interval);
  }, [hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
    async function loadData() {
      try {
        setLoading(true);
        const [settingsData, birthdaysData, catalogsData, serviciosData, coordinadoresData, grupoActualData, configRotacionData] = await Promise.all([
          getNotificationSettings(),
          // getUpcomingBirthdays(30), // Comentado: sección "Próximos cumpleaños" oculta en UI
          Promise.resolve<UpcomingBirthday[]>([]),
          getCatalogSettings(),
          getServicios({ estado: "todos" }),
          getCoordinadores().catch(() => []),
          getGrupoActual().catch(() => ({ grupo: "A", coordinadores: [] })),
          getConfigRotacion().catch(() => ({ fecha_referencia: "", grupo_referencia: "A" })),
        ]);

        setSettings({ ...defaultSettings, ...settingsData });
        // setBirthdays(birthdaysData); // Comentado: sección "Próximos cumpleaños" oculta en UI
        setCatalogs(normalizeCatalogs(catalogsData));
        setServicios(serviciosData);
        setCoordinadores(coordinadoresData);
        setGrupoActual(grupoActualData);
        setConfigRotacion(configRotacionData);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "No se pudo cargar la configuracion.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  async function handleSaveNotifications() {
    try {
      const saved = await updateNotificationSettings(settings);
      setSettings({ ...defaultSettings, ...saved });
      toast.success("Configuracion de recordatorios guardada.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar la configuracion.");
    }
  }

  async function handleSaveCatalogs() {
    try {
      const saved = await updateCatalogSettings(catalogs);
      setCatalogs(normalizeCatalogs(saved));
      // Save WhatsApp groups per aula (sequential to avoid race conditions in JSONB)
      const wg = catalogs.whatsappGroups || {};
      for (const [aula, groupId] of Object.entries(wg)) {
        await setWhatsAppGroup(aula, groupId || "");
      }
      toast.success("Catalogos guardados correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron guardar los catalogos.");
    }
  }

  function editService(servicio: Servicio) {
    setEditingServiceId(servicio.id);
    setServiceForm({
      nombre: servicio.nombre,
      diaSemana: servicio.diaSemana,
      hora: servicio.hora,
      tipo: servicio.tipo,
      fechaEspecial: servicio.fechaEspecial || null,
      duracionMinutos: servicio.duracionMinutos || 90,
      cierreAutomatico: servicio.cierreAutomatico !== false,
      estado: servicio.estado,
    });
  }

  function resetServiceForm() {
    setEditingServiceId(null);
    setServiceForm(emptyServiceForm);
  }

  async function handleSaveService() {
    try {
      const payload = {
        ...serviceForm,
        fechaEspecial: serviceForm.tipo === "especial" ? serviceForm.fechaEspecial : null,
      };

      if (editingServiceId) {
        const updated = await updateServicio(editingServiceId, payload);
        setServicios((current) => current.map((servicio) => (servicio.id === updated.id ? updated : servicio)));
        toast.success("Servicio actualizado.");
      } else {
        const created = await createServicio(payload);
        setServicios((current) => [...current, created]);
        toast.success("Servicio agregado.");
      }

      resetServiceForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el servicio.");
    }
  }

  async function toggleService(servicio: Servicio) {
    try {
      const updated = await updateServicio(servicio.id, {
        nombre: servicio.nombre,
        diaSemana: servicio.diaSemana,
        hora: servicio.hora,
        tipo: servicio.tipo,
        fechaEspecial: servicio.fechaEspecial || null,
        estado: servicio.estado === "activo" ? "inactivo" : "activo",
      });
      setServicios((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(updated.estado === "activo" ? "Servicio activado." : "Servicio desactivado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar el servicio.");
    }
  }

  // ── Coordinadores handlers ──
  const loadCoordinadoresData = async () => {
    try {
      const [coords, grupo, config] = await Promise.all([
        getCoordinadores(),
        getGrupoActual(),
        getConfigRotacion(),
      ]);
      setCoordinadores(coords);
      setGrupoActual(grupo);
      setConfigRotacion(config);
    } catch (err) {
      toast.error("Error al cargar datos de coordinadores.");
    }
  };

  const handleSaveCoordinador = async () => {
    if (!coordinadorForm.nombre || !coordinadorForm.telefono) {
      toast.error("Nombre y teléfono son obligatorios.");
      return;
    }
    try {
      if (editingCoordinador) {
        await updateCoordinador(editingCoordinador.id, { ...coordinadorForm, activo: editingCoordinador.activo });
        toast.success("Coordinador actualizado.");
      } else {
        await createCoordinador(coordinadorForm);
        toast.success("Coordinador creado.");
      }
      setShowCoordinadorForm(false);
      setEditingCoordinador(null);
      setCoordinadorForm({ nombre: "", telefono: "", grupo: "A" });
      await loadCoordinadoresData();
    } catch (err: any) {
      toast.error(err.message || "Error al guardar coordinador.");
    }
  };

  const handleEditCoordinador = (coord: Coordinador) => {
    setEditingCoordinador(coord);
    setCoordinadorForm({ nombre: coord.nombre, telefono: coord.telefono, grupo: coord.grupo });
    setShowCoordinadorForm(true);
  };

  const handleDeleteCoordinador = async (id: number) => {
    if (!window.confirm("¿Desactivar este coordinador?")) return;
    try {
      await deleteCoordinador(id);
      toast.success("Coordinador desactivado.");
      await loadCoordinadoresData();
    } catch (err: any) {
      toast.error(err.message || "Error al desactivar coordinador.");
    }
  };

  async function handleSyncCalendar() {
    try {
      const result = await syncBirthdayCalendar();
      toast.success(`Cumpleanos sincronizados: ${result.synced}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo sincronizar Google Calendar.");
    }
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader title="Parametrizacion" description="Administra catalogos base, recordatorios y sincronizacion con Google Calendar" />

      <div className="max-w-5xl space-y-6">
        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Servicios</h3>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="overflow-hidden rounded-lg border border-border/50">
              <div className="grid grid-cols-[1.5fr_1fr_0.8fr_1.1fr_0.8fr_auto] gap-3 border-b border-border/50 bg-muted/50 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground">
                <span>Nombre</span>
                <span>Dia</span>
                <span>Hora</span>
                <span>Cierre auto.</span>
                <span>Estado</span>
                <span className="text-right">Acciones</span>
              </div>
              <div className="divide-y divide-border/30">
                {servicios.map((servicio) => (
                  <div key={servicio.id} className="grid grid-cols-[1.5fr_1fr_0.8fr_1.1fr_0.8fr_auto] items-center gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{servicio.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {servicio.tipo === "especial" ? `Especial ${servicio.fechaEspecial || ""}` : "Regular"}
                      </p>
                    </div>
                    <span className="text-sm capitalize text-muted-foreground">{servicio.diaSemana}</span>
                    <span className="text-sm text-muted-foreground">{servicio.hora}</span>
                    <div>
                      <Switch
                        checked={servicio.cierreAutomatico !== false}
                        disabled={!canEdit}
                        onCheckedChange={() => handleToggleCierreAutomatico(servicio)}
                      />
                    </div>
                    <Badge variant={servicio.estado === "activo" ? "default" : "secondary"}>{servicio.estado}</Badge>
                    <div className="flex justify-end gap-1">
                      <Button type="button" variant="ghost" size="icon" onClick={() => editService(servicio)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => toggleService(servicio)}>
                        {servicio.estado === "activo" ? "Desactivar" : "Activar"}
                      </Button>
                    </div>
                  </div>
                ))}
                {!loading && servicios.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">No hay servicios registrados.</p>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border/50 p-4">
              <Label>{editingServiceId ? "Editar servicio" : "Nuevo servicio"}</Label>
              <Input value={serviceForm.nombre} onChange={(e) => setServiceForm({ ...serviceForm, nombre: e.target.value })} placeholder="Ej. Domingo 8AM" />
              <div className="grid grid-cols-2 gap-3 items-center">
                <Select value={serviceForm.diaSemana} onValueChange={(value) => setServiceForm({ ...serviceForm, diaSemana: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {diasSemana.map((dia) => (
                      <SelectItem key={dia} value={dia} className="capitalize">{dia}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="time" value={serviceForm.hora} onChange={(e) => setServiceForm({ ...serviceForm, hora: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase">Duracion (min)</Label>
                  <Input type="number" value={serviceForm.duracionMinutos} onChange={(e) => setServiceForm({ ...serviceForm, duracionMinutos: Number(e.target.value) || 0 })} />
                </div>
                <Select value={serviceForm.tipo} onValueChange={(value) => setServiceForm({ ...serviceForm, tipo: value as Servicio["tipo"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="regular">Regular</SelectItem>
                    <SelectItem value="especial">Especial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center pt-1">
                <Select value={serviceForm.estado} onValueChange={(value) => setServiceForm({ ...serviceForm, estado: value as Servicio["estado"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="activo">Activo</SelectItem>
                    <SelectItem value="inactivo">Inactivo</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-2">
                  <Switch
                    id="form-cierre-auto"
                    checked={serviceForm.cierreAutomatico !== false}
                    onCheckedChange={(checked) => setServiceForm({ ...serviceForm, cierreAutomatico: checked })}
                    disabled={!canEdit}
                  />
                  <Label htmlFor="form-cierre-auto" className="text-xs cursor-pointer">Cierre auto.</Label>
                </div>
              </div>
              {serviceForm.tipo === "especial" && (
                <Input type="date" value={serviceForm.fechaEspecial || ""} onChange={(e) => setServiceForm({ ...serviceForm, fechaEspecial: e.target.value })} />
              )}
              <div className="flex gap-2">
                <Button onClick={handleSaveService} className="flex-1 gap-2">
                  <Save className="h-4 w-4" /> {editingServiceId ? "Guardar" : "Agregar"}
                </Button>
                {editingServiceId && (
                  <Button type="button" variant="outline" onClick={resetServiceForm}>
                    Cancelar
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <Settings className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Catalogos del sistema</h3>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-border/50 p-4">
              <div className="flex items-center justify-between">
                <Label>Aulas</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setCatalogs({ ...catalogs, aulas: [...catalogs.aulas, ""] })}>
                  <Plus className="mr-2 h-4 w-4" /> Agregar
                </Button>
              </div>
              {catalogs.aulas.map((aula, index) => (
                <div key={`aula-${index}`} className="flex gap-2 items-center">
                  <Input value={aula} onChange={(e) => setCatalogs({ ...catalogs, aulas: updateCatalogList(catalogs.aulas, index, e.target.value) })} placeholder="Ej. 3-6" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setCatalogs({ ...catalogs, aulas: (Array.isArray(catalogs.aulas) ? catalogs.aulas : []).filter((_, itemIndex) => itemIndex !== index) })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-lg border border-border/50 p-4">
              <div className="flex items-center justify-between">
                <Label>Turnos / Grupos</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setCatalogs({ ...catalogs, turnos: [...catalogs.turnos, ""] })}>
                  <Plus className="mr-2 h-4 w-4" /> Agregar
                </Button>
              </div>
              {catalogs.turnos.map((turno, index) => (
                <div key={`turno-${index}`} className="flex gap-2 items-center">
                  <Input value={turno} onChange={(e) => setCatalogs({ ...catalogs, turnos: updateCatalogList(catalogs.turnos, index, e.target.value) })} placeholder="Ej. grupo-a" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setCatalogs({ ...catalogs, turnos: (Array.isArray(catalogs.turnos) ? catalogs.turnos : []).filter((_, itemIndex) => itemIndex !== index) })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-lg border border-border/50 p-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Roles de usuario</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setCatalogs({ ...catalogs, roles: [...catalogs.roles, ""] })}>
                  <Plus className="mr-2 h-4 w-4" /> Agregar
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2 items-center">
                {catalogs.roles.map((role, index) => (
                  <div key={`role-${index}`} className="flex gap-2 items-center">
                    <Input value={role} onChange={(e) => setCatalogs({ ...catalogs, roles: updateCatalogList(catalogs.roles, index, e.target.value) })} placeholder="Ej. supervisor" />
                    <Button type="button" variant="ghost" size="icon" onClick={() => setCatalogs({ ...catalogs, roles: (Array.isArray(catalogs.roles) ? catalogs.roles : []).filter((_, itemIndex) => itemIndex !== index) })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border/50 p-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Rangos de edades</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCatalogs({
                      ...catalogs,
                      edades: [...catalogs.edades, { label: "", min: 0, max: 0 }],
                    })
                  }
                >
                  <Plus className="mr-2 h-4 w-4" /> Agregar
                </Button>
              </div>
              <div className="space-y-3">
                {catalogs.edades.map((edad, index) => (
                  <div key={`edad-${index}`} className="grid gap-3 items-center rounded-lg border border-border/50 p-3 md:grid-cols-[2fr_1fr_1fr_auto]">
                    <Input
                      value={edad.label}
                      onChange={(e) => setCatalogs({ ...catalogs, edades: updateAgeRange(catalogs.edades, index, { label: e.target.value }) })}
                      placeholder="Ej. 3-6 años"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={edad.min}
                      onChange={(e) => setCatalogs({ ...catalogs, edades: updateAgeRange(catalogs.edades, index, { min: Number(e.target.value) || 0 }) })}
                      placeholder="Min"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={edad.max}
                      onChange={(e) => setCatalogs({ ...catalogs, edades: updateAgeRange(catalogs.edades, index, { max: Number(e.target.value) || 0 }) })}
                      placeholder="Max"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => setCatalogs({ ...catalogs, edades: (Array.isArray(catalogs.edades) ? catalogs.edades : []).filter((_, itemIndex) => itemIndex !== index) })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border/50 p-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Grupos de WhatsApp por Aula</Label>
              </div>
              <p className="text-xs text-muted-foreground">
                ID del grupo de WhatsApp para enviar invitaciones a los padres. Obten el ID desde el grupo de WhatsApp.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {catalogs.aulas.map((aula, index) => (
                  <div key={`wg-${index}`} className="space-y-1.5">
                    <Label className="text-xs font-medium">{aula}</Label>
                    <Input
                      value={catalogs.whatsappGroups?.[aula] || ""}
                      onChange={(e) =>
                        setCatalogs({
                          ...catalogs,
                          whatsappGroups: {
                            ...catalogs.whatsappGroups,
                            [aula]: e.target.value,
                          },
                        })
                      }
                      placeholder="Ej. 1234567890-123456@g.us"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5">
            <Button onClick={handleSaveCatalogs} className="gap-2">
              <Save className="h-4 w-4" /> Guardar Catalogos
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Recordatorios</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Notificacion dentro de la app</p>
                <p className="text-xs text-muted-foreground">Mostrar proximos cumpleanos al equipo dentro del sistema.</p>
              </div>
              <Switch checked={settings.appEnabled} onCheckedChange={(value) => setSettings({ ...settings, appEnabled: value })} />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Notificaciones Push (Nativas al celular)</p>
                <p className="text-xs text-muted-foreground">Recibir notificaciones en tu dispositivo cuando tengas mensajes nuevos o eventos importantes.</p>
              </div>
              <Switch
                checked={localStorage.getItem("cch_push_enabled") !== "false"}
                onCheckedChange={async (value) => {
                  localStorage.setItem("cch_push_enabled", String(value));
                  if (value) {
                    try {
                      const { getVapidPublicKey, subscribePush } = await import("@/lib/api");
                      const permission = await Notification.requestPermission();
                      if (permission === "granted") {
                        const registration = await navigator.serviceWorker.register("/sw.js");
                        const { publicKey } = await getVapidPublicKey();
                        const sub = await registration.pushManager.subscribe({
                          userVisibleOnly: true,
                          applicationServerKey: publicKey,
                        });
                        const subInfo = { endpoint: sub.endpoint, keys: await sub.toJSON() as any };
                        await subscribePush(subInfo.endpoint, subInfo.keys, navigator.userAgent);
                        toast.success("Notificaciones push activadas.");
                      } else {
                        toast.error("Permiso de notificaciones denegado.");
                      }
                    } catch (err: any) {
                      toast.error("Error al activar notificaciones push.");
                    }
                  }
                }}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Google Calendar</p>
                <p className="text-xs text-muted-foreground">Sincronizar cumpleanos anuales al calendario.</p>
              </div>
              <Switch checked={settings.googleCalendarEnabled} onCheckedChange={(value) => setSettings({ ...settings, googleCalendarEnabled: value })} />
            </div>

            <div className="space-y-2 border-t border-border/50 pt-4">
              <Label>Dias antes para avisar</Label>
              <Input
                type="number"
                min={0}
                value={settings.daysBefore}
                onChange={(e) => setSettings({ ...settings, daysBefore: Number(e.target.value) || 0 })}
              />
            </div>
          </div>

          <div className="mt-5">
            <Button onClick={handleSaveNotifications} className="gap-2">
              <Save className="h-4 w-4" /> Guardar Configuracion
            </Button>
          </div>
        </div>

        {/* ── COORDINADORES (Fase 2) ── */}
        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Coordinadores (Rotación Semanal)</h3>
            {grupoActual && (
              <Badge variant="default" className="ml-2 bg-blue-500 text-white">
                Grupo activo hoy: {grupoActual.grupo}
              </Badge>
            )}
          </div>

          <div className="space-y-4">
            {/* Grupos grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {['A', 'B', 'C', 'D'].map((grupo) => {
                const coords = coordinadores.filter((c) => c.grupo === grupo && c.activo);
                const isActiveGroup = grupoActual?.grupo === grupo;
                return (
                  <div key={grupo} className={`rounded-lg border p-3 ${isActiveGroup ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/30' : 'border-border/50'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className={`font-bold text-lg ${isActiveGroup ? 'text-blue-600 dark:text-blue-400' : ''}`}>
                        Grupo {grupo}
                        {isActiveGroup && <span className="ml-1 text-xs font-normal text-blue-500">(hoy)</span>}
                      </span>
                    </div>
                    {coords.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Sin coordinadores activos</p>
                    ) : (
                      <ul className="space-y-1">
                        {coords.map((c) => (
                          <li key={c.id} className="flex items-center justify-between text-sm">
                            <span className="truncate">{c.nombre}</span>
                            <span className="text-xs text-muted-foreground ml-1">{c.telefono}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Formulario agregar/editar coordinador */}
            {showCoordinadorForm && (
              <div className="rounded-lg border border-border/50 p-4 space-y-3">
                <h4 className="text-sm font-medium">{editingCoordinador ? "Editar Coordinador" : "Agregar Coordinador"}</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Nombre</Label>
                    <Input
                      value={coordinadorForm.nombre}
                      onChange={(e) => setCoordinadorForm({ ...coordinadorForm, nombre: e.target.value })}
                      placeholder="Nombre del coordinador"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Teléfono</Label>
                    <Input
                      value={coordinadorForm.telefono}
                      onChange={(e) => setCoordinadorForm({ ...coordinadorForm, telefono: e.target.value })}
                      placeholder="Ej. 50576886324"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Grupo</Label>
                    <Select
                      value={coordinadorForm.grupo}
                      onValueChange={(v) => setCoordinadorForm({ ...coordinadorForm, grupo: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {['A', 'B', 'C', 'D'].map((g) => (
                          <SelectItem key={g} value={g}>Grupo {g}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => { setShowCoordinadorForm(false); setEditingCoordinador(null); setCoordinadorForm({ nombre: "", telefono: "", grupo: "A" }); }}
                  >
                    Cancelar
                  </Button>
                  <Button type="button" size="sm" onClick={handleSaveCoordinador}>
                    {editingCoordinador ? "Actualizar" : "Agregar"}
                  </Button>
                </div>
              </div>
            )}

            {/* Lista completa de coordinadores */}
            <div className="overflow-hidden rounded-lg border border-border/50">
              <div className="grid grid-cols-[1fr_1fr_0.5fr_0.5fr_auto] gap-3 border-b border-border/50 bg-muted/50 px-4 py-2 text-xs font-semibold uppercase text-muted-foreground">
                <span>Nombre</span>
                <span>Teléfono</span>
                <span>Grupo</span>
                <span>Estado</span>
                <span className="text-right">Acciones</span>
              </div>
              <div className="divide-y divide-border/30">
                {coordinadores.length === 0 && (
                  <div className="px-4 py-3 text-sm text-muted-foreground">No hay coordinadores registrados.</div>
                )}
                {coordinadores.map((coord) => (
                  <div key={coord.id} className="grid grid-cols-[1fr_1fr_0.5fr_0.5fr_auto] items-center gap-3 px-4 py-2">
                    <span className="text-sm font-medium">{coord.nombre}</span>
                    <span className="text-sm text-muted-foreground">{coord.telefono}</span>
                    <Badge variant={grupoActual?.grupo === coord.grupo ? "default" : "secondary"} className="w-fit">
                      {coord.grupo}
                    </Badge>
                    <Badge variant={coord.activo ? "default" : "secondary"} className="w-fit">
                      {coord.activo ? "Activo" : "Inactivo"}
                    </Badge>
                    <div className="flex justify-end gap-1">
                      <Button type="button" variant="ghost" size="icon" onClick={() => handleEditCoordinador(coord)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      {coord.activo && (
                        <Button type="button" variant="ghost" size="icon" onClick={() => handleDeleteCoordinador(coord.id)}>
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              {!showCoordinadorForm && (
                <Button type="button" variant="outline" size="sm" onClick={() => { setShowCoordinadorForm(true); setEditingCoordinador(null); setCoordinadorForm({ nombre: "", telefono: "", grupo: "A" }); }}>
                  <Plus className="h-3 w-3 mr-1" /> Agregar Coordinador
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={loadCoordinadoresData}>
                Refrescar
              </Button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground">Integración WhatsApp (Baileys Gratuito)</h3>
            </div>
            {whatsappStatus && (
              <Badge variant={whatsappStatus.connected ? "default" : "secondary"} className={whatsappStatus.connected ? "bg-emerald-500 text-white" : "bg-destructive text-white"}>
                {whatsappStatus.connected ? (
                  <span>🟢 Conectado {whatsappStatus.phone ? `como ${whatsappStatus.phone}` : ""}</span>
                ) : (
                  <span>🔴 Desconectado</span>
                )}
              </Badge>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Habilitar WhatsApp</p>
                <p className="text-xs text-muted-foreground">Enviar notificaciones de cumpleaños y transición de aula vía WhatsApp.</p>
              </div>
              <Switch checked={settings.wasenderEnabled} onCheckedChange={(value) => setSettings({ ...settings, wasenderEnabled: value })} />
            </div>

            <div className="space-y-2">
              <Label>Teléfono del Coordinador (Notificaciones de Niños)</Label>
              <p className="text-xs text-muted-foreground">
                {grupoActual ? `Grupo actual de turno: ${grupoActual.grupo} (${grupoActual.coordinadores.map(c => c.nombre).join(", ") || "sin coordinadores"})` : ""}
              </p>
              <Input
                value={settings.coordinatorPhone}
                onChange={(e) => setSettings({ ...settings, coordinatorPhone: e.target.value })}
                placeholder="Ej. 50576886324"
                className="flex-1"
              />
              {whatsappStatus?.connected && (
                <div className="flex gap-2 mt-2">
                  <Input
                    value={coordinatorTestMessage}
                    onChange={(e) => setCoordinatorTestMessage(e.target.value)}
                    placeholder="Escribe el mensaje de prueba para el coordinador..."
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSendCoordinatorTestMessage}
                    disabled={sendingCoordinatorTest}
                  >
                    {sendingCoordinatorTest ? "Enviando..." : "Enviar prueba"}
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Teléfono del Encargado de Artes (Cumpleaños de Maestros/Staff)</Label>
              <p className="text-xs text-muted-foreground">Recibe notificación cuando un maestro, staff o coordinador cumple años.</p>
              <Input
                value={settings.telefonoEncargadoArtes}
                onChange={(e) => setSettings({ ...settings, telefonoEncargadoArtes: e.target.value })}
                placeholder="Ej. 50576886324"
              />
              {whatsappStatus?.connected && (
                <div className="flex gap-2 mt-2">
                  <Input
                    value={artesTestMessage}
                    onChange={(e) => setArtesTestMessage(e.target.value)}
                    placeholder="Escribe el mensaje de prueba para el Encargado de Artes..."
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSendArtesTestMessage}
                    disabled={sendingArtesTest}
                  >
                    {sendingArtesTest ? "Enviando..." : "Enviar prueba"}
                  </Button>
                </div>
              )}
            </div>

            {/* QR Code and Connection Actions */}
            <div className="border-t border-border/50 pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium text-foreground">Estado de Conexión</h4>
                <div className="flex gap-2">
                  {!whatsappStatus?.connected && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowQr(!showQr)}
                    >
                      {showQr ? "Ocultar QR" : "Vincular WhatsApp / Escanear QR"}
                    </Button>
                  )}
                  {whatsappStatus?.connected && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={handleDesvincular}
                      disabled={unlinking}
                    >
                      {unlinking ? "Desvinculando..." : "Desvincular WhatsApp"}
                    </Button>
                  )}
                </div>
              </div>

              {whatsappStatus?.connected ? (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 text-emerald-800 dark:text-emerald-300 text-sm animate-fade-in">
                  <p className="font-semibold">¡Línea vinculada correctamente!</p>
                  <p className="text-xs mt-1">El servidor está conectado directamente a WhatsApp Web.</p>
                  <div className="mt-2 text-xs flex items-center justify-between font-semibold flex-wrap gap-2">
                    <span>Límite Diario: {whatsappStatus.sentToday} / {whatsappStatus.dailyLimit} mensajes enviados hoy.</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1 border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      onClick={() => {
                        setHistoryDialogOpen(true);
                        fetchLogs();
                      }}
                    >
                      <History className="h-3 w-3" />
                      Ver Historial de Envíos
                    </Button>
                  </div>
                </div>
              ) : showQr ? (
                whatsappStatus?.qr ? (
                  <div className="flex flex-col items-center justify-center p-4 bg-muted/50 rounded-lg border border-border animate-fade-in">
                    <p className="text-sm font-medium text-foreground text-center mb-2">Escanea este código QR desde WhatsApp para vincular la cuenta:</p>
                    <img src={whatsappStatus.qr} alt="WhatsApp QR Code" className="w-64 h-64 border border-border bg-white rounded-lg p-2 shadow-sm" />
                    <p className="text-xs text-muted-foreground text-center mt-2 animate-pulse">
                      Abra WhatsApp en su teléfono &gt; Configuración &gt; Dispositivos vinculados &gt; Vincular dispositivo.
                    </p>
                  </div>
                ) : (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 text-amber-800 dark:text-amber-300 text-sm animate-fade-in">
                    <p className="font-semibold">Generando código QR...</p>
                    <p className="text-xs mt-1">Si es la primera vez o se acaba de iniciar, puede demorar unos segundos en generar el código QR.</p>
                  </div>
                )
              ) : null}
            </div>

            {/* Manual test Form */}
            {whatsappStatus?.connected && (
              <div className="border-t border-border/50 pt-4 space-y-3 animate-fade-in">
                <h4 className="text-sm font-medium text-foreground">Enviar Mensaje de Prueba Manual</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Número del Destinatario (ej. 50212345678)</Label>
                    <Input
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="Código de país + número"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Mensaje</Label>
                    <Input
                      value={testMessage}
                      onChange={(e) => setTestMessage(e.target.value)}
                      placeholder="Escribe un mensaje de prueba"
                    />
                  </div>
                </div>
                <Button onClick={handleSendTestMessage} variant="secondary" size="sm" disabled={sendingTest}>
                  {sendingTest ? "Enviando..." : "Enviar Mensaje de Prueba"}
                </Button>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-border/50 pt-4">
            <Button onClick={handleSaveNotifications} className="gap-2">
              <Save className="h-4 w-4" /> Guardar Configuración de WhatsApp
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Google Calendar</h3>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Calendar ID</Label>
              <Input value={settings.googleCalendarId} onChange={(e) => setSettings({ ...settings, googleCalendarId: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Service Account JSON</Label>
              <textarea
                className="min-h-44 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={settings.googleServiceAccountJson}
                onChange={(e) => setSettings({ ...settings, googleServiceAccountJson: e.target.value })}
                placeholder="Pega aqui el JSON completo de la service account"
              />
            </div>
          </div>
          <div className="mt-5">
            <Button variant="outline" onClick={handleSyncCalendar}>
              Sincronizar Google Calendar
            </Button>
          </div>
        </div>

        {/* 🔽 Comentado: sección "Próximos cumpleaños" oculta en UI (reactivar descomentando)
        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm animate-fade-in">
          <div className="mb-4 flex items-center gap-2">
            <Settings className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Proximos cumpleanos</h3>
          </div>
          <div className="space-y-3">
            {birthdays.map((birthday) => (
              <div key={`${birthday.entityType}-${birthday.entityId}`} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{birthday.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {birthday.entityType === "maestro" ? `Maestro ${birthday.grupo || ""}` : "Staff"} - {birthday.nextBirthday}
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  {birthday.daysUntil === 0 ? "Hoy" : `${birthday.daysUntil} dia(s)`}
                </p>
              </div>
            ))}
            {!loading && birthdays.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay cumpleanos proximos registrados.</p>
            )}
          </div>
        </div>
        */}
      </div>

      {/* Dialog para el Historial de Envíos */}
      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Historial de Envíos de WhatsApp
            </DialogTitle>
            <DialogDescription className="sr-only">Historial de mensajes enviados a través de la integración de WhatsApp</DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <p className="text-xs text-muted-foreground mb-4">
              Revisa los últimos 50 mensajes procesados por la integración de WhatsApp. Los mensajes con error se pueden expandir para ver detalles técnicos.
            </p>

            {loadingLogs ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
                <span className="text-sm text-muted-foreground">Cargando registros...</span>
              </div>
            ) : logs.length === 0 ? (
              <div className="text-center py-12 text-sm text-muted-foreground border border-dashed rounded-lg">
                No se encontraron registros de envíos en el historial.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-border/50">
                <div className="grid grid-cols-[1.5fr_1.2fr_1fr_1fr_auto] gap-2 border-b border-border/50 bg-muted/50 px-4 py-2 text-xs font-semibold uppercase text-muted-foreground">
                  <span>Fecha y Hora</span>
                  <span>Destinatario</span>
                  <span>Tipo</span>
                  <span>Estado</span>
                  <span className="w-8"></span>
                </div>
                <div className="divide-y divide-border/30 max-h-[50vh] overflow-y-auto">
                  {logs.map((log) => {
                    const isExpanded = expandedLogIds.includes(log.id);
                    const hasError = log.estado === "Fallido" && log.error_interno;
                    return (
                      <div key={log.id} className="flex flex-col">
                        <div
                          className={`grid grid-cols-[1.5fr_1.2fr_1fr_1fr_auto] items-center gap-2 px-4 py-2.5 text-sm transition-colors ${
                            hasError ? "cursor-pointer hover:bg-muted/30" : ""
                          }`}
                          onClick={() => hasError && toggleExpandLog(log.id)}
                        >
                          <span className="text-xs text-muted-foreground">
                            {new Date(log.enviado_at).toLocaleString("es-ES", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })}
                          </span>
                          <span className="font-mono text-xs">{log.telefono}</span>
                          <span>
                            <Badge variant="outline" className="text-[10px] font-normal px-2 py-0.5">
                              {log.tipo}
                            </Badge>
                          </span>
                          <div>
                            <Badge
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                log.estado === "Enviado"
                                  ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 hover:bg-emerald-500/10"
                                  : "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10"
                              }`}
                              variant="outline"
                            >
                              {log.estado}
                            </Badge>
                          </div>
                          <div className="w-8 flex justify-end">
                            {hasError && (
                              isExpanded ? (
                                <ChevronUp className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              )
                            )}
                          </div>
                        </div>

                        {/* Expanded details */}
                        {isExpanded && hasError && (
                          <div className="px-4 pb-3 pt-1 bg-destructive/[0.02] border-t border-destructive/10 text-xs space-y-1.5 animate-fade-in">
                            <p className="font-semibold text-destructive">Detalle del Error:</p>
                            <pre className="bg-muted p-2 rounded text-[11px] font-mono text-foreground overflow-x-auto whitespace-pre-wrap break-all max-h-32">
                              {log.error_interno}
                            </pre>
                            <p className="font-semibold text-muted-foreground mt-2">Mensaje original:</p>
                            <p className="text-muted-foreground italic bg-muted/30 p-2 rounded border border-border/50">
                              {log.mensaje}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
