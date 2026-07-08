import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getEventoById,
  getEventoSummary,
  getEventoInscripciones,
  createEventoInscripcion,
  updateInscripcionPayment,
  updateInscripcionAsistencia,
  deleteEventoInscripcion,
  getNinos
} from "@/lib/api";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ChevronLeft,
  Download,
  Plus,
  Search,
  UserPlus,
  CheckCircle2,
  Clock,
  Ban,
  Trash2,
  Calendar,
  MapPin,
  Users,
  Wallet,
  CheckCircle
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";

export default function EventoDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const eventoId = Number(id);
  const [search, setSearch] = useState("");
  const [isInscribirModalOpen, setIsInscribirModalOpen] = useState(false);
  const [isAsistenciaModalOpen, setIsAsistenciaModalOpen] = useState(false);
  const [selectedNinoId, setSelectedNinoId] = useState<number | null>(null);

  const { data: evento, isLoading: isLoadingEvento } = useQuery({
    queryKey: ["evento", eventoId],
    queryFn: () => getEventoById(eventoId),
  });

  const { data: summary, isLoading: isLoadingSummary } = useQuery({
    queryKey: ["evento-summary", eventoId],
    queryFn: () => getEventoSummary(eventoId),
  });

  const { data: inscripciones, isLoading: isLoadingInscripciones } = useQuery({
    queryKey: ["evento-inscripciones", eventoId, { search }],
    queryFn: () => getEventoInscripciones(eventoId, { search }),
  });

  const { data: ninosRegistrados } = useQuery({
    queryKey: ["ninos-compact"],
    queryFn: () => getNinos({ limit: "1000", estado: "activo" }),
  });

  const inscribirMutation = useMutation({
    mutationFn: createEventoInscripcion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      setIsInscribirModalOpen(false);
      setSelectedNinoId(null);
      toast.success("Inscripción realizada exitosamente");
    },
    onError: (error: any) => {
      toast.error("Error al inscribir: " + error.message);
    },
  });

  const paymentMutation = useMutation({
    mutationFn: ({ id, ...payload }: { id: number, estadoPago: string, montoPagado: number }) =>
      updateInscripcionPayment(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Pago actualizado");
    },
  });

  const asistenciaMutation = useMutation({
    mutationFn: ({ id, asistio }: { id: number, asistio: boolean }) =>
      updateInscripcionAsistencia(id, asistio),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteEventoInscripcion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Inscripción eliminada");
    },
  });

  const handleInscribir = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    let ninoData = {
      nombreNino: formData.get("nombreNino") as string,
      edad: Number(formData.get("edad")),
      grupo: formData.get("grupo") as string,
      responsable: formData.get("responsable") as string,
      telefonoResponsable: formData.get("telefonoResponsable") as string,
    };

    if (selectedNinoId) {
      const nino = (Array.isArray(ninosRegistrados) ? ninosRegistrados : []).find(n => n.id === selectedNinoId);
      if (nino) {
        ninoData = {
          nombreNino: nino.nombre,
          edad: nino.edad,
          grupo: nino.grupo,
          responsable: nino.responsable || "",
          telefonoResponsable: nino.telefonoResponsable || "",
        };
      }
    }

    inscribirMutation.mutate({
      eventoId,
      ninoId: selectedNinoId,
      ...ninoData,
      estadoPago: (formData.get("estadoPago") as any) || "pendiente",
      montoPagado: Number(formData.get("montoPagado") || 0),
      asistio: false,
    });
  };

  const exportToExcel = () => {
    if (!inscripciones || (Array.isArray(inscripciones) && inscripciones.length === 0)) return;

    const data = (Array.isArray(inscripciones) ? inscripciones : []).map(ins => ({
      "Nombre del Niño": ins.nombreNino,
      "Edad": ins.edad,
      "Aula": ins.grupo,
      "Responsable": ins.responsable,
      "Teléfono": ins.telefonoResponsable,
      "Estado de Pago": ins.estadoPago,
      "Monto Pagado": ins.montoPagado,
      "Asistió": ins.asistio ? "SÍ" : "NO",
      "Fecha Registro": ins.creadoEn ? format(new Date(ins.creadoEn), "dd/MM/yyyy HH:mm") : ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Inscritos");

    const now = new Date();
    const dateStr = !isNaN(now.getTime()) ? format(now, "yyyyMMdd") : "reporte";
    const fileName = `Inscritos_${evento?.nombre}_${dateStr}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast.success("Reporte exportado correctamente");
  };

  if (isLoadingEvento) return <AppLayout><div className="p-8 text-center">Cargando evento...</div></AppLayout>;
  if (!evento) return <AppLayout><div className="p-8 text-center text-destructive">Evento no encontrado</div></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-6 pb-12">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/eventos")}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{evento.nombre}</h1>
            <p className="text-muted-foreground">
              {evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : 'Sin fecha'} • {evento.lugar || "Sin lugar definido"}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Inscritos</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.totalInscritos || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Pagados</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{summary?.pagados || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Pendientes</CardTitle>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-amber-600">{summary?.pendientes || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Cupos Libres</CardTitle>
              <Plus className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {summary?.cuposDisponibles !== null ? summary?.cuposDisponibles : "∞"}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Recaudado</CardTitle>
              <Wallet className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">
                {evento.moneda}{summary?.totalRecaudado.toLocaleString()}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportToExcel} disabled={!inscripciones?.length}>
              <Download className="mr-2 h-4 w-4" />
              Excel
            </Button>
            <Dialog open={isAsistenciaModalOpen} onOpenChange={setIsAsistenciaModalOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/10">
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Tomar Asistencia
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[600px] max-h-[85vh] flex flex-col">
                <DialogHeader>
                  <DialogTitle>Asistencia: {evento.nombre}</DialogTitle>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto py-4 space-y-2">
                  {(Array.isArray(inscripciones) ? inscripciones : []).map(ins => (
                    <div key={ins.id} className="flex items-center justify-between p-3 rounded-lg border bg-card/50">
                      <div>
                        <p className="font-medium text-sm">{ins.nombreNino}</p>
                        <p className="text-xs text-muted-foreground">{ins.grupo || 'Sin aula'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {ins.estadoPago !== 'pagado' && ins.estadoPago !== 'exonerado' && (
                          <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded uppercase font-bold mr-2">
                            Debe Pago
                          </span>
                        )}
                        <input
                          type="checkbox"
                          className="h-5 w-5 rounded border-gray-300 text-primary focus:ring-primary"
                          checked={ins.asistio}
                          onChange={(e) => asistenciaMutation.mutate({ id: ins.id, asistio: e.target.checked })}
                        />
                      </div>
                    </div>
                  ))}
                  {inscripciones?.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">No hay inscritos para marcar asistencia.</div>
                  )}
                </div>
                <DialogFooter className="pt-4 border-t">
                  <div className="flex justify-between items-center w-full">
                    <div className="text-sm font-medium">
                      Total: {summary?.totalAsistentes} / {summary?.totalInscritos} presentes
                    </div>
                    <Button onClick={() => setIsAsistenciaModalOpen(false)}>Cerrar</Button>
                  </div>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Dialog open={isInscribirModalOpen} onOpenChange={setIsInscribirModalOpen}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Inscribir Niño
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Nueva Inscripción</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleInscribir} className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="ninoId">Seleccionar Niño Registrado (Opcional)</Label>
                    <select
                      id="ninoId"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      value={selectedNinoId || ""}
                      onChange={(e) => setSelectedNinoId(e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">-- Ingreso Manual --</option>
                      {(Array.isArray(ninosRegistrados) ? ninosRegistrados : []).map(n => (
                        <option key={n.id} value={n.id}>{n.nombre} ({n.grupo})</option>
                      ))}
                    </select>
                  </div>

                  {!selectedNinoId && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="nombreNino">Nombre Completo</Label>
                        <Input
                          id="nombreNino"
                          name="nombreNino"
                          required
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="edad">Edad</Label>
                          <Input
                            id="edad"
                            name="edad"
                            type="number"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="grupo">Aula</Label>
                          <Input
                            id="grupo"
                            name="grupo"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="responsable">Responsable</Label>
                          <Input
                            id="responsable"
                            name="responsable"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="telefonoResponsable">Teléfono</Label>
                          <Input
                            id="telefonoResponsable"
                            name="telefonoResponsable"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-2 gap-4 pt-2 border-t">
                    <div className="space-y-2">
                      <Label htmlFor="estadoPago">Estado de Pago</Label>
                      <select
                        id="estadoPago"
                        name="estadoPago"
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="pagado">Pagado</option>
                        <option value="exonerado">Exonerado</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="montoPagado">Monto Abonado</Label>
                      <Input
                        id="montoPagado"
                        name="montoPagado"
                        type="number"
                        step="0.01"
                        defaultValue={0}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" onClick={() => { setIsInscribirModalOpen(false); setSelectedNinoId(null); }}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={inscribirMutation.isPending}>
                      {inscribirMutation.isPending ? "Inscribiendo..." : "Registrar Inscripción"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Niño</th>
                    <th className="px-4 py-3 text-left font-medium hidden md:table-cell">Aula</th>
                    <th className="px-4 py-3 text-left font-medium hidden sm:table-cell">Responsable</th>
                    <th className="px-4 py-3 text-left font-medium">Pago</th>
                    <th className="px-4 py-3 text-left font-medium">Asistencia</th>
                    <th className="px-4 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(Array.isArray(inscripciones) ? inscripciones : []).map((ins) => (
                    <tr key={ins.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium">{ins.nombreNino}</div>
                        <div className="text-[10px] text-muted-foreground md:hidden">{ins.grupo}</div>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">{ins.grupo}</td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <div className="text-xs">{ins.responsable}</div>
                        <div className="text-[10px] text-muted-foreground">{ins.telefonoResponsable}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className={cn(
                            "inline-flex items-center w-fit rounded-full px-2 py-0.5 text-[10px] font-medium uppercase",
                            ins.estadoPago === 'pagado' ? "bg-green-100 text-green-700" :
                            ins.estadoPago === 'exonerado' ? "bg-blue-100 text-blue-700" :
                            "bg-amber-100 text-amber-700"
                          )}>
                            {ins.estadoPago}
                          </span>
                          <span className="text-[10px] font-semibold">{evento.moneda}{Number(ins.montoPagado).toLocaleString()}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {ins.asistio ? (
                          <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">
                            Presente
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                            Ausente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-primary">
                                <Wallet className="h-4 w-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[400px]">
                              <DialogHeader>
                                <DialogTitle>Actualizar Pago: {ins.nombreNino}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                  <Label>Estado de Pago</Label>
                                  <select
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    defaultValue={ins.estadoPago}
                                    id={`status-${ins.id}`}
                                  >
                                    <option value="pendiente">Pendiente</option>
                                    <option value="pagado">Pagado</option>
                                    <option value="exonerado">Exonerado</option>
                                  </select>
                                </div>
                                <div className="space-y-2">
                                  <Label>Monto Abonado ({evento.moneda})</Label>
                                  <Input
                                    type="number"
                                    defaultValue={ins.montoPagado}
                                    id={`amount-${ins.id}`}
                                  />
                                </div>
                                <Button className="w-full" onClick={() => {
                                  const status = (document.getElementById(`status-${ins.id}`) as HTMLSelectElement).value;
                                  const amount = Number((document.getElementById(`amount-${ins.id}`) as HTMLInputElement).value);
                                  paymentMutation.mutate({ id: ins.id, estadoPago: status, montoPagado: amount });
                                }}>
                                  Guardar Cambios
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => {
                              if (confirm("¿Estás seguro de eliminar esta inscripción?")) {
                                deleteMutation.mutate(ins.id);
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {inscripciones?.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        No se encontraron inscripciones.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
