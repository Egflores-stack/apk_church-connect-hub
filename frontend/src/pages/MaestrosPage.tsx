import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Phone, Mail, Eye, User } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { PhotoUpload } from "@/components/shared/PhotoUpload";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createMaestro, deleteMaestro, getMaestros, updateMaestro } from "@/lib/api";
import { formatGrupoTrabajo, GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { useAuth } from "@/context/AuthContext";
import type { Estado, Maestro, Turno } from "@/types";
import { hasPermission, getDefaultRoute } from "@/lib/auth";

const emptyForm: Omit<Maestro, "id"> = {
  nombre: "",
  telefono: "",
  email: "",
  fechaCumpleanos: "",
  genero: "Varon",
  fotoUrl: "",
  grupo: "3-6",
  turno: "grupo-a",
  estado: "activo",
  esCoordinadorNinos: false,
  grupoRotacion: null,
};

export default function MaestrosPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const hasAccess = hasPermission("maestros.manage") || hasPermission("attendance.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editingMaestro, setEditingMaestro] = useState<Maestro | null>(null);
  const [viewingMaestro, setViewingMaestro] = useState<Maestro | null>(null);
  const [form, setForm] = useState<Omit<Maestro, "id">>(emptyForm);

  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  useEffect(() => {
    if (hasAccess) {
      loadMaestros();
    }
  }, [hasAccess]);

  async function loadMaestros() {
    try {
      setLoading(true);
      setMaestros(await getMaestros());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron cargar los maestros.");
    } finally {
      setLoading(false);
    }
  }

  const maestrosList = useMemo(() => (Array.isArray(maestros) ? maestros : []), [maestros]);

  const filtered = useMemo(
    () =>
      maestrosList.filter(
        (maestro) =>
          maestro.nombre.toLowerCase().includes(search.toLowerCase()) ||
          (maestro.email?.toLowerCase() || "").includes(search.toLowerCase()),
      ),
    [maestrosList, search],
  );

  function openCreate() {
    setEditingMaestro(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(maestro: Maestro) {
    setEditingMaestro(maestro);
    const initialFecha = maestro.fechaCumpleanos ? new Date(maestro.fechaCumpleanos).toISOString().slice(0, 10) : "";
    let normalizedGenero = maestro.genero;
    if (normalizedGenero === "M" || normalizedGenero === "Masculino" || normalizedGenero === "masculino" || normalizedGenero === "Varon") {
      normalizedGenero = "Varon";
    } else if (normalizedGenero === "F" || normalizedGenero === "Femenino" || normalizedGenero === "femenino" || normalizedGenero === "Mujer") {
      normalizedGenero = "Mujer";
    } else {
      normalizedGenero = "Varon";
    }
    setForm({
      nombre: maestro.nombre,
      telefono: maestro.telefono || "",
      email: maestro.email || "",
      fechaCumpleanos: initialFecha,
      genero: normalizedGenero,
      fotoUrl: maestro.fotoUrl || "",
      grupo: maestro.grupo || "3-6",
      turno: maestro.turno,
      estado: maestro.estado,
      esCoordinadorNinos: maestro.esCoordinadorNinos || false,
      grupoRotacion: maestro.grupoRotacion || null,
    });
    setDialogOpen(true);
  }

  function openView(maestro: Maestro) {
    setViewingMaestro(maestro);
    setViewDialogOpen(true);
  }

  async function handleSave() {
    try {
      if (editingMaestro) {
        const updated = await updateMaestro(editingMaestro.id, form);
        setMaestros((current) => (Array.isArray(current) ? current : []).map((item) => (item.id === updated.id ? updated : item)));
        toast.success("Maestro actualizado.");
      } else {
        const created = await createMaestro(form);
        setMaestros((current) => [created, ...(Array.isArray(current) ? current : [])]);
        toast.success("Maestro creado.");
      }

      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el maestro.");
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteMaestro(id);
      setMaestros((current) => (Array.isArray(current) ? current : []).filter((maestro) => maestro.id !== id));
      toast.success("Maestro eliminado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar el maestro.");
    }
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader
        title="Maestros"
        description="Gestion del equipo de maestros del ministerio"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Nuevo Maestro
          </Button>
        }
      />

      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar maestro..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
        {loading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Cargando...</p>
        ) : filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50 bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Aula</th>
                  <th className="px-4 py-3">Grupo</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((maestro) => (
                  <tr key={maestro.id} className="border-b border-border/30 hover:bg-muted/30 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 overflow-hidden">
                          {maestro.fotoUrl ? (
                            <img src={maestro.fotoUrl} alt={maestro.nombre} className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-xs font-bold text-primary">{maestro.nombre.charAt(0)}</span>
                          )}
                        </div>
                        <span className="text-sm font-medium">{maestro.nombre}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">Aula {maestro.grupo || "—"}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{formatGrupoTrabajo(maestro.turno)}</td>
                    <td className="px-4 py-3 text-sm">
                      <div className="space-y-1">
                        {maestro.email && (
                          <a href={`mailto:${maestro.email}`} className="flex items-center gap-2 text-primary hover:underline">
                            <Mail className="h-3 w-3" /> {maestro.email}
                          </a>
                        )}
                        {maestro.telefono && (
                          <a href={`tel:${maestro.telefono}`} className="flex items-center gap-2 text-primary hover:underline">
                            <Phone className="h-3 w-3" /> {maestro.telefono}
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={maestro.estado} /></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => openView(maestro)} title="Ver detalles">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => openEdit(maestro)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleDelete(maestro.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-16 text-center text-muted-foreground">No se encontraron maestros</p>
        )}
      </div>

      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Detalles del Maestro</DialogTitle>
            <DialogDescription className="sr-only">Detalles del maestro seleccionado</DialogDescription>
          </DialogHeader>
          {viewingMaestro && (
            <div className="space-y-4 py-2">
              <div className="flex justify-center mb-4 items-center">
                <div className="h-32 w-32 rounded-full overflow-hidden border-2 border-primary/20 bg-muted flex items-center justify-center">
                  {viewingMaestro.fotoUrl ? (
                    <img src={viewingMaestro.fotoUrl} alt={viewingMaestro.nombre} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-16 w-16 text-muted-foreground/30" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-center">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Nombre</Label>
                  <p className="text-sm font-medium">{viewingMaestro.nombre}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Estado</Label>
                  <div><StatusBadge status={viewingMaestro.estado} /></div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Teléfono</Label>
                  <p className="text-sm">{viewingMaestro.telefono || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Email</Label>
                  <p className="text-sm">{viewingMaestro.email || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Género</Label>
                  <p className="text-sm">{(viewingMaestro.genero === "F" || viewingMaestro.genero === "Mujer" || viewingMaestro.genero === "Femenino" || viewingMaestro.genero === "femenino") ? "Femenino" : "Masculino"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Cumpleaños</Label>
                  <p className="text-sm">{viewingMaestro.fechaCumpleanos ? new Date(viewingMaestro.fechaCumpleanos).toLocaleDateString() : "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Aula</Label>
                  <p className="text-sm">{viewingMaestro.grupo || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Grupo</Label>
                  <p className="text-sm">{formatGrupoTrabajo(viewingMaestro.turno)}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Rotación</Label>
                  <p className="text-sm">{viewingMaestro.grupoRotacion ? `Grupo ${viewingMaestro.grupoRotacion}` : "—"}</p>
                </div>
                {viewingMaestro.esCoordinadorNinos && (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Rol</Label>
                    <p className="text-sm font-medium text-primary">Coordinador de Aula</p>
                  </div>
                )}
                <div className="space-y-1 col-span-1 sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Fecha de registro</Label>
                  <p className="text-sm">{viewingMaestro.creadoEn ? new Date(viewingMaestro.creadoEn).toLocaleString() : "—"}</p>
                </div>
              </div>
              <Button onClick={() => setViewDialogOpen(false)} className="w-full">
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">{editingMaestro ? "Editar Maestro" : "Nuevo Maestro"}</DialogTitle>
            <DialogDescription className="sr-only">{editingMaestro ? "Formulario para editar los datos del maestro" : "Formulario para crear un nuevo maestro"}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Foto de perfil</Label>
              <PhotoUpload
                value={form.fotoUrl}
                onChange={(base64) => setForm({ ...form, fotoUrl: base64 })}
              />
            </div>
            <div className="space-y-2">
              <Label>Nombre completo</Label>
              <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <Label>Telefono</Label>
                <Input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <Label>Cumpleanos</Label>
                <Input type="date" value={form.fechaCumpleanos} onChange={(e) => setForm({ ...form, fechaCumpleanos: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Genero</Label>
                <Select value={form.genero || "Varon"} onValueChange={(value) => setForm({ ...form, genero: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Varon">Masculino</SelectItem>
                    <SelectItem value="Mujer">Femenino</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <Label>Aula</Label>
                <Select value={form.grupo || "3-6"} onValueChange={(value) => setForm({ ...form, grupo: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3-6">3-6 años</SelectItem>
                    <SelectItem value="7-9">7-9 años</SelectItem>
                    <SelectItem value="10-12">10-12 años</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Grupo</Label>
                <Select value={form.turno} onValueChange={(value) => setForm({ ...form, turno: value as Turno })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GRUPO_TRABAJO_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <Label>Rotación</Label>
                <Select value={form.grupoRotacion || ""} onValueChange={(value) => setForm({ ...form, grupoRotacion: value || null })}>
                  <SelectTrigger><SelectValue placeholder="Sin asignar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A">Grupo A</SelectItem>
                    <SelectItem value="B">Grupo B</SelectItem>
                    <SelectItem value="C">Grupo C</SelectItem>
                    <SelectItem value="D">Grupo D</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">Coordinador de Aula</p>
                <p className="text-xs text-muted-foreground">Recibe avisos de cumpleaños de niños</p>
              </div>
              <Switch
                checked={form.esCoordinadorNinos || false}
                onCheckedChange={(checked) => setForm({ ...form, esCoordinadorNinos: checked })}
              />
            </div>
            <Button onClick={handleSave} className="w-full">
              {editingMaestro ? "Guardar Cambios" : "Crear Maestro"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
