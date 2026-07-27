import type {
  AdvancedReportResponse,
  AppNotification,
  AsistenciaRegistro,
  CheckinResult,
  RetiroResult,
  ConfigRotacionCoordinadores,
  ConfigRotacionFelicitacion,
  Coordinador,
  EncargadoFelicitacion,
  Evento,
  EventoInscripcion,
  EventoPago,
  EventoSummary,
  AsistenciaMaestroRegistro,
  AttendanceReportRow,
  CatalogSettings,
  DashboardSummary,
  GrupoActualResponse,
  Maestro,
  Nino,
  NotificationSettings,
  RolePermission,
  Servicio,
  StaffMember,
  UpcomingBirthday,
  User,
} from "@/types";
import { clearAuthSession, getAuthToken } from "./auth";


const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

function buildApiUrl(path: string) {
  const base = API_BASE_URL.replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (!base) {
    return normalizedPath;
  }

  if (base.endsWith("/api") && normalizedPath.startsWith("/api/")) {
    return `${base}${normalizedPath.slice(4)}`;
  }

  return `${base}${normalizedPath}`;
}

class ApiError extends Error {
  status: number;
  context: Record<string, unknown>;

  constructor(message: string, status: number, context: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.context = context;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}

function buildErrorContext(data: unknown) {
  const dataRecord = isRecord(data) ? data : {};
  const source = isRecord(dataRecord.context) ? dataRecord.context : dataRecord;
  const context: Record<string, unknown> = {};

  for (const key of ["operation", "resource", "parameter", "value", "field", "detail"] as const) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== "") {
      context[key] = source[key];
    }
  }

  if (Array.isArray(source.fields) && source.fields.length > 0) {
    context.fields = source.fields.filter((field: unknown) => field !== undefined && field !== null && field !== "");
  }

  return context;
}

function formatErrorMessage(message: string, context: Record<string, unknown>) {
  const fragments: string[] = [];

  if (context.operation) {
    fragments.push(`operacion ${String(context.operation)}`);
  }
  if (context.resource) {
    fragments.push(`recurso ${String(context.resource)}`);
  }
  if (context.parameter) {
    const value = context.value !== undefined ? `=${String(context.value)}` : "";
    fragments.push(`parametro ${String(context.parameter)}${value}`);
  }
  if (context.field) {
    fragments.push(`campo ${String(context.field)}`);
  }
  if (Array.isArray(context.fields) && context.fields.length > 0) {
    fragments.push(`campos ${context.fields.map((field) => String(field)).join(", ")}`);
  }
  if (context.detail) {
    fragments.push(`detalle ${String(context.detail)}`);
  }

  if (fragments.length === 0) {
    return message;
  }

  return `${message} (${fragments.join(", ")})`;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function arrayFromResponse<T>(value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[];
  }

  if (!isRecord(value)) {
    return [];
  }

  for (const key of ["data", "items", "results", "rows"] as const) {
    if (Array.isArray(value[key])) {
      return value[key] as T[];
    }
  }

  return [];
}

function getTotalPages(value: unknown) {
  if (!isRecord(value) || !isRecord(value.pagination)) {
    return 1;
  }

  const totalPages = Number(value.pagination.totalPages);
  return Number.isFinite(totalPages) && totalPages > 0 ? totalPages : 1;
}

function buildPathWithParams(path: string, params: URLSearchParams) {
  const query = params.toString();
  return `${path}${query ? `?${query}` : ""}`;
}

async function apiFetchPaginatedArray<T>(path: string, params: URLSearchParams = new URLSearchParams()) {
  const pageSize = 500;
  const firstParams = new URLSearchParams(params);
  firstParams.set("page", "1");
  firstParams.set("limit", String(pageSize));

  const firstResponse = await apiFetch<unknown>(buildPathWithParams(path, firstParams));
  const items = arrayFromResponse<T>(firstResponse);
  const totalPages = getTotalPages(firstResponse);

  for (let page = 2; page <= totalPages; page += 1) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("page", String(page));
    nextParams.set("limit", String(pageSize));
    const nextResponse = await apiFetch<unknown>(buildPathWithParams(path, nextParams));
    items.push(...arrayFromResponse<T>(nextResponse));
  }

  return items;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  let response: Response;

  try {
    response = await fetch(buildApiUrl(path), {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Error de red desconocido";
    throw new ApiError(`No se pudo conectar con el servidor. ${detail}`, 0);
  }

  const text = await response.text();
  let data: unknown = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent("auth:session-expired"));
    }
    const baseMessage =
      typeof data === "string"
        ? data.slice(0, 160)
        : isRecord(data) && typeof data.error === "string" ? data.error : "Error en la solicitud";
    const context = isRecord(data) ? buildErrorContext(data) : {};
    throw new ApiError(formatErrorMessage(baseMessage, context), response.status, context);
  }

  if (text && data === text) {
    throw new ApiError("Respuesta invalida del servidor. Se esperaba JSON.", response.status);
  }

  return data as T;
}

export async function login(email: string, password: string) {
  return apiFetch<{ message: string; token: string; user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function getDashboard(filters?: { fecha?: string; servicioId?: string | number }) {
  const params = new URLSearchParams();
  if (filters?.fecha) {
    params.set("fecha", filters.fecha);
  }
  if (filters?.servicioId) {
    params.set("servicioId", String(filters.servicioId));
  }
  const query = params.toString();
  const data = await apiFetch<DashboardSummary>(`/api/dashboard${query ? `?${query}` : ""}`);
  return {
    ...data,
    asistenciaPorTurno: asArray(data?.asistenciaPorTurno),
    asistenciaPorGrupo: asArray(data?.asistenciaPorGrupo),
    recientes: asArray<AsistenciaRegistro>(data?.recientes),
  };
}

export async function getUsers() {
  return apiFetchPaginatedArray<User>("/api/users");
}

export async function createUser(payload: {
  nombre: string;
  email: string;
  password: string;
  fechaCumpleanos?: string;
  role: string;
  estado?: string;
  maestroId?: number | null;
}) {
  return apiFetch<User>("/api/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateUser(
  id: number,
  payload: {
    nombre: string;
    email: string;
    password?: string;
    fechaCumpleanos?: string;
    role: string;
    estado?: string;
    maestroId?: number | null;
  },
) {
  return apiFetch<User>(`/api/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteUser(id: number) {
  return apiFetch<{ message: string }>(`/api/users/${id}`, {
    method: "DELETE",
  });
}

export async function findNinoByName(nombre: string) {
  return asArray<Nino>(await apiFetch<unknown>(`/api/ninos/buscar?nombre=${encodeURIComponent(nombre)}`));
}

export async function getRolePermissions() {
  return asArray<RolePermission>(await apiFetch<unknown>("/api/permisos/roles")).map((item) => ({
    ...item,
    permissions: asArray<string>(item?.permissions),
  }));
}

export async function updateRolePermissions(role: string, permissions: string[]) {
  return apiFetch<RolePermission>(`/api/permisos/roles/${role}`, {
    method: "PUT",
    body: JSON.stringify({ permissions }),
  });
}

export async function getMaestros(filters?: { search?: string; estado?: string; grupo_trabajo?: string; grupo?: string; grupo_rotacion?: string }) {
  const params = new URLSearchParams();
  if (filters?.search) {
    params.set("search", filters.search);
  }
  if (filters?.estado) {
    params.set("estado", filters.estado);
  }
  if (filters?.grupo_trabajo) {
    params.set("grupo_trabajo", filters.grupo_trabajo);
  }
  if (filters?.grupo) {
    params.set("grupo", filters.grupo);
  }
  if (filters?.grupo_rotacion) {
    params.set("grupo_rotacion", filters.grupo_rotacion);
  }

  return apiFetchPaginatedArray<Maestro>("/api/maestros", params);
}

export async function createMaestro(payload: Omit<Maestro, "id">) {
  return apiFetch<Maestro>("/api/maestros", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateMaestro(id: number, payload: Omit<Maestro, "id">) {
  return apiFetch<Maestro>(`/api/maestros/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteMaestro(id: number) {
  return apiFetch<{ message: string }>(`/api/maestros/${id}`, {
    method: "DELETE",
  });
}

export async function getStaff(filters?: { search?: string; estado?: string }) {
  const params = new URLSearchParams();
  if (filters?.search) {
    params.set("search", filters.search);
  }
  if (filters?.estado) {
    params.set("estado", filters.estado);
  }

  return apiFetchPaginatedArray<StaffMember>("/api/staff", params);
}

export async function createStaff(payload: Omit<StaffMember, "id">) {
  return apiFetch<StaffMember>("/api/staff", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateStaff(id: number, payload: Omit<StaffMember, "id">) {
  return apiFetch<StaffMember>(`/api/staff/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteStaff(id: number) {
  return apiFetch<{ message: string }>(`/api/staff/${id}`, {
    method: "DELETE",
  });
}

export async function getNinos(filters?: { search?: string; servicioId?: string | number; grupo?: string; estado?: string; grupo_trabajo?: string }) {
  const params = new URLSearchParams();
  if (filters?.search) {
    params.set("search", filters.search);
  }
  if (filters?.servicioId && filters.servicioId !== "todos") {
    params.set("servicioId", String(filters.servicioId));
  }
  if (filters?.grupo && filters.grupo !== "todos") {
    params.set("grupo", filters.grupo);
  }
  if (filters?.grupo_trabajo) {
    params.set("grupo_trabajo", filters.grupo_trabajo);
  }
  if (filters?.estado) {
    params.set("estado", filters.estado);
  }

  return apiFetchPaginatedArray<Nino>("/api/ninos", params);
}

export async function createNino(payload: Omit<Nino, "id" | "edad">) {
  return apiFetch<Nino>("/api/ninos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateNino(id: number, payload: Omit<Nino, "id" | "edad">) {
  return apiFetch<Nino>(`/api/ninos/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteNino(id: number) {
  return apiFetch<{ message: string }>(`/api/ninos/${id}`, {
    method: "DELETE",
  });
}

export async function getAsistencias(fecha: string, turno: string, filters?: { grupo?: string; servicioId?: number | string }) {
  const params = new URLSearchParams({ fecha });
  if (turno) {
    params.set("turno", turno);
  }
  if (filters?.grupo) {
    params.set("grupo", filters.grupo);
  }
  if (filters?.servicioId) {
    params.set("servicioId", String(filters.servicioId));
  }
  return asArray<AsistenciaRegistro>(await apiFetch<unknown>(`/api/asistencias?${params.toString()}`));
}

export async function saveAsistencia(payload: {
  fecha: string;
  turno: string;
  servicioId: number;
  ninoId: number;
  maestroId: number | null;
  presente: boolean;
  maestroPresente: boolean;
  registradoPor: string;
}) {
  return apiFetch<AsistenciaRegistro>("/api/asistencias", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getAsistenciasMaestros(fecha: string, turno: string, filters?: { servicioId?: number | string; grupo?: string }) {
  const params = new URLSearchParams({ fecha });
  if (turno) {
    params.set("turno", turno);
  }
  if (filters?.servicioId) {
    params.set("servicioId", String(filters.servicioId));
  }
  if (filters?.grupo) {
    params.set("grupo", filters.grupo);
  }
  return asArray<AsistenciaMaestroRegistro>(await apiFetch<unknown>(`/api/asistencias-maestros?${params.toString()}`));
}

export async function saveAsistenciaMaestro(payload: {
  fecha: string;
  turno: string;
  servicioId: number;
  maestroId: number;
  presente: boolean;
  registradoPor: string;
}) {
  return apiFetch<AsistenciaMaestroRegistro>("/api/asistencias-maestros", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function closeAttendance(fecha: string, servicioId: number, grupo?: string, force: boolean = false) {
  return apiFetch<{ success: boolean }>("/api/asistencias/close", {
    method: "POST",
    body: JSON.stringify({ fecha, servicioId, grupo, force }),
  });
}

export async function reopenAttendance(fecha: string, servicioId: number, grupo?: string) {
  return apiFetch<{ success: boolean }>("/api/asistencias/reopen", {
    method: "POST",
    body: JSON.stringify({ fecha, servicioId, grupo }),
  });
}

export async function getAulasStatus(fecha: string, servicioId: number) {
  return asArray<{ grupo: string; cerrada: boolean; cerradaPor: string; cerradaEn: string }>(
    await apiFetch<unknown>(`/api/asistencias/estado?fecha=${fecha}&servicioId=${servicioId}`)
  );
}

export async function createReopenRequest(fecha: string, servicioId: number, grupo: string) {
  return apiFetch<{ success: boolean; requestId: number }>("/api/asistencias/reopen-requests", {
    method: "POST",
    body: JSON.stringify({ fecha, servicioId, grupo }),
  });
}

export async function getReopenRequests(fecha?: string, servicioId?: number) {
  const params = new URLSearchParams();
  if (fecha) params.set("fecha", fecha);
  if (servicioId) params.set("servicioId", String(servicioId));
  const query = params.toString();
  return asArray<{ id: number; fecha: string; servicio_id: number; grupo: string; solicitado_por: string; estado: string; creado_en: string }>(
    await apiFetch<unknown>(`/api/asistencias/reopen-requests${query ? `?${query}` : ""}`)
  );
}

export async function resolveReopenRequest(id: number, estado: 'aprobada' | 'rechazada') {
  return apiFetch<unknown>("/api/asistencias/resolve-reopen-request", {
    method: "POST",
    body: JSON.stringify({ id, estado }),
  });
}

export async function getAttendanceReport(month: string) {
  return asArray<AttendanceReportRow>(await apiFetch<unknown>(`/api/reportes/asistencia?month=${month}`));
}

export async function getAdvancedReport(month: string) {
  const data = await apiFetch<AdvancedReportResponse>(`/api/reportes/avanzados?month=${month}`);
  return {
    ...data,
    daily: asArray<AttendanceReportRow>(data?.daily),
    byTurn: asArray(data?.byTurn),
    byGroup: asArray(data?.byGroup),
    teachers: asArray(data?.teachers),
    staff: asArray(data?.staff),
    childrenAlerts: asArray(data?.childrenAlerts),
  };
}

export async function getNotificationSettings() {
  return apiFetch<NotificationSettings>("/api/config/notificaciones");
}

export async function updateNotificationSettings(payload: NotificationSettings) {
  return apiFetch<NotificationSettings>("/api/config/notificaciones", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function getCatalogSettings() {
  const data = await apiFetch<CatalogSettings>("/api/config/catalogos");
  return {
    ...data,
    aulas: asArray<string>(data?.aulas),
    turnos: asArray<string>(data?.turnos),
    roles: asArray<string>(data?.roles),
    edades: asArray(data?.edades),
  };
}

export async function updateCatalogSettings(payload: CatalogSettings) {
  const data = await apiFetch<CatalogSettings>("/api/config/catalogos", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return {
    ...data,
    aulas: asArray<string>(data?.aulas),
    turnos: asArray<string>(data?.turnos),
    roles: asArray<string>(data?.roles),
    edades: asArray(data?.edades),
  };
}

export async function getWhatsAppGroups() {
  return apiFetch<Record<string, string>>("/api/config/whatsapp-groups");
}

export async function setWhatsAppGroup(aula: string, groupId: string) {
  return apiFetch<Record<string, string>>("/api/config/whatsapp-groups", {
    method: "PUT",
    body: JSON.stringify({ aula, groupId }),
  });
}

export async function getServicios(filters?: { estado?: string }) {
  const params = new URLSearchParams();
  if (filters?.estado && filters.estado !== "todos") {
    params.set("estado", filters.estado);
  }
  const query = params.toString();
  return asArray<Servicio>(await apiFetch<unknown>(`/api/servicios${query ? `?${query}` : ""}`));
}

export async function createServicio(payload: Omit<Servicio, "id">) {
  return apiFetch<Servicio>("/api/servicios", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateServicio(id: number, payload: Omit<Servicio, "id">) {
  return apiFetch<Servicio>(`/api/servicios/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function getAppNotifications(limit = 6) {
  return asArray<AppNotification>(await apiFetch<unknown>(`/api/notificaciones/app?limit=${limit}`));
}

export async function getUpcomingBirthdays(days = 30) {
  return asArray<UpcomingBirthday>(await apiFetch<unknown>(`/api/cumpleanos/proximos?days=${days}`));
}

export async function syncBirthdayCalendar() {
  return apiFetch<{ synced: number }>("/api/cumpleanos/sync-calendar", {
    method: "POST",
  });
}

export async function getEventos(filters?: { estado?: string; search?: string }) {
  const params = new URLSearchParams();
  if (filters?.estado && filters.estado !== "todos") {
    params.set("estado", filters.estado);
  }
  if (filters?.search) {
    params.set("search", filters.search);
  }
  const query = params.toString();
  return asArray<Evento>(await apiFetch<unknown>(`/api/eventos${query ? `?${query}` : ""}`));
}

export async function getEventoById(id: number) {
  return apiFetch<Evento>(`/api/eventos/${id}`);
}

export async function createEvento(payload: Omit<Evento, "id">) {
  return apiFetch<Evento>("/api/eventos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEvento(id: number, payload: Omit<Evento, "id">) {
  return apiFetch<Evento>(`/api/eventos/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteEvento(id: number) {
  return apiFetch<{ message: string }>(`/api/eventos/${id}`, {
    method: "DELETE",
  });
}

export async function getEventoSummary(id: number) {
  return apiFetch<EventoSummary>(`/api/eventos/${id}/summary`);
}

export async function getEventoDashboard(id: number) {
  return apiFetch<EventoDashboard>(`/api/eventos/${id}/dashboard`);
}

export async function getEventoInscripciones(eventoId: number, filters?: { search?: string; estadoPago?: string }) {
  const params = new URLSearchParams();
  if (filters?.search) {
    params.set("search", filters.search);
  }
  if (filters?.estadoPago && filters.estadoPago !== "todos") {
    params.set("estadoPago", filters.estadoPago);
  }
  const query = params.toString();
  return asArray<EventoInscripcion>(await apiFetch<unknown>(`/api/eventos/${eventoId}/inscripciones${query ? `?${query}` : ""}`));
}

export async function createEventoInscripcion(payload: Omit<EventoInscripcion, "id">) {
  return apiFetch<EventoInscripcion>("/api/inscripciones", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEventoInscripcion(id: number, payload: Partial<EventoInscripcion>) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function updateInscripcionPayment(id: number, payload: { estadoPago: string; montoPagado: number }) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}/payment`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function updateInscripcionAsistencia(id: number, asistio: boolean) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}/asistencia`, {
    method: "PUT",
    body: JSON.stringify({ asistio }),
  });
}

export async function deleteEventoInscripcion(id: number) {
  return apiFetch<{ message: string }>(`/api/inscripciones/${id}`, {
    method: "DELETE",
  });
}

export async function getInscripcionPagos(inscripcionId: number) {
  return asArray<EventoPago>(await apiFetch<unknown>(`/api/inscripciones/${inscripcionId}/pagos`));
}

export async function createInscripcionPago(inscripcionId: number, payload: { monto: number; tipo: string; nota?: string; registradoPor?: string }) {
  return apiFetch<{ pago: EventoPago; inscripcion: EventoInscripcion }>(`/api/inscripciones/${inscripcionId}/pagos`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function cancelInscripcion(id: number, payload: { refundAmount: number; nota?: string; registradoPor?: string }) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}/cancelar`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAutorizacionFisica(id: number, autorizacionFisica: boolean) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}/autorizacion-fisica`, {
    method: "PUT",
    body: JSON.stringify({ autorizacionFisica }),
  });
}

export async function eventoCheckin(eventoId: number, qrData: string) {
  return apiFetch<CheckinResult>(`/api/eventos/${eventoId}/checkin`, {
    method: "POST",
    body: JSON.stringify({ qrData }),
  });
}

export async function eventoRetiro(eventoId: number, qrData: string) {
  return apiFetch<RetiroResult>(`/api/eventos/${eventoId}/retiro`, {
    method: "POST",
    body: JSON.stringify({ qrData }),
  });
}

export async function updateInscripcionDigital(id: number, payload: { autorizacionFirmada: boolean; firmaImagen: string; firmaFecha: string }) {
  return apiFetch<EventoInscripcion>(`/api/inscripciones/${id}/autorizacion-digital`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function reenviarQrInscripcion(eventoId: number, inscripcionId: number) {
  return apiFetch<{ message: string; telefono: string }>(
    `/api/eventos/${eventoId}/inscripciones/${inscripcionId}/reenviar-qr`,
    { method: "POST" }
  );
}

export async function getIaPrediccionAsistencia(servicioId?: string) {
  const params = new URLSearchParams();
  if (servicioId && servicioId !== "auto") {
    params.set("servicioId", servicioId);
  }
  const query = params.toString();
  return apiFetch<{ prediccion: string; historyData: any[] }>(`/api/ia/prediccion-asistencia${query ? `?${query}` : ""}`);
}

export async function ajustarIaPrediccionAsistencia(payload: {
  message: string;
  history: { sender: "user" | "ia"; text: string }[];
  historyData: any[];
  servicioId?: string;
}) {
  const params = new URLSearchParams();
  if (payload.servicioId && payload.servicioId !== "auto") {
    params.set("servicioId", payload.servicioId);
  }
  const query = params.toString();
  return apiFetch<{ prediccion: string; historyData: any[] }>(
    `/api/ia/prediccion-asistencia${query ? `?${query}` : ""}`,
    {
      method: "POST",
      body: JSON.stringify({
        message: payload.message,
        history: payload.history,
        historyData: payload.historyData,
      }),
    }
  );
}

export async function generarResumenServicio(servicioId: number, fecha: string) {
  return apiFetch<{ resumen: string }>("/api/ia/resumen-servicio", {
    method: "POST",
    body: JSON.stringify({ servicioId, fecha }),
  });
}

export async function enviarIaChat(message: string, history?: { sender: "user" | "ia"; text: string }[]) {
  return apiFetch<{ response: string }>("/api/ia/chat", {
    method: "POST",
    body: JSON.stringify({ message, history }),
  });
}

export async function getChatUnreadCount(servicioId: number): Promise<{ count: number }> {
  return apiFetch<{ count: number }>(`/api/chats/unread-count?servicioId=${servicioId}`);
}

export async function markChatAllRead(servicioId: number, grupo?: string): Promise<{ marked: number }> {
  const params = new URLSearchParams({ servicioId: String(servicioId) });
  if (grupo) params.set("grupo", grupo);
  return apiFetch<{ marked: number }>(`/api/chats/mark-read?${params.toString()}`, {
    method: "PUT",
  });
}

export async function getVapidPublicKey() {
  return apiFetch<{ publicKey: string }>("/api/push/vapid-public-key");
}

export async function subscribePush(endpoint: string, keys: { p256dh: string; auth: string }, dispositivo_info?: string) {
  return apiFetch<{ id: number; message: string }>("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint, keys, dispositivo_info }),
  });
}

export async function unsubscribePush(endpoint: string) {
  return apiFetch<{ message: string }>("/api/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint }),
  });
}

// ── Coordinadores (Fase 2) ──

export async function getCoordinadores() {
  return asArray<Coordinador>(await apiFetch<unknown>("/api/coordinadores"));
}

export async function createCoordinador(payload: { nombre: string; telefono: string; grupo: string }) {
  return apiFetch<Coordinador>("/api/coordinadores", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCoordinador(id: number, payload: { nombre: string; telefono: string; grupo: string; activo: boolean }) {
  return apiFetch<Coordinador>(`/api/coordinadores/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteCoordinador(id: number) {
  return apiFetch<Coordinador>(`/api/coordinadores/${id}`, {
    method: "DELETE",
  });
}

export async function getGrupoActual() {
  return apiFetch<GrupoActualResponse>("/api/coordinadores/grupo-actual");
}

export async function getConfigRotacion() {
  return apiFetch<ConfigRotacionCoordinadores>("/api/coordinadores/config-rotacion");
}

export async function updateConfigRotacion(payload: { fecha_referencia: string; grupo_referencia: string }) {
  return apiFetch<ConfigRotacionCoordinadores>("/api/coordinadores/config-rotacion", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// ── Encargados de Felicitación Interna (Fase 3) ──

export async function getEncargadosFelicitacion() {
  return asArray<EncargadoFelicitacion>(await apiFetch<unknown>("/api/encargados-felicitacion"));
}

export async function createEncargadoFelicitacion(payload: { nombre: string; telefono: string; orden: number }) {
  return apiFetch<EncargadoFelicitacion>("/api/encargados-felicitacion", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEncargadoFelicitacion(id: number, payload: { nombre: string; telefono: string; orden: number; activo: boolean }) {
  return apiFetch<EncargadoFelicitacion>(`/api/encargados-felicitacion/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteEncargadoFelicitacion(id: number) {
  return apiFetch<EncargadoFelicitacion>(`/api/encargados-felicitacion/${id}`, {
    method: "DELETE",
  });
}

export async function getTurnoEncargadoActual() {
  return apiFetch<EncargadoFelicitacion | null>("/api/encargados-felicitacion/turno-actual");
}

export async function getConfigRotacionFelicitacion() {
  return apiFetch<ConfigRotacionFelicitacion>("/api/encargados-felicitacion/config-rotacion");
}

export async function updateConfigRotacionFelicitacion(payload: { mes_referencia: string; encargado_referencia_id: number }) {
  return apiFetch<ConfigRotacionFelicitacion>("/api/encargados-felicitacion/config-rotacion", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export { ApiError, API_BASE_URL };
