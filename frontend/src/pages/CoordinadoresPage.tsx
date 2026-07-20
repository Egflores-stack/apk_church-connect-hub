import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Phone, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createCoordinador,
  deleteCoordinador,
  getCoordinadores,
  getGrupoActual,
  updateCoordinador,
  getEncargadosFelicitacion,
  createEncargadoFelicitacion,
  updateEncargadoFelicitacion,
  deleteEncargadoFelicitacion,
  getTurnoEncargadoActual,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { Coordinador, Estado, EncargadoFelicitacion } from "@/types";
import { hasPermission, getDefaultRoute } from "@/lib/auth";

const GRUPOS = ['A', 'B', 'C', 'D'];

export default function CoordinadoresPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const hasAccess = hasPermission("settings.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [coordinadores, setCoordinadores] = useState<Coordinador[]>([]);
  const [grupoActual, setGrupoActual] = useState<string>("");
  const [encargados, setEncargados] = useState<EncargadoFelicitacion[]>([]);
  const [encargadoTurno, setEncargadoTurno] = useState<EncargadoFelicitacion | null>(null);
  const [loading, setLoading] = useState(true);

  // Coordinador dialog state
  const [coordDialogOpen, setCoordDialogOpen] = useState(false);
  const [editingCoordinador, setEditingCoordinador] = useState<Coordinador | null>(null);
  const [coordForm, setCoordForm] = useState({ nombre: "", telefono: "", grupo: "A" });

  // Encargado dialog state
  const [encDialogOpen, setEncDialogOpen] = useState(false);
  const [editingEncargado, setEditingEncargado] = useState<EncargadoFelicitacion | null>(null);
  const [encForm, setEncForm] = useState({ nombre: "", telefono: "", orden: 1 });

  useEffect(() => {
    if (hasAccess) {
      loadAll();
    }
  }, [hasAccess]);

  async function loadAll() {
    try {
      setLoading(true);
      const [coords, grupo, encs, turno] = await Promise.all([
        getCoordinadores().catch(() => []),
        getGrupoActual().catch(() => ({ grupo: "" })),
        getEncargadosFelicitacion().catch(() => []),
        getTurnoEncargadoActual().catch(() => null),
      ]);
      setCoordinadores(Array.isArray(coords) ? coords : []);
      setGrupoActual(grupo?.grupo || "");
      setEncargados(Array.isArray(encs) ? encs : []);
      setEncargadoTurno(turno);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron cargar los datos.");
    } finally {
      setLoading(false);
    }
  }

  const coordinadoresList = useMemo(() => (Array.isArray(coordinadores) ? coordinadores : []), [coordinadores]);
  const encargadosList = useMemo(() => (Array.isArray(encargados) ? encargados : []), [encargados]);
  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  const gruposConCoordinadores = useMemo(() => {
    return GRUPOS.map(g => ({
      grupo: g,
      miembros: coordinadoresList.filter(c => c.grupo === g && c.activo !== false),
      esTurno: grupoActual === g,
    }));
  }, [coordinadoresList, grupoActual]);

  // ── Coordinador CRUD ──

  function openCreateCoordinador() {
    setEditingCoordinador(null);
    setCoordForm({ nombre: "", telefono: "", grupo: "A" });
    setCoordDialogOpen(true);
  }

  function openEditCoordinador(c: Coordinador) {
    setEditingCoordinador(c);
    setCoordForm({ nombre: c.nombre, telefono: c.telefono, grupo: c.grupo });
    setCoordDialogOpen(true);
  }

  async function handleSaveCoordinador() {
    try {
      if (editingCoordinador) {
        const updated = await updateCoordinador(editingCoordinador.id, { ...coordForm, activo: true });
        setCoordinadores(current => (Array.isArray(current) ? current : []).map(c => c.id === updated.id ? updated : c));
        toast.success("Coordinador actualizado.");
      } else {
        const created = await createCoordinador(coordForm);
        setCoordinadores(current => [...(Array.isArray(current) ? current : []), created]);
        toast.success("Coordinador creado.");
      }
      setCoordDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el coordinador.");
    }
  }

  async function handleDeleteCoordinador(id: number) {
    try {
      await deleteCoordinador(id);
      setCoordinadores(current => (Array.isArray(current) ? current : []).filter(c => c.id !== id));
      toast.success("Coordinador desactivado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo desactivar el coordinador.");
    }
  }

  // ── Encargado CRUD ──

  function openCreateEncargado() {
    setEditingEncargado(null);
    const nextOrden = encargadosList.length > 0 ? Math.max(...encargadosList.map(e => e.orden)) + 1 : 1;
    setEncForm({ nombre: "", telefono: "", orden: nextOrden });
    setEncDialogOpen(true);
  }

  function openEditEncargado(e: EncargadoFelicitacion) {
    setEditingEncargado(e);
    setEncForm({ nombre: e.nombre, telefono: e.telefono, orden: e.orden });
    setEncDialogOpen(true);
  }

  async function handleSaveEncargado() {
    try {
      if (editingEncargado) {
        const updated = await updateEncargadoFelicitacion(editingEncargado.id, { ...encForm, activo: true });
        setEncargados(current => (Array.isArray(current) ? current : []).map(e => e.id === updated.id ? updated : e));
        toast.success("Encargado actualizado.");
      } else {
        const created = await createEncargadoFelicitacion(encForm);
        setEncargados(current => [...(Array.isArray(current) ? current : []), created]);
        toast.success("Encargado creado.");
      }
      setEncDialogOpen(false);
      // Refresh turno after changes
      const turno = await getTurnoEncargadoActual().catch(() => null);
      setEncargadoTurno(turno);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el encargado.");
    }
  }

  async function handleDeleteEncargado(id: number) {
    try {
      await deleteEncargadoFelicitacion(id);
      setEncargados(current => (Array.isArray(current) ? current : []).filter(e => e.id !== id));
      toast.success("Encargado desactivado.");
      const turno = await getTurnoEncargadoActual().catch(() => null);
      setEncargadoTurno(turno);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo desactivar el encargado.");
    }
  }

  if (!hasAccess) return null;

  return (
    <AppLayout>
      <PageHeader
        title="Coordinadores"
        description="Gestión de coordinadores y encargados de felicitación"
      />

      <Tabs defaultValue="coordinadores" className="space-y-6">
        <TabsList>
          <TabsTrigger value="coordinadores">Coordinadores (A/B/C/D)</TabsTrigger>
          <TabsTrigger value="felicitacion">Encargados de Felicitación</TabsTrigger>
        </TabsList>

        {/* ── TAB 1: Coordinadores ── */}
        <TabsContent value="coordinadores" className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">
                Grupo de turno esta semana:
              </span>
              {grupoActual ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                  <UserCheck className="h-4 w-4" />
                  Grupo {grupoActual}
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">Sin configurar</span>
              )}
            </div>
            {canEdit && (
              <Button onClick={openCreateCoordinador} className="gap-2">
                <Plus className="h-4 w-4" /> Nuevo Coordinador
              </Button>
            )}
          </div>

          {loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Cargando...</p>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
              {gruposConCoordinadores.map(({ grupo, miembros, esTurno }) => (
                <div key={grupo} className={`overflow-hidden rounded-xl border shadow-sm ${
                  esTurno ? "border-primary/50 bg-primary/[0.03]" : "border-border/50 bg-card"
                }`}>
                  <div className={`px-4 py-3 border-b ${
                    esTurno ? "border-primary/20 bg-primary/5" : "border-border/50 bg-muted/30"
                  }`}>
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">Grupo {grupo}</h3>
                      {esTurno && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          Turno actual
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="divide-y divide-border/30">
                    {miembros.length > 0 ? miembros.map(c => (
                      <div key={c.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <p className="text-sm font-medium">{c.nombre}</p>
                          {c.telefono && (
                            <a href={`tel:${c.telefono}`} className="flex items-center gap-1 text-xs text-primary hover:underline">
                              <Phone className="h-3 w-3" /> {c.telefono}
                            </a>
                          )}
                        </div>
                        {canEdit && (
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => openEditCoordinador(c)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleDeleteCoordinador(c.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )) : (
                      <p className="px-4 py-6 text-center text-xs text-muted-foreground">Sin coordinadores</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── TAB 2: Encargados de Felicitación ── */}
        <TabsContent value="felicitacion" className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">
                Encargado del mes actual:
              </span>
              {encargadoTurno ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-semibold text-emerald-600">
                  <UserCheck className="h-4 w-4" />
                  {encargadoTurno.nombre}
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">Sin configurar</span>
              )}
            </div>
            {canEdit && (
              <Button onClick={openCreateEncargado} className="gap-2">
                <Plus className="h-4 w-4" /> Nuevo Encargado
              </Button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
            {loading ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Cargando...</p>
            ) : encargadosList.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3">Nombre</th>
                      <th className="px-4 py-3">Teléfono</th>
                      <th className="px-4 py-3">Orden</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {encargadosList.map((e) => (
                      <tr key={e.id} className={`border-b border-border/30 hover:bg-muted/30 transition ${
                        encargadoTurno?.id === e.id ? "bg-emerald-500/5" : ""
                      }`}>
                        <td className="px-4 py-3 text-sm font-medium">
                          {e.nombre}
                          {encargadoTurno?.id === e.id && (
                            <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600">
                              Turno actual
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <a href={`tel:${e.telefono}`} className="flex items-center gap-1 text-primary hover:underline">
                            <Phone className="h-3 w-3" /> {e.telefono}
                          </a>
                        </td>
                        <td className="px-4 py-3 text-sm">{e.orden}</td>
                        <td className="px-4 py-3"><StatusBadge status={e.activo ? "activo" : "inactivo"} /></td>
                        <td className="px-4 py-3">
                          {canEdit && (
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={() => openEditEncargado(e)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleDeleteEncargado(e.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-16 text-center text-muted-foreground">No hay encargados de felicitación registrados.</p>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* ── Dialog: Coordinador ── */}
      <Dialog open={coordDialogOpen} onOpenChange={setCoordDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">{editingCoordinador ? "Editar Coordinador" : "Nuevo Coordinador"}</DialogTitle>
            <DialogDescription className="sr-only">{editingCoordinador ? "Formulario para editar los datos del coordinador" : "Formulario para agregar un nuevo coordinador"}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre completo</Label>
              <Input value={coordForm.nombre} onChange={(e) => setCoordForm({ ...coordForm, nombre: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Teléfono</Label>
              <Input value={coordForm.telefono} onChange={(e) => setCoordForm({ ...coordForm, telefono: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Grupo</Label>
              <Select value={coordForm.grupo} onValueChange={(value) => setCoordForm({ ...coordForm, grupo: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {GRUPOS.map(g => (
                    <SelectItem key={g} value={g}>Grupo {g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleSaveCoordinador} className="w-full">
              {editingCoordinador ? "Guardar Cambios" : "Crear Coordinador"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Encargado ── */}
      <Dialog open={encDialogOpen} onOpenChange={setEncDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">{editingEncargado ? "Editar Encargado" : "Nuevo Encargado"}</DialogTitle>
            <DialogDescription className="sr-only">{editingEncargado ? "Formulario para editar los datos del encargado de felicitación" : "Formulario para agregar un nuevo encargado de felicitación"}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre completo</Label>
              <Input value={encForm.nombre} onChange={(e) => setEncForm({ ...encForm, nombre: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Teléfono</Label>
              <Input value={encForm.telefono} onChange={(e) => setEncForm({ ...encForm, telefono: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Orden de rotación</Label>
              <Input type="number" min={1} value={encForm.orden} onChange={(e) => setEncForm({ ...encForm, orden: Number(e.target.value) })} />
            </div>
            <Button onClick={handleSaveEncargado} className="w-full">
              {editingEncargado ? "Guardar Cambios" : "Crear Encargado"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
