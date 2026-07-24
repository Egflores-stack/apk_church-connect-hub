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
import { createStaff, deleteStaff, getStaff, updateStaff } from "@/lib/api";
import { formatGrupoTrabajo, GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { useAuth } from "@/context/AuthContext";
import type { Estado, StaffMember } from "@/types";
import { hasPermission, getDefaultRoute } from "@/lib/auth";

const emptyForm: Omit<StaffMember, "id"> = {
  nombre: "",
  telefono: "",
  email: "",
  fechaCumpleanos: "",
  genero: "Varon",
  grupo: "grupo-a",
  grupoRotacion: null,
  fotoUrl: "",
  estado: "activo",
};

export default function StaffPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const hasAccess = hasPermission("maestros.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [viewingStaff, setViewingStaff] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<Omit<StaffMember, "id">>(emptyForm);

  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  useEffect(() => {
    if (hasAccess) {
      loadStaff();
    }
  }, [hasAccess]);

  async function loadStaff() {
    try {
      setLoading(true);
      setStaff(await getStaff());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cargar el staff.");
    } finally {
      setLoading(false);
    }
  }

  const staffList = useMemo(() => (Array.isArray(staff) ? staff : []), [staff]);

  const filtered = useMemo(
    () =>
      staffList.filter(
        (s) =>
          s.nombre.toLowerCase().includes(search.toLowerCase()) ||
          (s.email?.toLowerCase() || "").includes(search.toLowerCase()),
      ),
    [staffList, search],
  );

  function openCreate() {
    setEditingStaff(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(member: StaffMember) {
    setEditingStaff(member);
    const initialFecha = member.fechaCumpleanos ? new Date(member.fechaCumpleanos).toISOString().slice(0, 10) : "";
    let normalizedGenero = member.genero;
    if (normalizedGenero === "M" || normalizedGenero === "Masculino" || normalizedGenero === "masculino" || normalizedGenero === "Varon") {
      normalizedGenero = "Varon";
    } else if (normalizedGenero === "F" || normalizedGenero === "Femenino" || normalizedGenero === "femenino" || normalizedGenero === "Mujer") {
      normalizedGenero = "Mujer";
    } else {
      normalizedGenero = "Varon";
    }
    setForm({
      nombre: member.nombre,
      telefono: member.telefono || "",
      email: member.email || "",
      fechaCumpleanos: initialFecha,
      genero: normalizedGenero,
      grupo: member.grupo || "grupo-a",
      grupoRotacion: member.grupoRotacion || null,
      estado: member.estado,
    });
    setDialogOpen(true);
  }

  function openView(member: StaffMember) {
    setViewingStaff(member);
    setViewDialogOpen(true);
  }

  async function handleSave() {
    try {
      if (editingStaff) {
        const updated = await updateStaff(editingStaff.id, form);
        setStaff((current) => (Array.isArray(current) ? current : []).map((item) => (item.id === updated.id ? updated : item)));
        toast.success("Staff actualizado.");
      } else {
        const created = await createStaff(form);
        setStaff((current) => [created, ...(Array.isArray(current) ? current : [])]);
        toast.success("Staff creado.");
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el staff.");
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteStaff(id);
      setStaff((current) => (Array.isArray(current) ? current : []).filter((s) => s.id !== id));
      toast.success("Staff eliminado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar el staff.");
    }
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader
        title="Personal de Apoyo (Staff)"
        description="Gestiona el personal de apoyo, asistentes y otros cargos administrativos"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Agregar staff
          </Button>
        }
      />

      <div className="rounded-xl border border-border/50 bg-card p-4 shadow-sm">
        <div className="flex gap-3 mb-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o correo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-8">Cargando...</p>
        ) : filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Genero</th>
                  <th className="px-4 py-3">Grupo</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Cumpleanos</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => (
                  <tr key={member.id} className="border-b border-border/30 hover:bg-muted/30 transition">
                    <td className="px-4 py-3 text-sm font-medium">{member.nombre}</td>
                    <td className="px-4 py-3 text-sm capitalize">{member.genero || "—"}</td>
                    <td className="px-4 py-3 text-sm">{formatGrupoTrabajo(member.grupo)}</td>
                    <td className="px-4 py-3 text-sm">
                      <div className="space-y-1">
                        {member.email && (
                          <a href={`mailto:${member.email}`} className="flex items-center gap-2 text-primary hover:underline">
                            <Mail className="h-3 w-3" /> {member.email}
                          </a>
                        )}
                        {member.telefono && (
                          <a href={`tel:${member.telefono}`} className="flex items-center gap-2 text-primary hover:underline">
                            <Phone className="h-3 w-3" /> {member.telefono}
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {member.fechaCumpleanos ? new Date(member.fechaCumpleanos).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <StatusBadge status={member.estado} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => openView(member)} title="Ver detalles">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => openEdit(member)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleDelete(member.id)}>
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
          <p className="text-sm text-muted-foreground text-center py-8">
            {search ? "No se encontraron resultados." : "No hay personal de apoyo registrado."}
          </p>
        )}
      </div>

      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Detalles del Staff</DialogTitle>
            <DialogDescription className="sr-only">Detalles del miembro del staff seleccionado</DialogDescription>
          </DialogHeader>
          {viewingStaff && (
            <div className="space-y-4 py-2">
              <div className="flex justify-center mb-4 items-center">
                <div className="h-32 w-32 rounded-full overflow-hidden border-2 border-primary/20 bg-muted flex items-center justify-center">
                  {viewingStaff.fotoUrl ? (
                    <img src={viewingStaff.fotoUrl} alt={viewingStaff.nombre} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-16 w-16 text-muted-foreground/30" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-center">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Nombre</Label>
                  <p className="text-sm font-medium">{viewingStaff.nombre}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Estado</Label>
                  <div><StatusBadge status={viewingStaff.estado} /></div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Rotación</Label>
                  <p className="text-sm">{viewingStaff.grupoRotacion ? `Grupo ${viewingStaff.grupoRotacion}` : "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Grupo</Label>
                  <p className="text-sm">{formatGrupoTrabajo(viewingStaff.grupo)}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Teléfono</Label>
                  <p className="text-sm">{viewingStaff.telefono || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Email</Label>
                  <p className="text-sm">{viewingStaff.email || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Género</Label>
                  <p className="text-sm">{(viewingStaff.genero === "F" || viewingStaff.genero === "Mujer" || viewingStaff.genero === "Femenino" || viewingStaff.genero === "femenino") ? "Femenino" : "Masculino"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Cumpleaños</Label>
                  <p className="text-sm">{viewingStaff.fechaCumpleanos ? new Date(viewingStaff.fechaCumpleanos).toLocaleDateString() : "—"}</p>
                </div>
                <div className="space-y-1 col-span-1 sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Fecha de registro</Label>
                  <p className="text-sm">{viewingStaff.creadoEn ? new Date(viewingStaff.creadoEn).toLocaleString() : "—"}</p>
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
            <DialogTitle className="font-display">{editingStaff ? "Editar Staff" : "Nuevo Staff"}</DialogTitle>
            <DialogDescription className="sr-only">{editingStaff ? "Formulario para editar los datos del miembro del staff" : "Formulario para crear un nuevo miembro del staff"}</DialogDescription>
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
                <Label>Grupo</Label>
                <Select value={form.grupo || "grupo-a"} onValueChange={(value) => setForm({ ...form, grupo: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GRUPO_TRABAJO_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Estado</Label>
                <Select value={form.estado} onValueChange={(value) => setForm({ ...form, estado: value as Estado })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="activo">Activo</SelectItem>
                    <SelectItem value="inactivo">Inactivo</SelectItem>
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
            <Button onClick={handleSave} className="w-full">
              {editingStaff ? "Guardar Cambios" : "Crear Staff"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
