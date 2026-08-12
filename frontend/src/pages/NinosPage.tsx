import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, User, Eye } from "lucide-react";
import { toast } from "sonner";
import { NinoForm } from "@/components/ninos/NinoForm";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { createNino, deleteNino, getMaestros, getNinos, getServicios, updateNino } from "@/lib/api";
import { canAccessAllAulas, getAllowedAula } from "@/lib/aulas";
import { formatServicioOption } from "@/lib/servicios";
import { formatGrupoTrabajo, GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { useAuth } from "@/context/AuthContext";
import type { Estado, Maestro, Nino, Servicio, Turno } from "@/types";
import { hasPermission, getDefaultRoute } from "@/lib/auth";

export default function NinosPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const hasAccess = hasPermission("ninos.manage") || hasPermission("attendance.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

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

  const canEdit = user?.role === "admin" || user?.role === "supervisor";

  useEffect(() => {
    if (hasAccess) {
      loadData();
    }
  }, [hasAccess]);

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
    if (!canSeeAll) {
      if (user?.role === 'maestro' && user.aula) {
        setFilterGrupo(user.aula);
      } else if (allowedAula) {
        setFilterGrupo(allowedAula);
      }
    }
  }, [allowedAula, canSeeAll, user]);

  const filtered = useMemo(
    () =>
      ninosList.filter((nino) => {
        const matchSearch = nino.nombre.toLowerCase().includes(search.toLowerCase());
        const matchServicio = filterServicio === "todos" || String(nino.servicioId) === filterServicio;
        const matchGrupo = filterGrupo === "todos" || nino.grupo === filterGrupo;
        const matchAssignedAula = canSeeAll || !allowedAula || nino.grupo === allowedAula;
        return matchSearch && matchServicio && matchGrupo && matchAssignedAula;
      }),
    [allowedAula, canSeeAll, ninosList, search, filterServicio, filterGrupo],
  );

  const grupos = [...new Set(ninosList.filter((nino) => canSeeAll || !allowedAula || nino.grupo === allowedAula).map((nino) => nino.grupo))].sort();

  function openCreate() {
    setEditingNino(null);
    setDialogOpen(true);
  }

  function openEdit(nino: Nino) {
    setEditingNino(nino);
    setDialogOpen(true);
  }

  function openView(nino: Nino) {
    setViewingNino(nino);
    setViewDialogOpen(true);
  }

  function handleFormSuccess(nino: Nino) {
    if (editingNino) {
      setNinos((current) => (Array.isArray(current) ? current : []).map((item) => (item.id === nino.id ? nino : item)));
    } else {
      setNinos((current) => [nino, ...(Array.isArray(current) ? current : [])]);
    }
    setDialogOpen(false);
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

  if (!hasAccess) {
    return null;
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
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 overflow-hidden">
                        {nino.fotoUrl ? (
                          <img src={nino.fotoUrl} alt={nino.nombre} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold text-primary">{nino.nombre.charAt(0)}</span>
                        )}
                      </div>
                      <span className="text-sm font-medium text-foreground">{nino.nombre}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{nino.edad} anos</td>
                  <td className="hidden px-4 py-3 text-sm text-muted-foreground md:table-cell">Aula {nino.grupo}</td>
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
            <DialogDescription className="sr-only">Detalles del niño seleccionado</DialogDescription>
          </DialogHeader>
          {viewingNino && (
            <div className="space-y-4 py-2">
              <div className="flex justify-center mb-4 items-center">
                <div className="h-32 w-32 rounded-full overflow-hidden border-2 border-primary/20 bg-muted flex items-center justify-center">
                  {viewingNino.fotoUrl ? (
                    <img src={viewingNino.fotoUrl} alt={viewingNino.nombre} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-16 w-16 text-muted-foreground/30" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 items-center">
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
        <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">{editingNino ? "Editar Nino" : "Nuevo Nino"}</DialogTitle>
            <DialogDescription className="sr-only">{editingNino ? "Formulario para editar los datos del niño" : "Formulario para registrar un nuevo niño"}</DialogDescription>
          </DialogHeader>
          <NinoForm
            editingNino={editingNino}
            onSuccess={handleFormSuccess}
            onCancel={() => setDialogOpen(false)}
            canSeeAll={canSeeAll}
            defaultValues={{
              grupo: !canSeeAll && allowedAula ? allowedAula : "3-6",
              servicioId: serviciosActivos[0] ? String(serviciosActivos[0].id) : "",
            }}
          />
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
