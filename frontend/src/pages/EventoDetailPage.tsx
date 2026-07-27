import { useState, useMemo, useRef, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getEventoById,
  getEventoSummary,
  getEventoDashboard,
  getEventoInscripciones,
  createEventoInscripcion,
  updateEventoInscripcion,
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
  eventoRetiro,
  updateEvento,
  reenviarQrInscripcion,
} from "@/lib/api";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
  Signature,
  PieChart,
  BarChart2,
  ArrowUpRight,
  ArrowDownRight,
  QrCode,
  LogOut,
  AlertTriangle,
  Eye,
  Pencil,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";

import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { cn, decodeHtmlEntities } from "@/lib/utils";
import { jsPDF } from "jspdf";
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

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
  const [ninoSearchResults, setNinoSearchResults] = useState<any[]>([]);
  const [isSearchingNinos, setIsSearchingNinos] = useState(false);
  const [selectedNino, setSelectedNino] = useState<any | null>(null);
  const [showNinoDropdown, setShowNinoDropdown] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const ninoDropdownRef = useRef<HTMLDivElement>(null);
  const originalNinoData = useRef<any>(null);
  const [editingInscripcion, setEditingInscripcion] = useState<any | null>(null);
  const [formData, setFormData] = useState({
    nombreNino: "",
    edad: "",
    grupo: "",
    responsable: "",
    telefonoResponsable: "",
    telefonoAlternativo: "",
    parentescoResponsable: "",
    parentescoOtroDetalle: "",
    estadoPago: "pendiente",
    montoPagado: "0",
    padeceEnfermedad: false,
    enfermedadDetalle: "",
    presentaAlergias: false,
    alergiasDetalle: "",
    tomaMedicamento: false,
    medicamentoDetalle: "",
  });

  const [cuposEditValue, setCuposEditValue] = useState<number | "">("");
  const [savingCupos, setSavingCupos] = useState(false);

  const { data: evento, isLoading: isLoadingEvento } = useQuery({
    queryKey: ["evento", eventoId],
    queryFn: () => getEventoById(eventoId),
    enabled: hasAccess,
  });

  useEffect(() => {
    if (evento?.cuposLimite != null) {
      setCuposEditValue(evento.cuposLimite);
    }
  }, [evento?.cuposLimite]);

  const handleSaveCupos = async () => {
    if (cuposEditValue === "" || cuposEditValue === (evento?.cuposLimite ?? "")) return;
    setSavingCupos(true);
    try {
      await updateEvento(eventoId, {
        nombre: evento!.nombre,
        fecha: evento!.fecha,
        cuposLimite: Number(cuposEditValue),
      });
      queryClient.invalidateQueries({ queryKey: ["evento", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      toast.success("Meta de inscritos actualizada");
    } catch {
      toast.error("Error al actualizar la meta");
    } finally {
      setSavingCupos(false);
    }
  };

  const { data: summary, isLoading: isLoadingSummary } = useQuery({
    queryKey: ["evento-summary", eventoId],
    queryFn: () => getEventoSummary(eventoId),
    enabled: hasAccess,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const { data: dashboard, isLoading: isLoadingDashboard } = useQuery({
    queryKey: ["evento-dashboard", eventoId],
    queryFn: () => getEventoDashboard(eventoId),
    enabled: hasAccess,
    retry: 1,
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

  // Buscador de niños en tiempo real
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    if (ninoSearchQuery.trim().length >= 2) {
      setIsSearchingNinos(true);
      setShowNinoDropdown(true);
      timeoutId = setTimeout(async () => {
        try {
          const results = await findNinoByName(ninoSearchQuery.trim());
          setNinoSearchResults(results);
        } catch (err) {
          setNinoSearchResults([]);
        } finally {
          setIsSearchingNinos(false);
        }
      }, 300);
    } else {
      setNinoSearchResults([]);
      setIsSearchingNinos(false);
      if (ninoSearchQuery.trim().length === 0) {
        setShowNinoDropdown(false);
      }
    }
    return () => clearTimeout(timeoutId);
  }, [ninoSearchQuery]);

  // Autocompletar campos al seleccionar un niño
  useEffect(() => {
    if (selectedNino) {
      originalNinoData.current = { ...selectedNino };
      const edadCalculada = selectedNino.fechaNacimiento
        ? Math.floor((Date.now() - new Date(selectedNino.fechaNacimiento).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : selectedNino.edad;
      
      setFormData(prev => ({
        ...prev,
        nombreNino: selectedNino.nombre,
        edad: String(edadCalculada),
        grupo: selectedNino.grupo,
        responsable: selectedNino.responsable || "",
        telefonoResponsable: selectedNino.telefonoResponsable || "",
      }));
      setNinoSearchQuery(selectedNino.nombre);
      setNinoSearchResults([]);
      setShowNinoDropdown(false);
    }
  }, [selectedNino]);

  // Reset focusedIndex when dropdown closes or results change
  useEffect(() => {
    if (!showNinoDropdown) {
      setFocusedIndex(-1);
    }
  }, [showNinoDropdown]);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ninoDropdownRef.current && !ninoDropdownRef.current.contains(e.target as Node)) {
        setShowNinoDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Resetear el estado de la inscripción cuando el modal pasa de cerrado a abierto o de abierto a cerrado
  useEffect(() => {
    if (!isInscribirModalOpen) {
      setShowSignaturePad(false);
      setSignatureBase64(null);
      setSelectedNinoId(null);
      setSelectedNino(null);
      setNinoSearchQuery("");
      setNinoSearchResults([]);
      setShowNinoDropdown(false);
      originalNinoData.current = null;
      setEditingInscripcion(null);
      setFormData({
        nombreNino: "",
        edad: "",
        grupo: "",
        responsable: "",
        telefonoResponsable: "",
        telefonoAlternativo: "",
        parentescoResponsable: "",
        parentescoOtroDetalle: "",
        estadoPago: "pendiente",
        montoPagado: "0",
        padeceEnfermedad: false,
        enfermedadDetalle: "",
        presentaAlergias: false,
        alergiasDetalle: "",
        tomaMedicamento: false,
        medicamentoDetalle: "",
      });
    }
  }, [isInscribirModalOpen]);

  const inscribirMutation = useMutation({
    mutationFn: createEventoInscripcion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["ninos-compact"] });
      setIsInscribirModalOpen(false);
      setSelectedNinoId(null);
      setSelectedNino(null);
      originalNinoData.current = null;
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
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Pago actualizado");
    },
  });

  const asistenciaMutation = useMutation({
    mutationFn: ({ id, asistio }: { id: number, asistio: boolean }) =>
      updateInscripcionAsistencia(id, asistio),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteEventoInscripcion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Inscripción eliminada");
    },
  });

  const addPagoMutation = useMutation({
    mutationFn: ({ inscripcionId, ...payload }: { inscripcionId: number, monto: number, tipo: string, nota?: string }) =>
      createInscripcionPago(inscripcionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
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
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      toast.success("Inscripción cancelada");
    },
  });

  const retiroMutation = useMutation({
    mutationFn: (qrData: string) => eventoRetiro(eventoId, qrData),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      if (data.alreadyRetirado) {
        toast.info("Este niño ya fue retirado");
      } else {
        toast.success("Check-out registrado exitosamente");
      }
    },
    onError: (error: any) => {
      toast.error("Error al registrar check-out: " + error.message);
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

  const updateInscripcionMutation = useMutation({
    mutationFn: ({ id, ...payload }: { id: number, nombreNino: string, edad?: number, grupo?: string, responsable?: string, telefonoResponsable?: string, telefonoAlternativo?: string, parentescoResponsable?: string, parentescoOtroDetalle?: string, estadoPago?: string, montoPagado?: number, padeceEnfermedad?: boolean, enfermedadDetalle?: string | null, presentaAlergias?: boolean, alergiasDetalle?: string | null, tomaMedicamento?: boolean, medicamentoDetalle?: string | null, updateNinoProfile?: any }) =>
      updateEventoInscripcion(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento-summary", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-dashboard", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["evento-inscripciones", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["ninos-compact"] });
      setIsInscribirModalOpen(false);
      setEditingInscripcion(null);
      setSelectedNinoId(null);
      setSelectedNino(null);
      originalNinoData.current = null;
      toast.success("Inscripción actualizada exitosamente");
    },
    onError: (error: any) => {
      toast.error("Error al actualizar inscripción: " + error.message);
    },
  });

  const handleInscribir = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const basePayload: any = {
      ninoId: selectedNino?.id || null,
      nombreNino: formData.nombreNino,
      edad: Number(formData.edad) || undefined,
      grupo: formData.grupo || null,
      responsable: formData.responsable,
      telefonoResponsable: formData.telefonoResponsable,
      telefonoAlternativo: formData.telefonoAlternativo || null,
      parentescoResponsable: formData.parentescoResponsable || null,
      parentescoOtroDetalle: formData.parentescoOtroDetalle || null,
      estadoPago: formData.estadoPago,
      montoPagado: Number(formData.montoPagado) || 0,
      padeceEnfermedad: formData.padeceEnfermedad,
      enfermedadDetalle: formData.padeceEnfermedad ? formData.enfermedadDetalle : null,
      presentaAlergias: formData.presentaAlergias,
      alergiasDetalle: formData.presentaAlergias ? formData.alergiasDetalle : null,
      tomaMedicamento: formData.tomaMedicamento,
      medicamentoDetalle: formData.tomaMedicamento ? formData.medicamentoDetalle : null,
    };

    // If a child was selected, detect profile changes to sync back to ninos table
    if (selectedNino && originalNinoData.current) {
      const orig = originalNinoData.current;
      const profileUpdates: Record<string, any> = {};
      if (formData.nombreNino !== orig.nombre) profileUpdates.nombre = formData.nombreNino;
      if (formData.grupo !== orig.grupo) profileUpdates.grupo = formData.grupo;
      if (formData.responsable !== (orig.responsable || "")) profileUpdates.responsable = formData.responsable;
      if (formData.telefonoResponsable !== (orig.telefonoResponsable || "")) profileUpdates.telefonoResponsable = formData.telefonoResponsable;
      if (Object.keys(profileUpdates).length > 0) {
        basePayload.updateNinoProfile = profileUpdates;
      }
    }

    if (editingInscripcion) {
      updateInscripcionMutation.mutate({ id: editingInscripcion.id, ...basePayload });
    } else {
      const payload = {
        ...basePayload,
        eventoId,
        asistio: false,
        autorizacionFirmada: !!signatureBase64,
        firmaImagen: signatureBase64,
        firmaFecha: signatureBase64 ? new Date().toISOString() : null,
      };
      inscribirMutation.mutate(payload);
    }
  };

  const generatePDF = (ins: any) => {
    const doc = new jsPDF();
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    const margin = 18;
    const contentW = pw - margin * 2;

    const today = format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: es });

    // ── Borde decorativo ──
    doc.setDrawColor(41, 98, 163);
    doc.setLineWidth(1.5);
    doc.rect(margin - 2, margin - 2, contentW + 4, ph - margin * 2 + 4);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.rect(margin - 4, margin - 4, contentW + 8, ph - margin * 2 + 8);

    // ── Encabezado ──
    doc.setFontSize(20);
    doc.setTextColor(41, 98, 163);
    doc.text("MINISTERIO INFANTIL", pw / 2, 28, { align: "center" });

    doc.setDrawColor(41, 98, 163);
    doc.setLineWidth(0.8);
    doc.line(margin + 10, 33, pw - margin - 10, 33);

    doc.setFontSize(15);
    doc.setTextColor(60, 60, 60);
    doc.text("CARTA DE AUTORIZACIÓN Y PARTICIPACIÓN", pw / 2, 43, { align: "center" });

    doc.setFontSize(9);
    doc.setTextColor(140, 140, 140);
    doc.text(`Documento generado el ${today}`, pw / 2, 50, { align: "center" });

    // ── Datos del Evento ──
    let y = 62;
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("DATOS DEL EVENTO", margin, y); y += 2;
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pw - margin, y); y += 6;

    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    const eventDateStr = evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : "Sin fecha";
    doc.text(`Evento: ${evento.nombre}`, margin, y); y += 6;
    doc.text(`Fecha del evento: ${eventDateStr}`, margin, y); y += 6;
    doc.text(`Lugar: ${evento.lugar || "Sin definir"}`, margin, y); y += 10;

    // ── Datos del Participante ──
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("DATOS DEL PARTICIPANTE", margin, y); y += 2;
    doc.line(margin, y, pw - margin, y); y += 6;

    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(`Nombre completo: ${ins.nombreNino}`, margin, y); y += 6;
    doc.text(`Edad: ${ins.edad} años`, margin, y); y += 6;
    doc.text(`Aula / Grupo: ${ins.grupo || "Sin definir"}`, margin, y); y += 10;

    // ── Datos del Responsable ──
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("DATOS DEL RESPONSABLE / PADRE O TUTOR", margin, y); y += 2;
    doc.line(margin, y, pw - margin, y); y += 6;

    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(`Nombre: ${ins.responsable || "____________________"}`, margin, y); y += 6;
    doc.text(`Teléfono: ${ins.telefonoResponsable || "____________________"}`, margin, y); y += 10;

    // ── Cuerpo de autorización ──
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("AUTORIZACIÓN", margin, y); y += 2;
    doc.line(margin, y, pw - margin, y); y += 7;

    doc.setFontSize(11);
    doc.setTextColor(40, 40, 40);
    const authText = `Yo, ${ins.responsable || "____________________"}, mayor de edad, identificado como padre, madre o tutor legal del menor ${ins.nombreNino}, por medio de la presente AUTORIZO expresamente su participación en el evento "${evento.nombre}" a realizarse el día ${evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "dd 'de' MMMM 'de' yyyy", { locale: es }) : '___'} en ${evento.lugar || 'el lugar designado'}. Asimismo, autorizo al personal del Ministerio Infantil Lidera a tomar las medidas necesarias para el cuidado y bienestar del menor durante el evento.`;
    const splitText = doc.splitTextToSize(authText, contentW);
    doc.text(splitText, margin, y);
    y += splitText.length * 5.5 + 8;

    // ── Fecha del documento ──
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(`Fecha de esta declaración: ${today}`, margin, y); y += 12;

    // ── Firma ──
    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);

    if (ins.firmaImagen) {
      doc.addImage(ins.firmaImagen, "PNG", margin, y, 60, 22);
      y += 28;
    } else {
      y += 8;
      doc.line(margin, y, margin + 70, y); y += 2;
      doc.setFontSize(8);
      doc.setTextColor(140, 140, 140);
      doc.text("Firma del responsable", margin, y + 4);
      y += 8;
    }

    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(`Nombre: ${ins.responsable || "____________________"}`, margin, y); y += 7;
    doc.text(`Teléfono: ${ins.telefonoResponsable || "____________________"}`, margin, y); y += 7;
    const fechaFirma = ins.firmaFecha ? format(new Date(ins.firmaFecha), "dd 'de' MMMM 'de' yyyy, HH:mm", { locale: es }) : today;
    doc.text(`Fecha de firma: ${fechaFirma}`, margin, y);

    // ── Pie de página ──
    doc.setFontSize(7);
    doc.setTextColor(160, 160, 160);
    doc.text("Iglesia Cristiana Cuadrangular — Ministerio Infantil", pw / 2, ph - 16, { align: "center" });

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

  const PAYMENT_COLORS = ["#22c55e", "#06b6d4", "#f59e0b", "#3b82f6", "#ef4444"];
  const GROUP_COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff7300", "#00C49F", "#0088FE", "#FFBB28", "#FF8042"];

  if (!hasAccess) {
    return null;
  }

  if (isLoadingEvento) return <AppLayout><div className="p-8 text-center">Cargando evento...</div></AppLayout>;
  if (!evento) return <AppLayout><div className="p-8 text-center text-destructive">Evento no encontrado</div></AppLayout>;

  // Dashboard data
  const d = dashboard;
  const totalInscritos = d?.totalInscritos || 0;
  const totalRecaudado = d?.totalRecaudado || 0;
  const totalEsperado = d?.totalEsperado || 0;
  const saldoPendiente = d?.saldoPendiente || 0;
  const metaInscritos = d?.metaInscritos || 0;
  const faltanParaMeta = d?.faltanParaMeta ?? 0;
  const progresoRecaudacion = totalEsperado > 0 ? Math.min(100, Math.round((totalRecaudado / totalEsperado) * 100)) : 0;
  const porEstadoPago = d?.porEstadoPago || { pendiente: 0, pagado: 0, abono: 0, exonerado: 0, cancelado: 0 };
  const montosPorEstado = d?.montosPorEstado || { pendiente: 0, pagado: 0, abono: 0, exonerado: 0, cancelado: 0 };
  const asistencia = d?.asistencia || { asistieron: 0, noAsistieron: 0, sinMarcar: 0, retirados: 0, enElEvento: 0, eventoYaPaso: false, mostrarAsistencia: false };
  const porGrupo = d?.porGrupo || [];

  return (
    <AppLayout>
      <div className="space-y-6 pb-12">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/eventos")}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{decodeHtmlEntities(evento.nombre)}</h1>
            <p className="text-muted-foreground">
              {evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : 'Sin fecha'} • {evento.lugar || "Sin lugar definido"}
            </p>
          </div>
        </div>

        {/* Meta de inscripciones editable */}
        <div className="flex items-center gap-3 bg-muted/30 border rounded-lg px-4 py-2.5">
          <span className="text-sm text-muted-foreground">Meta de inscritos:</span>
          <Input
            type="number"
            className="w-24 h-8"
            value={cuposEditValue}
            onChange={(e) => setCuposEditValue(e.target.value === "" ? "" : Number(e.target.value))}
            min={0}
            placeholder={evento.cuposLimite ? String(evento.cuposLimite) : "Sin límite"}
          />
          <span className="text-xs text-muted-foreground">cupos</span>
          <Button
            size="sm"
            variant="outline"
            className="h-8"
            onClick={handleSaveCupos}
            disabled={savingCupos || cuposEditValue === "" || cuposEditValue === (evento.cuposLimite ?? "")}
          >
            {savingCupos ? "Guardando..." : "Guardar"}
          </Button>
          {evento.cuposLimite != null && (
            <span className="text-xs text-muted-foreground ml-auto">
              Actual: {evento.cuposLimite} cupos
            </span>
          )}
        </div>

        {/* DASHBOARD DE EVENTOS - NUEVA SECCIÓN */}
        <div className="space-y-6">
          {/* Row 1: KPIs principales */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Inscritos</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalInscritos}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Pagados</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{porEstadoPago.pagado || 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Con Abono</CardTitle>
                <ArrowUpRight className="h-4 w-4 text-cyan-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-cyan-600">{porEstadoPago.abono || 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Faltan para la Meta</CardTitle>
                <Clock className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-amber-600">{faltanParaMeta}</div>
                <p className="text-xs text-muted-foreground mt-1">de {metaInscritos} niños esperados</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Exonerados</CardTitle>
                <CheckCircle className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">{porEstadoPago.exonerado || 0}</div>
              </CardContent>
            </Card>
          </div>

          {/* Row 2: Financial progress + payment breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Financial Progress Card */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Recaudación</CardTitle>
                <Wallet className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{evento.moneda}{totalRecaudado.toLocaleString()}</span>
                  <span className="text-muted-foreground">de {evento.moneda}{totalEsperado.toLocaleString()}</span>
                </div>
                <Progress value={progresoRecaudacion} className="h-3" />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{progresoRecaudacion}% completado</span>
                  <span className={saldoPendiente > 0 ? "text-amber-600" : "text-green-600"}>
                    {saldoPendiente > 0 
                      ? `Faltan ${evento.moneda}${saldoPendiente.toLocaleString()}` 
                      : `Superado por ${evento.moneda}${Math.abs(saldoPendiente).toLocaleString()}`}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Payment Breakdown - Donut Chart */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Desglose de Pagos</CardTitle>
                <PieChart className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="h-[200px] flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsPieChart>
                      <Pie
                        data={[
                          { name: "Pagado", value: montosPorEstado.pagado || 0, color: PAYMENT_COLORS[0] },
                          { name: "Con Abono", value: montosPorEstado.abono || 0, color: PAYMENT_COLORS[1] },
                          { name: "Pendiente", value: montosPorEstado.pendiente || 0, color: PAYMENT_COLORS[2] },
                          { name: "Exonerado", value: montosPorEstado.exonerado || 0, color: PAYMENT_COLORS[3] },
                        ].filter(d => d.value > 0)}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        label={({ name, value }) => `${name}: ${evento.moneda}${value.toLocaleString()}`}
                        labelLine={false}
                      >
                        {[
                          { name: "Pagado", value: montosPorEstado.pagado || 0, color: PAYMENT_COLORS[0] },
                          { name: "Con Abono", value: montosPorEstado.abono || 0, color: PAYMENT_COLORS[1] },
                          { name: "Pendiente", value: montosPorEstado.pendiente || 0, color: PAYMENT_COLORS[2] },
                          { name: "Exonerado", value: montosPorEstado.exonerado || 0, color: PAYMENT_COLORS[3] },
                        ].filter(d => d.value > 0).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => [`${evento.moneda}${value.toLocaleString()}`, "monto"]} />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Row 3: Attendance + Group breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Attendance Card */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Asistencia</CardTitle>
                <BarChart2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                {!asistencia.mostrarAsistencia ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <p className="font-medium">El evento aún no ha ocurrido</p>
                    <p className="text-sm mt-1">Total inscritos: {totalInscritos}</p>
                  </div>
                ) : (
                  <>
                  {!asistencia.eventoYaPaso && (
                    <div className="bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3 text-xs text-amber-700 font-medium text-center">
                      Evento se realiza el día de hoy
                    </div>
                  )}
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="bg-green-50 rounded p-2">
                        <p className="text-green-700 font-bold text-lg">{asistencia.enElEvento}</p>
                        <p className="text-green-600">En el evento</p>
                      </div>
                      <div className="bg-orange-50 rounded p-2">
                        <p className="text-orange-700 font-bold text-lg">{asistencia.retirados}</p>
                        <p className="text-orange-600">Retirados</p>
                      </div>
                      <div className="bg-blue-50 rounded p-2">
                        <p className="text-blue-700 font-bold text-lg">{asistencia.asistieron}</p>
                        <p className="text-blue-600">Total presentes</p>
                      </div>
                    </div>
                    <div className="h-[180px] flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={[
                            { name: "Asistieron", value: asistencia.asistieron, color: PAYMENT_COLORS[0] },
                            { name: "Retirados", value: asistencia.retirados, color: "#f97316" },
                            { name: "No asistieron", value: asistencia.noAsistieron, color: PAYMENT_COLORS[4] },
                            { name: "Sin marcar", value: asistencia.sinMarcar, color: PAYMENT_COLORS[2] },
                          ].filter(d => d.value > 0)}
                          layout="vertical"
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis type="number" tickFormatter={v => v} />
                          <YAxis type="category" dataKey="name" width={80} />
                          <Tooltip formatter={(value: number) => [value, "personas"]} />
                          <Legend />
                          <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                            {[
                              { name: "Asistieron", value: asistencia.asistieron, color: PAYMENT_COLORS[0] },
                              { name: "Retirados", value: asistencia.retirados, color: "#f97316" },
                              { name: "No asistieron", value: asistencia.noAsistieron, color: PAYMENT_COLORS[4] },
                              { name: "Sin marcar", value: asistencia.sinMarcar, color: PAYMENT_COLORS[2] },
                            ].filter(d => d.value > 0).map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Group/Aula Breakdown */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">Inscritos por Aula</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {porGrupo.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4">Sin datos de aula</p>
                  ) : (
                    porGrupo.map((g, index) => (
                      <div key={g.grupo} className="flex items-center justify-between p-2 rounded border bg-muted/30">
                        <div className="flex items-center gap-3">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: GROUP_COLORS[index % GROUP_COLORS.length] }}
                          />
                          <span className="font-medium text-sm">{g.grupo}</span>
                        </div>
                        <span className="text-lg font-bold text-primary">{g.cantidad}</span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
        {/* FIN DASHBOARD DE EVENTOS */}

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
            <Button variant="outline" className="border-emerald-500 text-emerald-600 hover:bg-emerald-50" onClick={() => navigate(`/eventos/${eventoId}/checkin`)}>
              <QrCode className="mr-2 h-4 w-4" />
              Escanear Check-in
            </Button>
            <Button variant="outline" className="border-amber-500 text-amber-600 hover:bg-amber-50" onClick={() => navigate(`/eventos/${eventoId}/retiro`)}>
              <QrCode className="mr-2 h-4 w-4" />
              Escanear Retiro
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
                  <DialogTitle>Asistencia: {decodeHtmlEntities(evento.nombre)}</DialogTitle>
                  <DialogDescription className="sr-only">Modal para tomar asistencia de los inscritos en el evento</DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto py-4 space-y-2">
                  {(Array.isArray(inscripciones) ? inscripciones : []).map(ins => (
                    <div key={ins.id} className="flex items-center justify-between p-3 rounded-lg border bg-card/50">
                      <div>
                        <p className="font-medium text-sm">{decodeHtmlEntities(ins.nombreNino)}</p>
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
                setSelectedNino(null);
                setNinoSearchQuery("");
                setNinoSearchResults([]);
                setShowNinoDropdown(false);
                originalNinoData.current = null;
                setEditingInscripcion(null);
                setFormData({
                  nombreNino: "",
                  edad: "",
                  grupo: "",
                  responsable: "",
                  telefonoResponsable: "",
                  telefonoAlternativo: "",
                  parentescoResponsable: "",
                  parentescoOtroDetalle: "",
                  estadoPago: "pendiente",
                  montoPagado: "0",
                  padeceEnfermedad: false,
                  enfermedadDetalle: "",
                  presentaAlergias: false,
                  alergiasDetalle: "",
                  tomaMedicamento: false,
                  medicamentoDetalle: "",
                });
              }
            }}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Inscribir Niño
                </Button>
              </DialogTrigger>
              <DialogContent className={cn("sm:max-w-[500px] max-h-[85vh] transition-all overflow-y-auto", showSignaturePad && "sm:max-w-[600px]")}>
                <DialogHeader>
                  <DialogTitle>{showSignaturePad ? "Autorización Digital" : editingInscripcion ? "Editar Inscripción" : "Nueva Inscripción"}</DialogTitle>
                  <DialogDescription className="sr-only">{showSignaturePad ? "Panel para capturar la firma digital del responsable" : editingInscripcion ? "Formulario para editar una inscripción existente" : "Formulario para inscribir a un niño en el evento"}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleInscribir} className="space-y-4 pt-4">
                  {!showSignaturePad ? (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="ninoSearch">Buscar niño registrado</Label>
                        <div className="relative" ref={ninoDropdownRef}>
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                          <Input
                            id="ninoSearch"
                            placeholder="Buscar niño por nombre..."
                            className="pl-9"
                            value={ninoSearchQuery}
onChange={(e) => {
                               setNinoSearchQuery(e.target.value);
                               setFocusedIndex(-1);
                               if (e.target.value.trim().length >= 2) {
                                 setShowNinoDropdown(true);
                               } else {
                                 setShowNinoDropdown(false);
                               }
                             }}
                             onFocus={() => {
                               if (ninoSearchQuery.trim().length >= 2) {
                                 setShowNinoDropdown(true);
                               }
                             }}
                             onKeyDown={(e) => {
                               if (!showNinoDropdown || ninoSearchResults.length === 0) return;
                               const items = ninoSearchResults.length;
                               switch (e.key) {
                                 case 'ArrowDown':
                                   e.preventDefault();
                                   setFocusedIndex(prev => (prev < items - 1 ? prev + 1 : 0));
                                   break;
                                 case 'ArrowUp':
                                   e.preventDefault();
                                   setFocusedIndex(prev => (prev > 0 ? prev - 1 : items - 1));
                                   break;
                                 case 'Enter':
                                   e.preventDefault();
                                   if (focusedIndex >= 0 && focusedIndex < ninoSearchResults.length) {
                                     const nino = ninoSearchResults[focusedIndex];
                                     setSelectedNino(nino);
                                     setSelectedNinoId(nino.id);
                                   }
                                   break;
                                 case 'Escape':
                                   setShowNinoDropdown(false);
                                   setFocusedIndex(-1);
                                   break;
                               }
                             }}
                          />
                          {showNinoDropdown && (
                            <div className="absolute z-50 mt-1 w-full rounded-lg border bg-popover text-popover-foreground shadow-md max-h-60 overflow-auto">
                              {isSearchingNinos ? (
                                <div className="px-3 py-2 text-sm text-muted-foreground">Buscando...</div>
                              ) : ninoSearchResults.length === 0 && ninoSearchQuery.trim().length >= 2 ? (
                                <div className="px-3 py-2 text-sm text-muted-foreground">
                                  No se encontraron niños con ese nombre
                                </div>
                              ) : null}
                              {ninoSearchResults.map((nino, index) => (
                                <div
                                  key={nino.id}
                                  className={cn(
                                    "px-3 py-2 text-sm cursor-pointer hover:bg-accent hover:text-accent-foreground flex flex-col gap-1",
                                    focusedIndex === index && "bg-primary/10 text-primary"
                                  )}
                                  onClick={() => {
                                    setSelectedNino(nino);
                                    setSelectedNinoId(nino.id);
                                    setFocusedIndex(-1);
                                  }}
                                >
<span className="font-medium">{decodeHtmlEntities(nino.nombre)}</span>
                                   <span className="text-xs text-muted-foreground">
                                     Aula: {decodeHtmlEntities(nino.grupo || "")} - Edad: {nino.edad} años
                                   </span>
                                </div>
                              ))}
                              <div
                                className="px-3 py-2 text-sm cursor-pointer hover:bg-accent hover:text-accent-foreground flex items-center gap-2 text-muted-foreground border-t"
                                onClick={() => {
                                  setSelectedNino(null);
                                  setSelectedNinoId(null);
                                  originalNinoData.current = null;
                                  setFormData(prev => ({
                                    ...prev,
                                    nombreNino: "",
                                    edad: "",
                                    grupo: "",
                                    responsable: "",
                                    telefonoResponsable: "",
                                  }));
                                  setNinoSearchQuery("");
                                  setShowNinoDropdown(false);
                                }}
                              >
                                <span className="text-xs bg-muted px-2 py-0.5 rounded">Manual</span>
                                Ingreso Manual
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {selectedNinoId && (
                        <div className="flex items-center justify-between p-2 rounded-md bg-blue-50 border border-blue-200 text-xs text-blue-700">
                          <span className="font-medium">
                            ✓ Niño seleccionado: {formData.nombreNino}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                            onClick={() => {
                              setSelectedNino(null);
                              setSelectedNinoId(null);
                              originalNinoData.current = null;
                              setNinoSearchQuery("");
                              setFormData({
                                ...formData,
                                nombreNino: "",
                                edad: "",
                                grupo: "",
                                responsable: "",
                                telefonoResponsable: "",
                                parentescoResponsable: "",
                                parentescoOtroDetalle: "",
                              });
                            }}
                          >
                            Ingreso Manual / Limpiar
                          </Button>
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label htmlFor="nombreNino">Nombre Completo</Label>
                        <Input
                          id="nombreNino"
                          name="nombreNino"
                          required
                          value={formData.nombreNino}
                          onChange={(e) => setFormData({ ...formData, nombreNino: e.target.value })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="edad">Edad</Label>
                          <Input
                            id="edad"
                            name="edad"
                            type="number"
                            value={formData.edad}
                            onChange={(e) => setFormData({ ...formData, edad: e.target.value })}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="grupo">Aula</Label>
                          <Input
                            id="grupo"
                            name="grupo"
                            value={formData.grupo}
                            onChange={(e) => setFormData({ ...formData, grupo: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="responsable">Responsable</Label>
                          <Input
                            id="responsable"
                            name="responsable"
                            value={formData.responsable}
                            onChange={(e) => setFormData({ ...formData, responsable: e.target.value })}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="telefonoResponsable">Teléfono</Label>
                          <Input
                            id="telefonoResponsable"
                            name="telefonoResponsable"
                            value={formData.telefonoResponsable}
                            onChange={(e) => setFormData({ ...formData, telefonoResponsable: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="telefonoAlternativo">Teléfono Alternativo</Label>
                          <Input
                            id="telefonoAlternativo"
                            name="telefonoAlternativo"
                            placeholder="Opcional"
                            value={formData.telefonoAlternativo}
                            onChange={(e) => setFormData({ ...formData, telefonoAlternativo: e.target.value })}
                          />
                        </div>
                      </div>
                      {/* MEJORA 4: Selector de parentesco */}
                      <div className="space-y-2">
                        <Label htmlFor="parentescoResponsable">Parentesco del Responsable</Label>
                        <select
                          id="parentescoResponsable"
                          name="parentescoResponsable"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          value={formData.parentescoResponsable}
                          onChange={(e) => setFormData({ ...formData, parentescoResponsable: e.target.value })}
                        >
                          <option value="">Seleccionar parentesco</option>
                          <option value="Papá">Papá</option>
                          <option value="Mamá">Mamá</option>
                          <option value="Tío">Tío</option>
                          <option value="Tía">Tía</option>
                          <option value="Abuelo">Abuelo</option>
                          <option value="Abuela">Abuela</option>
                          <option value="Otro">Otro</option>
                        </select>
                      </div>
                      {formData.parentescoResponsable === "Otro" && (
                        <div className="space-y-2">
                          <Label htmlFor="parentescoOtroDetalle">Especificar parentesco</Label>
                          <Input
                            id="parentescoOtroDetalle"
                            name="parentescoOtroDetalle"
                            placeholder="Ej: Hermano, Primo, Tutor legal..."
                            value={formData.parentescoOtroDetalle}
                            onChange={(e) => setFormData({ ...formData, parentescoOtroDetalle: e.target.value })}
                          />
                        </div>
                      )}

                      {/* SECCIÓN: Información Médica Básica */}
                      <div className="space-y-4 pt-4 border-t">
                        <Label className="text-sm font-medium text-primary">Información Médica Básica</Label>
                        <p className="text-xs text-muted-foreground">Marque "Sí" solo si aplica y complete el detalle correspondiente</p>
                        
                        <div className="space-y-3">
                          <div className="grid grid-cols-12 gap-4">
                            <div className="col-span-4 space-y-1">
                              <Label htmlFor="padeceEnfermedad" className="text-sm">¿Padece alguna enfermedad?</Label>
                              <select
                                id="padeceEnfermedad"
                                name="padeceEnfermedad"
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={formData.padeceEnfermedad ? "true" : "false"}
                                onChange={(e) => setFormData({ ...formData, padeceEnfermedad: e.target.value === "true" })}
                              >
                                <option value="false">No</option>
                                <option value="true">Sí</option>
                              </select>
                            </div>
                            <div className="col-span-8 space-y-1" id="enfermedadDetalleContainer">
                              {formData.padeceEnfermedad && (
                                <>
                                  <Label htmlFor="enfermedadDetalle" className="text-sm">¿Cuál?</Label>
                                  <Input
                                    id="enfermedadDetalle"
                                    name="enfermedadDetalle"
                                    placeholder="Describa la enfermedad"
                                    value={formData.enfermedadDetalle}
                                    onChange={(e) => setFormData({ ...formData, enfermedadDetalle: e.target.value })}
                                  />
                                </>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-12 gap-4">
                            <div className="col-span-4 space-y-1">
                              <Label htmlFor="presentaAlergias" className="text-sm">¿Presenta alergias?</Label>
                              <select
                                id="presentaAlergias"
                                name="presentaAlergias"
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={formData.presentaAlergias ? "true" : "false"}
                                onChange={(e) => setFormData({ ...formData, presentaAlergias: e.target.value === "true" })}
                              >
                                <option value="false">No</option>
                                <option value="true">Sí</option>
                              </select>
                            </div>
                            <div className="col-span-8 space-y-1" id="alergiasDetalleContainer">
                              {formData.presentaAlergias && (
                                <>
                                  <Label htmlFor="alergiasDetalle" className="text-sm">¿Cuáles?</Label>
                                  <Input
                                    id="alergiasDetalle"
                                    name="alergiasDetalle"
                                    placeholder="Describa las alergias"
                                    value={formData.alergiasDetalle}
                                    onChange={(e) => setFormData({ ...formData, alergiasDetalle: e.target.value })}
                                  />
                                </>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-12 gap-4">
                            <div className="col-span-4 space-y-1">
                              <Label htmlFor="tomaMedicamento" className="text-sm">¿Toma algún medicamento?</Label>
                              <select
                                id="tomaMedicamento"
                                name="tomaMedicamento"
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={formData.tomaMedicamento ? "true" : "false"}
                                onChange={(e) => setFormData({ ...formData, tomaMedicamento: e.target.value === "true" })}
                              >
                                <option value="false">No</option>
                                <option value="true">Sí</option>
                              </select>
                            </div>
                            <div className="col-span-8 space-y-1" id="medicamentoDetalleContainer">
                              {formData.tomaMedicamento && (
                                <>
                                  <Label htmlFor="medicamentoDetalle" className="text-sm">¿Cuál?</Label>
                                  <Input
                                    id="medicamentoDetalle"
                                    name="medicamentoDetalle"
                                    placeholder="Nombre del medicamento y dosis"
                                    value={formData.medicamentoDetalle}
                                    onChange={(e) => setFormData({ ...formData, medicamentoDetalle: e.target.value })}
                                  />
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-2 border-t">
                        <div className="space-y-2">
                          <Label htmlFor="estadoPago">Estado de Pago</Label>
                          <select
                            id="estadoPago"
                            name="estadoPago"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            value={formData.estadoPago}
                            onChange={(e) => setFormData({ ...formData, estadoPago: e.target.value })}
                          >
                            <option value="pendiente">Pendiente</option>
                            <option value="pagado">Pagado</option>
                            <option value="abono">Parcial (Abono)</option>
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
                            value={formData.montoPagado}
                            onChange={(e) => setFormData({ ...formData, montoPagado: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-4">
                        <Button type="button" variant="outline" onClick={() => { setIsInscribirModalOpen(false); setSelectedNinoId(null); }} className="w-full sm:w-auto">
                          Cancelar
                        </Button>
                        {!editingInscripcion && (
                          <Button type="button" variant="secondary" onClick={() => setShowSignaturePad(true)} className="w-full sm:w-auto">
                            Siguiente: Autorización
                          </Button>
                        )}
                        <Button type="submit" disabled={inscribirMutation.isPending || updateInscripcionMutation.isPending} className="w-full sm:w-auto">
                          {editingInscripcion ? "Guardar Cambios" : "Registrar sin firma"}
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
                      <div className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-3 pt-4">
                        <Button type="button" variant="ghost" onClick={() => setShowSignaturePad(false)} className="w-full sm:w-auto">
                          Atrás
                        </Button>
                        <Button type="submit" disabled={inscribirMutation.isPending || updateInscripcionMutation.isPending} className="w-full sm:w-auto">
                          {editingInscripcion
                            ? (updateInscripcionMutation.isPending ? "Guardando..." : "Guardar Cambios")
                            : (inscribirMutation.isPending ? "Inscribiendo..." : "Finalizar Inscripción")}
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
<div className="flex items-center gap-2">
  <div className="font-medium">{decodeHtmlEntities(ins.nombreNino)}</div>
  {(ins.padeceEnfermedad || ins.presentaAlergias || ins.tomaMedicamento) && (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-6 w-6 p-0 text-red-600 hover:bg-red-50" title="Ver información médica">
          <AlertTriangle className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Información Médica: {decodeHtmlEntities(ins.nombreNino)}</DialogTitle>
          <DialogDescription className="sr-only">Detalles de información médica básica del inscrito</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          {ins.padeceEnfermedad && (
            <div className="p-3 rounded border bg-red-50">
              <p className="text-sm font-semibold text-red-700">¿Padece alguna enfermedad?</p>
              <p className="text-sm mt-1">{ins.enfermedadDetalle || "No especificado"}</p>
            </div>
          )}
          {ins.presentaAlergias && (
            <div className="p-3 rounded border bg-amber-50">
              <p className="text-sm font-semibold text-amber-700">¿Presenta alergias?</p>
              <p className="text-sm mt-1">{ins.alergiasDetalle || "No especificado"}</p>
            </div>
          )}
          {ins.tomaMedicamento && (
            <div className="p-3 rounded border bg-blue-50">
              <p className="text-sm font-semibold text-blue-700">¿Toma algún medicamento?</p>
              <p className="text-sm mt-1">{ins.medicamentoDetalle || "No especificado"}</p>
            </div>
          )}
          {!ins.padeceEnfermedad && !ins.presentaAlergias && !ins.tomaMedicamento && (
            <p className="text-sm text-muted-foreground text-center">Sin información médica registrada</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )}
</div>
<div className="text-[10px] text-muted-foreground md:hidden">{decodeHtmlEntities(ins.grupo || "")}</div>
</td>
<td className="px-4 py-3 hidden md:table-cell">{decodeHtmlEntities(ins.grupo || "")}</td>
                       <td className="px-4 py-3 hidden sm:table-cell">
<div className="text-xs">{decodeHtmlEntities(ins.responsable)}</div>
                         <div className="text-[10px] text-muted-foreground">{decodeHtmlEntities(ins.telefonoResponsable)}</div>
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
                        <div className="flex flex-col gap-0.5">
                          {ins.asistio ? (
                            ins.retirado ? (
                              <span className="inline-flex items-center w-fit rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                                Retirado
                              </span>
                            ) : (
                              <span className="inline-flex items-center w-fit rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">
                                Presente
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center w-fit rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                              Ausente
                            </span>
                          )}

                          {ins.asistio && ins.asistioAt && (
                            <span className="text-[9px] text-muted-foreground whitespace-nowrap block" title={`Entrada registrada: ${new Date(ins.asistioAt).toLocaleTimeString()}`}>
                              Entrada: {(() => {
                                try {
                                  return format(new Date(ins.asistioAt), "HH:mm");
                                } catch {
                                  return "";
                                }
                              })()}
                            </span>
                          )}
                          {ins.asistio && ins.retirado && ins.retiradoAt && (
                            <span className="text-[9px] text-muted-foreground whitespace-nowrap block" title={`Salida registrada: ${new Date(ins.retiradoAt).toLocaleTimeString()}`}>
                              Salida: {(() => {
                                try {
                                  return format(new Date(ins.retiradoAt), "HH:mm");
                                } catch {
                                  return "";
                                }
                              })()}
                            </span>
                          )}
                        </div>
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
                                <DialogTitle>Autorización: {decodeHtmlEntities(ins.nombreNino)}</DialogTitle>
                                <DialogDescription className="sr-only">Detalles de autorización para el inscrito</DialogDescription>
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
                                    {ins.asistio && !ins.retirado && (
                             <Button
                               variant="ghost"
                               size="icon"
                               className="h-8 w-8 text-orange-600"
                               title="Check-out (Salida)"
                               onClick={async () => {
                                 if (window.confirm(`¿Confirmar check-out de ${ins.nombreNino}?`)) {
                                   const qrPayload = `ch-checkin:${eventoId}:${ins.id}:${ins.qrToken || ""}`;
                                   retiroMutation.mutate(qrPayload);
                                 }
                               }}
                               disabled={retiroMutation.isPending}
                             >
                               <LogOut className="h-4 w-4" />
                             </Button>
                           )}

                           <Dialog>
                                      <DialogTrigger asChild>
                                        <Button size="sm" variant={ins.autorizacionFirmada ? "secondary" : "default"}>
                                          {ins.autorizacionFirmada ? "Re-firmar" : "Firmar"}
                                        </Button>
                                      </DialogTrigger>
                                      <DialogContent className="sm:max-w-[500px]">
                                        <DialogHeader>
<DialogTitle>Firma Digital: {decodeHtmlEntities(ins.nombreNino)}</DialogTitle>
                                       <DialogDescription className="sr-only">Panel para capturar la firma digital del responsable</DialogDescription>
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
                                <DialogTitle>Pagos y Abonos: {decodeHtmlEntities(ins.nombreNino)}</DialogTitle>
                                <DialogDescription className="sr-only">Gestión de pagos y abonos para el inscrito</DialogDescription>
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
                                <DialogTitle>Cancelar Inscripción: {decodeHtmlEntities(ins.nombreNino)}</DialogTitle>
                                <DialogDescription className="sr-only">Confirmación para cancelar la inscripción del niño</DialogDescription>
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
                              className="h-8 w-8 text-green-600"
                              title="Reenviar QR por WhatsApp"
                              onClick={async () => {
                                if (window.confirm(`¿Reenviar QR de ${ins.nombreNino} al ${ins.telefonoResponsable}?`)) {
                                  try {
                                    const result = await reenviarQrInscripcion(eventoId, ins.id);
                                    toast.success(`QR reenviado a ${result.telefono}`);
                                  } catch (err: any) {
                                    toast.error(err?.message || "Error al reenviar el QR");
                                  }
                                }
                              }}
                            >
                              <QrCode className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-primary"
                              title="Editar inscripción"
                              onClick={() => {
                                setEditingInscripcion(ins);
                                if (ins.ninoId) {
                                  const nino = Array.isArray(ninosRegistrados) ? ninosRegistrados.find((n: any) => n.id === ins.ninoId) : null;
                                  if (nino) {
                                    setSelectedNino(nino);
                                    setSelectedNinoId(nino.id);
                                    setNinoSearchQuery(nino.nombre);
                                    originalNinoData.current = { ...nino };
                                  } else {
                                    setSelectedNino(null);
                                    setSelectedNinoId(null);
                                    originalNinoData.current = null;
                                    setNinoSearchQuery("");
                                  }
                                } else {
                                  setSelectedNino(null);
                                  setSelectedNinoId(null);
                                  originalNinoData.current = null;
                                  setNinoSearchQuery("");
                                }
                                setFormData({
                                  nombreNino: ins.nombreNino,
                                  edad: String(ins.edad || ""),
                                  grupo: ins.grupo || "",
                                  responsable: ins.responsable || "",
                                  telefonoResponsable: ins.telefonoResponsable || "",
                                  telefonoAlternativo: ins.telefonoAlternativo || "",
                                  parentescoResponsable: ins.parentescoResponsable || "",
                                  parentescoOtroDetalle: ins.parentescoOtroDetalle || "",
                                  estadoPago: ins.estadoPago,
                                  montoPagado: String(ins.montoPagado || "0"),
                                  padeceEnfermedad: ins.padeceEnfermedad || false,
                                  enfermedadDetalle: ins.enfermedadDetalle || "",
                                  presentaAlergias: ins.presentaAlergias || false,
                                  alergiasDetalle: ins.alergiasDetalle || "",
                                  tomaMedicamento: ins.tomaMedicamento || false,
                                  medicamentoDetalle: ins.medicamentoDetalle || "",
                                });
                                setShowSignaturePad(false);
                                setSignatureBase64(null);
                                setIsInscribirModalOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            title="Eliminar inscripción"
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