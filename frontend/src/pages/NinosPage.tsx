import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Pencil, Trash2, User, Eye } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { createNino, deleteNino, getMaestros, getNinos, getServicios, updateNino } from "@/lib/api";
import { canAccessAllAulas, getAllowedAula } from "@/lib/aulas";
import { formatServicioOption } from "@/lib/servicios";
import { formatGrupoTrabajo, GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { useAuth } from "@/context/AuthContext";
import type { Estado, Maestro, Nino, Servicio, Turno } from "@/types";

const emptyForm = {
  nombre: "",
  fechaNacimiento: "",
  genero: "M" as string,
  grupo: "3-6",
  grupoTrabajo: "grupo-a" as Turno,
  servicioId: "" as string,
  responsable: "",
  telefonoResponsable: "",
  estado: "activo" as Estado,
};

export default function NinosPage() {
  const { user } = useAuth();
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [search, setSearch] = useState("");
  const [filterServicio, setFilterServicio] = useState("todos");
  const [filterGrupo, setFilterGrupo] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editingNino, setEditingNino] = useState<Nino | null>(null);
  const [viewingNino, setViewingNino] = useState<Nino | null>(null);
  const [form, setForm] = useState(emptyForm);

  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [ninosData, maestrosData, serviciosData] = await Promise.all([
        getNinos(),
        getMaestros(),
        getServicios({ estado: "activo" }),
      ]);
      setNinos(ninosData);
      setMaestros(maestrosData);
      setServicios(serviciosData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron cargar los ninos.");
    }
  }

  const ninosList = useMemo(() => (Array.isArray(ninos) ? ninos : []), [ninos]);
  const maestrosList = useMemo(() => (Array.isArray(maestros) ? maestros : []), [maestros]);
  const serviciosActivos = useMemo(
    () => (Array.isArray(servicios) ? servicios.filter((s) => s.estado === "activo") : []),
    [servicios],
  );
  const canSeeAll = canAccessAllAulas(user);
  const allowedAula = getAllowedAula(user, maestrosList);

  useEffect(() => {
    if (!canSeeAll && allowedAula) {
      setFilterGrupo(allowedAula);
    }
  }, [allowedAula, canSeeAll]);

  const filtered = useMemo(
    () =>
      ninosList.filter((nino) => {
        const matchSearch = nino.nombre.toLowerCase().includes(search.toLowerCase());
        const matchServicio = filterServicio === "todos" || String(nino.servicioId) === filterServicio;
        const matchGrupo = filterGrupo === "todos" || nino.grupo === filterGrupo;
        const matchAssignedAula = canSeeAll || nino.grupo === allowedAula;
        return matchSearch && matchServicio && matchGrupo && matchAssignedAula;
      }),
    [allowedAula, canSeeAll, ninosList, search, filterServicio, filterGrupo],
  );

  const grupos = [...new Set(ninosList.filter((nino) => canSeeAll || nino.grupo === allowedAula).map((nino) => nino.grupo))].sort();

  function openCreate() {
    setEditingNino(null);
    setForm({
      ...emptyForm,
      grupo: !canSeeAll && allowedAula ? allowedAula : emptyForm.grupo,
      servicioId: serviciosActivos[0] ? String(serviciosActivos[0].id) : "",
    });
    setDialogOpen(true);
  }

  function openEdit(nino: Nino) {
    setEditingNino(nino);
    const initialFecha = nino.fechaNacimiento ? new Date(nino.fechaNacimiento).toISOString().slice(0, 10) : "";
    setForm({
      nombre: nino.nombre,
      fechaNacimiento: initialFecha,
      genero: nino.genero || "M",
      grupo: nino.grupo,
      grupoTrabajo: nino.grupoTrabajo || nino.turno || "grupo-a",
      servicioId: nino.servicioId ? String(nino.servicioId) : "",
      responsable: nino.responsable || "",
      telefonoResponsable: nino.telefonoResponsable || "",
      estado: nino.estado,
    });
    setDialogOpen(true);
  }

  function openView(nino: Nino) {
    setViewingNino(nino);
    setViewDialogOpen(true);
  }

  async function handleSave() {
    if (!form.servicioId) {
      toast.error("Selecciona un servicio.");
      return;
    }

    const payload = {
      ...form,
      servicioId: Number(form.servicioId),
    };

    try {
      if (editingNino) {
        const updated = await updateNino(editingNino.id, payload);
        setNinos((current) => (Array.isArray(current) ? current : []).map((item) => (item.id === updated.id ? updated : item)));
        toast.success("Nino actualizado.");
      } else {
        const created = await createNino(payload);
        setNinos((current) => [created, ...(Array.isArray(current) ? current : [])]);
        toast.success("Nino registrado.");
      }

      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el nino.");
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteNino(id);
      setNinos((current) => (Array.isArray(current) ? current : []).filter((nino) => nino.id !== id));
      toast.success("Nino eliminado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar el nino.");
    }
  }

  return (
    <AppLayout>
      <PageHeader
        title="Ninos"
        description="Registro de ninos del ministerio infantil"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> Nuevo Nino
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar nino..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={filterServicio} onValueChange={setFilterServicio}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Servicio" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los servicios</SelectItem>
            {serviciosActivos.map((servicio) => (
              <SelectItem key={servicio.id} value={String(servicio.id)}>
                {formatServicioOption(servicio)} — {servicio.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterGrupo} onValueChange={setFilterGrupo}>
          <SelectTrigger className="w-[140px]" disabled={!canSeeAll}><SelectValue placeholder="Aula" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas</SelectItem>
            {grupos.map((grupo) => (
              <SelectItem key={grupo} value={grupo}>Aula {grupo}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm animate-fade-in">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/50 bg-muted/50">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nombre</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Edad</th>
                <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-cell">Aula</th>
                <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-cell">Grupo</th>
                <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-cell">Servicio</th>
                <th className="hidden px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground lg:table-cell">Responsable</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Estado</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((nino) => (
                <tr key={nino.id} className="border-b border-border/30 transition-colors hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <span className="text-xs font-bold text-primary">{nino.nombre.charAt(0)}</span>
                      </div>
                      <span className="text-sm font-medium text-foreground">{nino.nombre}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{nino.edad} anos</td>
                  <td className="hidden px-4 py-3 text-sm text-muted-foreground md:table-cell">Aula {nino.grupo}</td>
                  <td className="hidden px-4 py-3 text-sm text-muted-foreground md:table-cell">{formatGrupoTrabajo(nino.grupoTrabajo || nino.turno || '')}</td>
                  <td className="hidden px-4 py-3 text-sm text-muted-foreground md:table-cell">{nino.servicioNombre || "—"}</td>
                  <td className="hidden px-4 py-3 text-sm text-muted-foreground lg:table-cell">{nino.responsable || "-"}</td>
                  <td className="px-4 py-3"><StatusBadge status={nino.estado} /></td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openView(nino)} title="Ver detalles">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {canEdit && (
                        <>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(nino)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(nino.id)}>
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
        {filtered.length === 0 && (
          <div className="py-12 text-center text-muted-foreground">
            <User className="mx-auto mb-2 h-8 w-8 opacity-50" />
            <p className="text-sm">No se encontraron ninos</p>
          </div>
        )}
      </div>

      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Detalles del Niño</DialogTitle>
          </DialogHeader>
          {viewingNino && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Nombre</Label>
                  <p className="text-sm font-medium">{viewingNino.nombre}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Estado</Label>
                  <div><StatusBadge status={viewingNino.estado} /></div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Edad</Label>
                  <p className="text-sm">{viewingNino.edad} años</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Fecha Nacimiento</Label>
                  <p className="text-sm">{viewingNino.fechaNacimiento ? new Date(viewingNino.fechaNacimiento).toLocaleDateString() : "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Género</Label>
                  <p className="text-sm">{viewingNino.genero === "F" ? "Mujer" : "Varón"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Aula</Label>
                  <p className="text-sm">Aula {viewingNino.grupo}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Grupo</Label>
                  <p className="text-sm">{formatGrupoTrabajo(viewingNino.grupoTrabajo || viewingNino.turno || '')}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Servicio</Label>
                  <p className="text-sm">{viewingNino.servicioNombre || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Responsable</Label>
                  <p className="text-sm">{viewingNino.responsable || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Teléfono Resp.</Label>
                  <p className="text-sm">{viewingNino.telefonoResponsable || "—"}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Fecha de registro</Label>
                  <p className="text-sm">{viewingNino.creadoEn ? new Date(viewingNino.creadoEn).toLocaleString() : "—"}</p>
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">{editingNino ? "Editar Nino" : "Nuevo Nino"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre completo</Label>
              <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Fecha de nacimiento</Label>
                <Input type="date" value={form.fechaNacimiento} onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Genero</Label>
                <Select value={form.genero || "M"} onValueChange={(value) => setForm({ ...form, genero: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="M">Varon</SelectItem>
                    <SelectItem value="F">Mujer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Aula</Label>
                <Select value={form.grupo} onValueChange={(value) => setForm({ ...form, grupo: value })}>
                  <SelectTrigger disabled={!canSeeAll}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3-6">3-6 anos</SelectItem>
                    <SelectItem value="7-9">7-9 anos</SelectItem>
                    <SelectItem value="10-12">10-12 anos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Grupo</Label>
                <Select value={form.grupoTrabajo} onValueChange={(value) => setForm({ ...form, grupoTrabajo: value as Turno })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GRUPO_TRABAJO_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Servicio</Label>
                <Select value={form.servicioId} onValueChange={(value) => setForm({ ...form, servicioId: value })}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar servicio" /></SelectTrigger>
                  <SelectContent>
                    {serviciosActivos.map((servicio) => (
                      <SelectItem key={servicio.id} value={String(servicio.id)}>
                        {formatServicioOption(servicio)} — {servicio.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Responsable</Label>
              <Input value={form.responsable} onChange={(e) => setForm({ ...form, responsable: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Telefono del responsable</Label>
              <Input value={form.telefonoResponsable} onChange={(e) => setForm({ ...form, telefonoResponsable: e.target.value })} />
            </div>
            <Button onClick={handleSave} className="w-full">
              {editingNino ? "Guardar Cambios" : "Registrar Nino"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
