import { useState, useMemo, useRef, useEffect } from "react";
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
  getNinos,
  getInscripcionPagos,
  createInscripcionPago,
  cancelInscripcion,
  updateAutorizacionFisica,
  updateInscripcionDigital,
  findNinoByName,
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
  CheckCircle,
  FileText,
  FileCheck,
  Signature
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";
import { jsPDF } from "jspdf";

import { hasPermission, getDefaultRoute } from "@/lib/auth";

export default function EventoDetailPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("eventos.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const { id } = useParams();
  const queryClient = useQueryClient();
  const eventoId = Number(id);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [isInscribirModalOpen, setIsInscribirModalOpen] = useState(false);
  const [isAsistenciaModalOpen, setIsAsistenciaModalOpen] = useState(false);
  const [selectedNinoId, setSelectedNinoId] = useState<number | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);
  const [ninoSearchQuery, setNinoSearchQuery] = useState("");
  const [ninoSearchResults, setNinoSearchResults] = useState<Nino[]>([]);
  const [isSearchingNinos, setIsSearchingNinos] = useState(false);
  const [selectedNino, setSelectedNino] = useState<Nino | null>(null);
  const [formData, setFormData] = useState({
    nombreNino: "",
    edad: "",
    grupo: "",
    responsable: "",
    telefonoResponsable: "",
    parentescoResponsable: "",
    parentescoOtroDetalle: "",
    estadoPago: "pendiente",
    montoPagado: "0",
  });

  const { data: evento, isLoading: isLoadingEvento } = useQuery({
    queryKey: ["evento", eventoId],
    queryFn: () => getEventoById(eventoId),
    enabled: hasAccess,
  });

  const { data: summary, isLoading: isLoadingSummary } = useQuery({
    queryKey: ["evento-summary", eventoId],
    queryFn: () => getEventoSummary(eventoId),
    enabled: hasAccess,
  });

  const { data: inscripciones, isLoading: isLoadingInscripciones } = useQuery({
    queryKey: ["evento-inscripciones", eventoId, { search, estadoPago: filterStatus }],
    queryFn: () => getEventoInscripciones(eventoId, { search, estadoPago: filterStatus }),
    enabled: hasAccess,
  });

  const { data: ninosRegistrados } = useQuery({
    queryKey: ["ninos-compact"],
    queryFn: () => getNinos({ limit: "1000", estado: "activo" }),
    enabled: hasAccess,
  });

  // MEJORA 1: Buscador de niños en tiempo real
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    if (ninoSearchQuery.trim().length >= 2) {
      setIsSearchingNinos(true);
      timeoutId = setTimeout(async () => {
        try {
          const result = await findNinoByName(ninoSearchQuery.trim());
          if (result) {
            setNinoSearchResults([result]);
          } else {
            setNinoSearchResults([]);
          }
        } catch (err) {
          setNinoSearchResults([]);
        } finally {
          setIsSearchingNinos(false);
        }
      }, 300);
    } else {
      setNinoSearchResults([]);
      setIsSearchingNinos(false);
    }
    return () => clearTimeout(timeoutId);
  }, [ninoSearchQuery]);

  // MEJORA 2: Autocompletar campos al seleccionar un niño
  useEffect(() => {
    if (selectedNino) {
      const edadCalculada = selectedNino.fechaNacimiento
        ? Math.floor((Date.now() - new Date(selectedNino.fechaNacimiento).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : selectedNino.edad;
      
      setFormData({
        nombreNino: selectedNino.nombre,
        edad: String(edadCalculada),
        grupo: selectedNino.grupo,
        responsable: selectedNino.responsable || "",
        telefonoResponsable: selectedNino.telefonoResponsable || "",
        parentescoResponsable: formData.parentescoResponsable,
        parentescoOtroDetalle: formData.parentescoOtroDetalle,
        estadoPago: formData.estadoPago,
        montoPagado: formData.montoPagado,
      });
      setNinoSearchQuery(selectedNino.nombre);
      setNinoSearchResults([]);
    }
  }, [selectedNino]);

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

  const addPagoMutation = useMutation({
    mutationFn: ({ inscripcionId, ...payload }: { inscripcionId: number, monto: number, tipo: string, nota?: string }) =>
      createInscripcionPago(inscripcionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["inscripcion-pagos"] });
      toast.success("Pago registrado exitosamente");
    },
    onError: (error: any) => {
      toast.error("Error al registrar pago: " + error.message);
    }
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, ...payload }: { id: number, refundAmount: number, nota?: string }) =>
      cancelInscripcion(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Inscripción cancelada");
    },
  });

  const digitalAuthMutation = useMutation({
    mutationFn: ({ id, ...payload }: { id: number, autorizacionFirmada: boolean, firmaImagen: string, firmaFecha: string }) =>
      updateInscripcionDigital(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Autorización digital guardada");
    },
  });

  const physicalAuthMutation = useMutation({
    mutationFn: ({ id, autorizacionFisica }: { id: number, autorizacionFisica: boolean }) =>
      updateAutorizacionFisica(id, autorizacionFisica),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Estado de autorización física actualizado");
    },
  });

  const handleInscribir = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const payload = {
      eventoId,
      ninoId: selectedNino?.id || null,
      nombreNino: formData.nombreNino,
      edad: Number(formData.edad) || undefined,
      grupo: formData.grupo || null,
      responsable: formData.responsable,
      telefonoResponsable: formData.telefonoResponsable,
      parentescoResponsable: formData.parentescoResponsable || null,
      parentescoOtroDetalle: formData.parentescoOtroDetalle || null,
      estadoPago: formData.estadoPago,
      montoPagado: Number(formData.montoPagado) || 0,
      asistio: false,
      autorizacionFirmada: !!signatureBase64,
      firmaImagen: signatureBase64,
      firmaFecha: signatureBase64 ? new Date().toISOString() : null,
    };

    inscribirMutation.mutate(payload);
  };

  const generatePDF = (ins: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFontSize(18);
    doc.text("MINISTERIO INFANTIL LIDERA", pageWidth / 2, 20, { align: "center" });
    doc.setFontSize(14);
    doc.text("Autorización de Participación", pageWidth / 2, 30, { align: "center" });

    // Event Info
    doc.setFontSize(11);
    doc.text(`Evento: ${evento.nombre}`, 20, 45);
    doc.text(`Fecha: ${evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : 'Sin fecha'}`, 20, 52);
    doc.text(`Lugar: ${evento.lugar || "Sin definir"}`, 20, 59);

    // Child/Responsible Info
    doc.line(20, 65, pageWidth - 20, 65);
    doc.text(`Datos del Participante:`, 20, 72);
    doc.text(`Nombre: ${ins.nombreNino}`, 25, 79);
    doc.text(`Edad: ${ins.edad} años`, 25, 86);
    doc.text(`Aula: ${ins.grupo || "Sin definir"}`, 25, 93);

    doc.text(`Datos del Responsable:`, 20, 105);
    doc.text(`Nombre: ${ins.responsable || "Sin definir"}`, 25, 112);
    doc.text(`Teléfono: ${ins.telefonoResponsable || "Sin definir"}`, 25, 119);

    // Authorization Text
    doc.line(20, 125, pageWidth - 20, 125);
    doc.setFontSize(12);
    const authText = `Yo, ${ins.responsable || "____________________"}, autorizo la participación de ${ins.nombreNino} en el ${evento.nombre} el ${evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "dd 'de' MMMM 'de' yyyy", { locale: es }) : '___'} en el ${evento.lugar || 'lugar designado'}.`;
    const splitText = doc.splitTextToSize(authText, pageWidth - 40);
    doc.text(splitText, 20, 135);

    // Signature Space
    doc.text("Firma Física:", 20, 170);
    doc.line(20, 190, 100, 190);
    doc.text("Nombre y Firma del Responsable", 20, 195);

    doc.text("Fecha:", 120, 170);
    doc.line(120, 190, 180, 190);
    doc.text("Fecha de Firma", 120, 195);

    // Footer
    doc.setFontSize(9);
    doc.text("Generado por Church Connect Hub", pageWidth / 2, 280, { align: "center" });

    doc.save(`Autorizacion_${ins.nombreNino.replace(/\s+/g, '_')}.pdf`);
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

  if (!hasAccess) {
    return null;
  }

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
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Cupos</CardTitle>
              <Plus className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {summary?.totalInscritos || 0} / {summary?.cuposLimite || "∞"}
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

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "todos", label: "Todos" },
              { id: "pagado", label: "Pagados" },
              { id: "abono", label: "Con Abono" },
              { id: "pendiente", label: "Pendientes" },
              { id: "cancelado", label: "Cancelados" },
            ].map((f) => (
              <Button
                key={f.id}
                variant={filterStatus === f.id ? "default" : "outline"}
                size="sm"
                onClick={() => setFilterStatus(f.id)}
                className="h-8"
              >
                {f.label}
              </Button>
            ))}
          </div>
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
            <Dialog open={isInscribirModalOpen} onOpenChange={(open) => {
              setIsInscribirModalOpen(open);
              if (!open) {
                setShowSignaturePad(false);
                setSignatureBase64(null);
                setSelectedNinoId(null);
              }
            }}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Inscribir Niño
                </Button>
              </DialogTrigger>
              <DialogContent className={cn("sm:max-w-[500px] transition-all", showSignaturePad && "sm:max-w-[600px]")}>
                <DialogHeader>
                  <DialogTitle>{showSignaturePad ? "Autorización Digital" : "Nueva Inscripción"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleInscribir} className="space-y-4 pt-4">
                  {!showSignaturePad ? (
                    <>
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
                    <Button type="button" variant="secondary" onClick={() => setShowSignaturePad(true)}>
                      Siguiente: Autorización
                    </Button>
                    <Button type="submit" disabled={inscribirMutation.isPending}>
                      Registrar sin firma
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm font-medium">Texto de Autorización:</p>
                  <div className="text-xs text-muted-foreground bg-muted p-4 rounded-lg border leading-relaxed max-h-[150px] overflow-y-auto">
                    Yo autorizo la participación en el <strong>{evento.nombre}</strong> el día <strong>{evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : '___'}</strong> en el <strong>{evento.lugar || 'lugar designado'}</strong>. Entiendo y acepto las condiciones de participación.
                  </div>
                  <div className="space-y-2">
                    <Label>Firma del Responsable</Label>
                    {signatureBase64 ? (
                      <div className="border rounded bg-white p-2 relative group">
                        <img src={signatureBase64} alt="Firma" className="max-h-[100px] mx-auto" />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => setSignatureBase64(null)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <SignaturePad onSave={(base64) => setSignatureBase64(base64)} />
                    )}
                  </div>
                  <div className="flex justify-between items-center pt-4">
                    <Button type="button" variant="ghost" onClick={() => setShowSignaturePad(false)}>
                      Atrás
                    </Button>
                    <Button type="submit" disabled={inscribirMutation.isPending}>
                      {inscribirMutation.isPending ? "Inscribiendo..." : "Finalizar Inscripción"}
                    </Button>
                  </div>
                </div>
              )}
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
                    <th className="px-4 py-3 text-left font-medium">Autorización</th>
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
                            ins.estadoPago === 'abono' ? "bg-cyan-100 text-cyan-700" :
                            ins.estadoPago === 'cancelado' ? "bg-red-100 text-red-700 font-bold" :
                            "bg-amber-100 text-amber-700"
                          )}>
                            {ins.estadoPago}
                          </span>
                          <span className="text-[10px] font-semibold">{evento.moneda}{Number(ins.montoPagado).toLocaleString()}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {ins.autorizacionFirmada ? (
                            <span className="flex items-center gap-1 text-green-600 font-medium" title="Firmado Digitalmente">
                              <CheckCircle2 className="h-4 w-4" />
                              <span className="text-[10px] uppercase">Digital</span>
                            </span>
                          ) : ins.autorizacionFisica ? (
                            <span className="flex items-center gap-1 text-blue-600 font-medium" title="Firma Física Recibida">
                              <FileCheck className="h-4 w-4" />
                              <span className="text-[10px] uppercase">Física</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-amber-500 font-medium" title="Pendiente de Autorización">
                              <Clock className="h-4 w-4" />
                              <span className="text-[10px] uppercase">Pendiente</span>
                            </span>
                          )}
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
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600" title="Autorización">
                                <FileText className="h-4 w-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[450px]">
                              <DialogHeader>
                                <DialogTitle>Autorización: {ins.nombreNino}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-6 py-4">
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between p-3 rounded border bg-muted/20">
                                    <div className="flex items-center gap-3">
                                      <FileText className="h-5 w-5 text-muted-foreground" />
                                      <div>
                                        <p className="text-sm font-medium">Formato para Imprimir</p>
                                        <p className="text-xs text-muted-foreground">Genera un PDF con los datos para firma física.</p>
                                      </div>
                                    </div>
                                    <Button size="sm" variant="outline" onClick={() => generatePDF(ins)}>
                                      <Download className="h-4 w-4 mr-1" /> PDF
                                    </Button>
                                  </div>

                                  <div className="flex items-center justify-between p-3 rounded border bg-muted/20">
                                    <div className="flex items-center gap-3">
                                      <Signature className="h-5 w-5 text-muted-foreground" />
                                      <div>
                                        <p className="text-sm font-medium">Firma Digital</p>
                                        <p className="text-xs text-muted-foreground">Firma directamente en el dispositivo.</p>
                                      </div>
                                    </div>
                                    <Dialog>
                                      <DialogTrigger asChild>
                                        <Button size="sm" variant={ins.autorizacionFirmada ? "secondary" : "default"}>
                                          {ins.autorizacionFirmada ? "Re-firmar" : "Firmar"}
                                        </Button>
                                      </DialogTrigger>
                                      <DialogContent className="sm:max-w-[500px]">
                                        <DialogHeader>
                                          <DialogTitle>Firma Digital: {ins.nombreNino}</DialogTitle>
                                        </DialogHeader>
                                        <div className="py-4 space-y-4">
                                          <p className="text-xs italic text-muted-foreground bg-muted p-3 rounded">
                                            Yo, {ins.responsable || 'el responsable'}, autorizo la participación de {ins.nombreNino} en el {evento.nombre} en el lugar y fecha indicados.
                                          </p>
                                          <SignaturePad onSave={(base64) => {
                                            digitalAuthMutation.mutate({
                                              id: ins.id,
                                              autorizacionFirmada: true,
                                              firmaImagen: base64,
                                              firmaFecha: new Date().toISOString()
                                            });
                                          }} />
                                        </div>
                                      </DialogContent>
                                    </Dialog>
                                  </div>

                                  <div className="flex items-center justify-between p-3 rounded border bg-muted/20">
                                    <div className="flex items-center gap-3">
                                      <FileCheck className="h-5 w-5 text-muted-foreground" />
                                      <div>
                                        <p className="text-sm font-medium">Autorización Física</p>
                                        <p className="text-xs text-muted-foreground">Marcar si ya se recibió el papel firmado.</p>
                                      </div>
                                    </div>
                                    <input
                                      type="checkbox"
                                      className="h-5 w-5 rounded border-gray-300 text-primary focus:ring-primary"
                                      checked={ins.autorizacionFisica}
                                      onChange={(e) => physicalAuthMutation.mutate({ id: ins.id, autorizacionFisica: e.target.checked })}
                                    />
                                  </div>
                                </div>

                                {ins.autorizacionFirmada && ins.firmaImagen && (
                                  <div className="space-y-2">
                                    <p className="text-xs font-semibold uppercase text-muted-foreground">Firma Digital Registrada:</p>
                                    <div className="border rounded bg-white p-2 flex justify-center">
                                      <img src={ins.firmaImagen} alt="Firma digital" className="max-h-[100px]" />
                                    </div>
                                    <p className="text-[10px] text-right text-muted-foreground">
                                      Firmado el: {format(new Date(ins.firmaFecha), "dd/MM/yyyy HH:mm")}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </DialogContent>
                          </Dialog>

                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" title="Pagos">
                                <Wallet className="h-4 w-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[500px]">
                              <DialogHeader>
                                <DialogTitle>Pagos y Abonos: {ins.nombreNino}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-6 py-4">
                                <div className="grid grid-cols-3 gap-2 text-center border rounded-lg p-3 bg-muted/20">
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground font-semibold">Inversión</p>
                                    <p className="text-sm font-bold">{evento.moneda}{Number(evento.inversion).toLocaleString()}</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground font-semibold">Abonado</p>
                                    <p className="text-sm font-bold text-green-600">{evento.moneda}{Number(ins.montoPagado).toLocaleString()}</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground font-semibold">Pendiente</p>
                                    <p className="text-sm font-bold text-amber-600">{evento.moneda}{Math.max(0, Number(evento.inversion) - Number(ins.montoPagado)).toLocaleString()}</p>
                                  </div>
                                </div>

                                {ins.estadoPago !== 'cancelado' && (
                                  <div className="space-y-3 p-4 border rounded-lg bg-card">
                                    <h4 className="text-sm font-semibold">Registrar Nuevo Movimiento</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                      <div className="space-y-1">
                                        <Label htmlFor="tipoPago">Tipo</Label>
                                        <select id="tipoPago" className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs">
                                          <option value="abono">Abono Parcial</option>
                                          <option value="pago_completo">Pago Completo</option>
                                        </select>
                                      </div>
                                      <div className="space-y-1">
                                        <Label htmlFor="montoAbono">Monto</Label>
                                        <Input id="montoAbono" type="number" className="h-9 text-xs" placeholder="0.00" />
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <Label htmlFor="notaPago">Nota (Opcional)</Label>
                                      <Input id="notaPago" className="h-9 text-xs" placeholder="Ej: Pago en efectivo..." />
                                    </div>
                                    <Button className="w-full h-9" onClick={() => {
                                      const tipo = (document.getElementById("tipoPago") as HTMLSelectElement).value;
                                      const monto = Number((document.getElementById("montoAbono") as HTMLInputElement).value);
                                      const nota = (document.getElementById("notaPago") as HTMLInputElement).value;
                                      if (monto <= 0) return toast.error("El monto debe ser mayor a 0");
                                      addPagoMutation.mutate({ inscripcionId: ins.id, monto, tipo, nota });
                                    }}>
                                      Registrar Movimiento
                                    </Button>
                                  </div>
                                )}

                                <div className="space-y-2">
                                  <h4 className="text-sm font-semibold">Historial de Movimientos</h4>
                                  <InscripcionPagosList inscripcionId={ins.id} moneda={evento.moneda} />
                                </div>
                              </div>
                            </DialogContent>
                          </Dialog>

                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-amber-600" title="Cancelar Inscripción" disabled={ins.estadoPago === 'cancelado'}>
                                <Ban className="h-4 w-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[400px]">
                              <DialogHeader>
                                <DialogTitle>Cancelar Inscripción: {ins.nombreNino}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-4 py-4">
                                <p className="text-sm text-muted-foreground">
                                  ¿Está seguro de cancelar esta inscripción? Se marcará como cancelado y no contará en los cupos.
                                </p>
                                <div className="space-y-2">
                                  <Label htmlFor="refundAmount">Monto a Devolver ({evento.moneda})</Label>
                                  <Input id="refundAmount" type="number" defaultValue={0} placeholder="0.00" />
                                  <p className="text-[10px] text-muted-foreground">Total abonado actualmente: {evento.moneda}{ins.montoPagado}</p>
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="cancelNote">Motivo de Cancelación</Label>
                                  <Input id="cancelNote" placeholder="Ej: Cambio de planes..." />
                                </div>
                                <DialogFooter>
                                  <Button variant="destructive" className="w-full" onClick={() => {
                                    const refund = Number((document.getElementById("refundAmount") as HTMLInputElement).value);
                                    const nota = (document.getElementById("cancelNote") as HTMLInputElement).value;
                                    cancelMutation.mutate({ id: ins.id, refundAmount: refund, nota });
                                  }}>
                                    Confirmar Cancelación
                                  </Button>
                                </DialogFooter>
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

function SignaturePad({ onSave }: { onSave: (base64: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
  }, []);

  const getPos = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const startDrawing = (e: any) => {
    setIsDrawing(true);
    const { x, y } = getPos(e);
    const ctx = canvasRef.current?.getContext("2d");
    ctx?.beginPath();
    ctx?.moveTo(x, y);
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    e.preventDefault();
    const { x, y } = getPos(e);
    const ctx = canvasRef.current?.getContext("2d");
    ctx?.lineTo(x, y);
    ctx?.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const base64 = canvas.toDataURL("image/png");
      onSave(base64);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border-2 border-dashed rounded-lg bg-white touch-none">
        <canvas
          ref={canvasRef}
          width={450}
          height={200}
          className="w-full h-[200px]"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={clear}>Limpiar</Button>
        <Button className="flex-1" onClick={save}>Guardar Firma</Button>
      </div>
    </div>
  );
}

function InscripcionPagosList({ inscripcionId, moneda }: { inscripcionId: number, moneda: string }) {
  const { data: pagos, isLoading } = useQuery({
    queryKey: ["inscripcion-pagos", inscripcionId],
    queryFn: () => getInscripcionPagos(inscripcionId),
  });

  if (isLoading) return <div className="text-center py-2 text-xs text-muted-foreground">Cargando historial...</div>;
  if (!pagos || pagos.length === 0) return <div className="text-center py-2 text-xs text-muted-foreground border border-dashed rounded italic">Sin movimientos registrados.</div>;

  return (
    <div className="space-y-1 max-h-[150px] overflow-y-auto pr-1">
      {pagos.map((p) => (
        <div key={p.id} className="flex items-center justify-between p-2 rounded border bg-muted/5 text-[11px]">
          <div>
            <p className="font-bold uppercase flex items-center gap-1">
              {p.tipo === 'devolucion' && <Ban className="h-3 w-3 text-red-500" />}
              {p.tipo.replace('_', ' ')}
            </p>
            <p className="text-[10px] text-muted-foreground">{p.creadoEn ? format(new Date(p.creadoEn), "dd/MM/yyyy HH:mm") : ''}</p>
            {p.nota && <p className="text-[10px] italic mt-0.5">"{p.nota}"</p>}
          </div>
          <div className={cn("font-bold", p.tipo === 'devolucion' ? "text-red-600" : "text-green-600")}>
            {p.tipo === 'devolucion' ? "-" : "+"}{moneda}{p.monto.toLocaleString()}
          </div>
        </div>
      ))}
    </div>
  );
}
