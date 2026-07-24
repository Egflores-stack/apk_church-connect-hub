import { useCallback, useEffect, useState, useMemo } from "react";
import { Download, FileSpreadsheet, Users, Users2, AlertTriangle, CalendarDays } from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAdvancedReport, getServicios } from "@/lib/api";
import { hasPermission, getDefaultRoute } from "@/lib/auth";
import type { AdvancedReportResponse, Servicio } from "@/types";
import { useNavigate } from "react-router-dom";

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const separator = ",";
  const csvContent = [
    headers.map(h => `"${String(h).replaceAll('"', '""')}"`).join(separator),
    ...rows.map((row) =>
      row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(separator)
    )
  ].join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 100);
}

function downloadXlsx(filename: string, sheets: Record<string, Array<Array<string | number>>>) {
  const workbook = XLSX.utils.book_new();

  Object.entries(sheets).forEach(([name, rows]) => {
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, name);
  });

  const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 100);
}

function formatReportDate(dateVal: string | undefined | null): string {
  if (!dateVal) return "Sin fecha";
  const match = dateVal.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "Sin fecha";
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export default function ReportesPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("reports.view");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [serviceFilter, setServiceFilter] = useState<string>("todos");
  const [groupFilter, setGroupFilter] = useState<string>("todos");
  const [aulaFilter, setAulaFilter] = useState<string>("todos");

  const [activeTab, setActiveTab] = useState<"daily" | "teachers" | "children" | "staff">("daily");

  const [report, setReport] = useState<AdvancedReportResponse | null>(null);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const monthToFetch = useMemo(() => {
    if (!startDate) return new Date().toISOString().slice(0, 7);
    return startDate.slice(0, 7);
  }, [startDate]);

  const loadReport = useCallback(async () => {
    if (!hasAccess) return;
    try {
      setLoading(true);
      setError("");
      setReport(await getAdvancedReport(monthToFetch));
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo cargar el reporte avanzado.";
      setReport(null);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [monthToFetch, hasAccess]);

  useEffect(() => {
    if (hasAccess) {
      void loadReport();
    }
  }, [loadReport, hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
    async function loadServicios() {
      try {
        const data = await getServicios({ estado: "activo" });
        setServicios(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Error loading servicios", err);
      }
    }
    void loadServicios();
  }, [hasAccess]);

  // ── Frontend filters application ──

  const filteredDaily = useMemo(() => {
    if (!report?.daily) return [];
    return report.daily.filter((row) => {
      const rowDate = row.fecha.slice(0, 10);
      const isWithinDate = rowDate >= startDate && rowDate <= endDate;

      let isServiceMatch = true;
      if (serviceFilter !== "todos") {
        isServiceMatch = String(row.servicio_id) === String(serviceFilter);
      }

      let isGroupMatch = true;
      if (groupFilter !== "todos") {
        const rowTurno = (row.turno || "").toLowerCase();
        isGroupMatch = rowTurno === groupFilter.toLowerCase() ||
                       rowTurno === `grupo-${groupFilter.toLowerCase()}` ||
                       rowTurno.includes(groupFilter.toLowerCase());
      }

      let isAulaMatch = true;
      if (aulaFilter !== "todos") {
        isAulaMatch = row.grupo === aulaFilter;
      }

      return isWithinDate && isServiceMatch && isGroupMatch && isAulaMatch;
    });
  }, [report, startDate, endDate, serviceFilter, groupFilter, aulaFilter]);

  const filteredTeachers = useMemo(() => {
    if (!report?.teachers) return [];
    return report.teachers.filter((row) => {
      const isAulaMatch = aulaFilter === "todos" || row.grupo === aulaFilter;
      const isGroupMatch = groupFilter === "todos" || (row.turno && row.turno.toUpperCase() === groupFilter.toUpperCase());

      let isServiceMatch = true;
      if (serviceFilter !== "todos") {
        const serviceName = servicios.find(s => String(s.id) === serviceFilter)?.nombre || "";
        isServiceMatch = row.turno.toLowerCase().includes(serviceName.toLowerCase()) ||
                         row.turno.toLowerCase().includes(serviceFilter.toLowerCase()) ||
                         serviceName.toLowerCase().includes(row.turno.toLowerCase());
      }
      return isAulaMatch && isGroupMatch && isServiceMatch;
    });
  }, [report, aulaFilter, groupFilter, serviceFilter, servicios]);

  const filteredChildren = useMemo(() => {
    if (!report?.childrenAlerts) return [];
    return report.childrenAlerts.filter((row) => {
      const isAulaMatch = aulaFilter === "todos" || row.grupo === aulaFilter;
      const isGroupMatch = groupFilter === "todos" || (row.turno && row.turno.toUpperCase() === groupFilter.toUpperCase());
      return isAulaMatch && isGroupMatch;
    });
  }, [report, aulaFilter, groupFilter]);

  const filteredStaff = useMemo(() => {
    if (!report?.staff) return [];
    return report.staff.filter(() => {
      return true;
    });
  }, [report]);

  // ── Export Actions ──

  function exportXlsx() {
    const sheets: Record<string, Array<Array<string | number>>> = {};

    // Hoja: Resumen Consolidado
    const consolidatedHeaders = ["Tipo", "Nombre", "Aula/Cargo", "Turno", "Registros", "Presentes/Dias", "Porcentaje"];
    const consolidatedRows: Array<Array<string | number>> = [];
    filteredTeachers.forEach((m) => {
      consolidatedRows.push(["Maestro", m.nombre, m.grupo || "Sin aula", m.turno, m.total_registros, m.dias_presente, `${m.porcentaje}%`]);
    });
    filteredChildren.forEach((n) => {
      consolidatedRows.push(["Alerta Niño", n.nombre, n.grupo, n.turno, n.total_registros, n.total_presentes, `${n.porcentaje}%`]);
    });
    filteredStaff.forEach((s) => {
      consolidatedRows.push(["Staff", s.nombre, s.cargo, "N/A", s.total_registros, s.dias_presente, `${s.porcentaje}%`]);
    });
    sheets["Resumen Consolidado"] = [consolidatedHeaders, ...consolidatedRows];

    // Hoja: Histórico de Asistencia Diaria (SOLO Niños)
    const historyHeaders = ["Nombre", "Fecha del Servicio", "Presente/Ausente", "Observaciones"];
    const historyRows = filteredDaily.map((row) => [
      row.nino_nombre || "",
      formatReportDate(row.fecha),
      row.presente ? "Presente" : "Ausente",
      row.justificacion || ""
    ]);
    sheets["Histórico Diaria"] = [historyHeaders, ...historyRows];

    // Hoja: Maestros
    const teachersHeaders = ["Nombre", "Aula", "Turno", "Registros", "Días Presente", "Porcentaje %"];
    const teachersRows = filteredTeachers.map(m => [m.nombre, m.grupo || "Sin aula", m.turno, m.total_registros, m.dias_presente, `${m.porcentaje}%`]);
    sheets["Maestros"] = [teachersHeaders, ...teachersRows];

    // Hoja: Alertas Niños
    const alertsHeaders = ["Nombre", "Aula", "Turno", "Registros", "Presentes", "Ausencias", "Porcentaje %"];
    const alertsRows = filteredChildren.map(n => [n.nombre, n.grupo, n.turno, n.total_registros, n.total_presentes, n.total_ausencias, `${n.porcentaje}%`]);
    sheets["Alertas Niños"] = [alertsHeaders, ...alertsRows];

    // Hoja: Staff
    if (filteredStaff.length > 0) {
      const staffHeaders = ["Nombre", "Cargo", "Registros", "Días Presente", "Porcentaje %"];
      const staffRows = filteredStaff.map(s => [s.nombre, s.cargo, s.total_registros, s.dias_presente, `${s.porcentaje}%`]);
      sheets["Staff"] = [staffHeaders, ...staffRows];
    }

    downloadXlsx(`reporte-consolidado-filtrado.xlsx`, sheets);
  }

  function exportActiveTabCsv() {
    if (activeTab === "daily") {
      downloadCsv(
        `reporte-asistencia-diaria-filtrado.csv`,
        ["Nombre", "Fecha del Servicio", "Presente/Ausente", "Observaciones"],
        filteredDaily.map((row) => [
          row.nino_nombre || "",
          formatReportDate(row.fecha),
          row.presente ? "Presente" : "Ausente",
          row.justificacion || ""
        ]),
      );
    } else if (activeTab === "teachers") {
      downloadCsv(
        `reporte-maestros-filtrado.csv`,
        ["Nombre", "Aula", "Turno", "Registros", "Días Presente", "Porcentaje %"],
        filteredTeachers.map((row) => [row.nombre, row.grupo || "Sin aula", row.turno, row.total_registros, row.dias_presente, `${row.porcentaje}%`]),
      );
    } else if (activeTab === "children") {
      downloadCsv(
        `reporte-alertas-ninos-filtrado.csv`,
        ["Nombre", "Aula", "Turno", "Registros", "Presentes", "Ausencias", "Porcentaje %"],
        filteredChildren.map((row) => [row.nombre, row.grupo, row.turno, row.total_registros, row.total_presentes, row.total_ausencias, `${row.porcentaje}%`]),
      );
    } else if (activeTab === "staff") {
      downloadCsv(
        `reporte-staff-filtrado.csv`,
        ["Nombre", "Cargo", "Registros", "Días Presente", "Porcentaje %"],
        filteredStaff.map((row) => [row.nombre, row.cargo, row.total_registros, row.dias_presente, `${row.porcentaje}%`]),
      );
    }
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader title="Extracción y Exportación de Reportes" description="Filtra y exporta consolidados mensuales por turno, aula, maestros y alertas de inasistencia." />

      <div className="space-y-6">
        {error && (
          <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">No se pudieron cargar los reportes</p>
              <p className="mt-1 text-sm">{error}</p>
            </div>
            <Button variant="outline" onClick={() => void loadReport()} className="self-start">
              Reintentar
            </Button>
          </div>
        )}

        {/* Filters and Exports Panel */}
        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">

            {/* Fecha Inicio */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fecha Inicio</Label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            {/* Fecha Fin */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fecha Fin</Label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            {/* Servicio */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Servicio</Label>
              <Select value={serviceFilter} onValueChange={setServiceFilter}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {servicios.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Grupo (Work group) */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grupo</Label>
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="A">Grupo A</SelectItem>
                  <SelectItem value="B">Grupo B</SelectItem>
                  <SelectItem value="C">Grupo C</SelectItem>
                  <SelectItem value="D">Grupo D</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Aula (Classroom) */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Aula</Label>
              <Select value={aulaFilter} onValueChange={setAulaFilter}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas</SelectItem>
                  <SelectItem value="3-6">Aula 3-6</SelectItem>
                  <SelectItem value="7-9">Aula 7-9</SelectItem>
                  <SelectItem value="10-12">Aula 10-12</SelectItem>
                </SelectContent>
              </Select>
            </div>

          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t pt-4">
            <Button
              className="gap-2"
              onClick={exportXlsx}
              disabled={!report || !hasPermission("reports.export")}
            >
              <FileSpreadsheet className="h-4 w-4" /> Exportar a Excel (.xlsx)
            </Button>
            <Button
              variant="outline"
              className="gap-2"
              onClick={exportActiveTabCsv}
              disabled={!report || !hasPermission("reports.export")}
            >
              <Download className="h-4 w-4" /> Exportar a CSV (Pestaña Activa)
            </Button>
          </div>
        </div>

        {/* Tabs for Data Lists */}
        {/*
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 border-b pb-1">
            <button
              onClick={() => setActiveTab("daily")}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "daily"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarDays className="h-4 w-4" /> Asistencia Diaria ({filteredDaily.length})
            </button>
            <button
              onClick={() => setActiveTab("teachers")}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "teachers"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="h-4 w-4" /> Maestros y Maestras ({filteredTeachers.length})
            </button>
            <button
              onClick={() => setActiveTab("children")}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "children"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <AlertTriangle className="h-4 w-4" /> Inasistencias de Niños ({filteredChildren.length})
            </button>
            {report?.staff && report.staff.length > 0 && (
              <button
                onClick={() => setActiveTab("staff")}
                className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === "staff"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users2 className="h-4 w-4" /> Personal de Staff ({filteredStaff.length})
              </button>
            )}
          </div>

          <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
            {loading ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Cargando datos filtrados...
              </div>
            ) : (
              <>
                {activeTab === "daily" && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-3 py-3">Nombre</th>
                          <th className="px-3 py-3">Fecha del Servicio</th>
                          <th className="px-3 py-3">Presente/Ausente</th>
                          <th className="px-3 py-3">Observaciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDaily.map((row, idx) => (
                          <tr key={idx} className="border-b border-border/30 hover:bg-muted/10">
                            <td className="px-3 py-3 text-sm font-medium">{row.nino_nombre}</td>
                            <td className="px-3 py-3 text-sm">{formatReportDate(row.fecha)}</td>
                            <td className="px-3 py-3 text-sm">
                              {row.presente ? (
                                <span className="inline-flex items-center rounded-md bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                                  Presente
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/20">
                                  Ausente
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-sm text-muted-foreground">{row.justificacion || "—"}</td>
                          </tr>
                        ))}
                        {filteredDaily.length === 0 && (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                              Sin registros de asistencia diaria que coincidan con los filtros.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === "teachers" && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-3 py-3">Nombre</th>
                          <th className="px-3 py-3">Género</th>
                          <th className="px-3 py-3">Aula</th>
                          <th className="px-3 py-3">Grupo / Turno</th>
                          <th className="px-3 py-3">Días Presente</th>
                          <th className="px-3 py-3">Porcentaje %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTeachers.map((row) => (
                          <tr key={row.id} className="border-b border-border/30 hover:bg-muted/10">
                            <td className="px-3 py-3 text-sm font-medium">{row.nombre}</td>
                            <td className="px-3 py-3 text-sm capitalize">{row.genero || "—"}</td>
                            <td className="px-3 py-3 text-sm">{row.grupo || "Sin aula"}</td>
                            <td className="px-3 py-3 text-sm capitalize">{row.turno}</td>
                            <td className="px-3 py-3 text-sm">{row.dias_presente}/{row.total_registros}</td>
                            <td className="px-3 py-3 text-sm font-semibold">{row.porcentaje}%</td>
                          </tr>
                        ))}
                        {filteredTeachers.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                              Sin registros de maestros que coincidan con los filtros.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === "children" && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-3 py-3">Nombre</th>
                          <th className="px-3 py-3">Aula</th>
                          <th className="px-3 py-3">Grupo</th>
                          <th className="px-3 py-3">Registros</th>
                          <th className="px-3 py-3">Presentes</th>
                          <th className="px-3 py-3 text-amber-600">Ausencias</th>
                          <th className="px-3 py-3">Porcentaje %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredChildren.map((row) => (
                          <tr key={row.id} className="border-b border-border/30 hover:bg-muted/10">
                            <td className="px-3 py-3 text-sm font-medium">{row.nombre}</td>
                            <td className="px-3 py-3 text-sm">{row.grupo}</td>
                            <td className="px-3 py-3 text-sm capitalize">{row.turno}</td>
                            <td className="px-3 py-3 text-sm">{row.total_registros}</td>
                            <td className="px-3 py-3 text-sm">{row.total_presentes}</td>
                            <td className="px-3 py-3 text-sm font-semibold text-amber-600">{row.total_ausencias}</td>
                            <td className="px-3 py-3 text-sm font-semibold">{row.porcentaje}%</td>
                          </tr>
                        ))}
                        {filteredChildren.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                              No hay alertas de inasistencia para este período con los filtros seleccionados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === "staff" && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="px-3 py-3">Nombre</th>
                          <th className="px-3 py-3">Género</th>
                          <th className="px-3 py-3">Cargo</th>
                          <th className="px-3 py-3">Días Presente</th>
                          <th className="px-3 py-3">Porcentaje %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStaff.map((row) => (
                          <tr key={row.id} className="border-b border-border/30 hover:bg-muted/10">
                            <td className="px-3 py-3 text-sm font-medium">{row.nombre}</td>
                            <td className="px-3 py-3 text-sm capitalize">{row.genero || "—"}</td>
                            <td className="px-3 py-3 text-sm">{row.cargo}</td>
                            <td className="px-3 py-3 text-sm">{row.dias_presente}/{row.total_registros}</td>
                            <td className="px-3 py-3 text-sm font-semibold">{row.porcentaje}%</td>
                          </tr>
                        ))}
                        {filteredStaff.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                              Sin registros de staff en este período.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        */}

      </div>
    </AppLayout>
  );
}
