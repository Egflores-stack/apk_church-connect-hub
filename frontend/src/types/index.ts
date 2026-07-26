export type UserRole = string;
export type Turno = "manana" | "tarde" | "grupo-a" | "grupo-b" | "grupo-c" | "grupo-d";
export type Estado = "activo" | "inactivo";

export interface User {
  id: number;
  nombre: string;
  email: string;
  fechaCumpleanos?: string;
  role: UserRole;
  estado?: Estado;
  maestroId?: number | null;
  aula?: string | null;
  grupoTrabajo?: Turno | null;
}

export interface Maestro {
  id: number;
  nombre: string;
  telefono: string;
  email: string;
  fechaCumpleanos: string;
  genero?: string;
  fotoUrl?: string;
  grupo?: string;
  grupoTrabajo?: Turno;
  grupoRotacion?: string | null;
  turno: Turno;
  estado: Estado;
  esCoordinadorNinos?: boolean;
  creadoEn?: string;
}

export interface Nino {
  id: number;
  nombre: string;
  edad: number;
  fechaNacimiento: string;
  genero?: string;
  fotoUrl?: string;
  grupo: string;
  grupo_trabajo?: Turno;
  servicioId?: number | null;
  servicioNombre?: string | null;
  /** @deprecated Solo uso interno de asistencia legacy */
  turno?: Turno;
  responsable?: string;
  telefonoResponsable?: string;
  estado: Estado;
  creadoEn?: string;
}

export interface AsistenciaRegistro {
  id: number;
  fecha: string;
  turno: Turno;
  servicioId: number | null;
  ninoId: number;
  ninoNombre?: string;
  grupo?: string;
  maestroId?: number | null;
  maestroNombre?: string | null;
  presente: boolean;
  maestroPresente: boolean;
  justificacion?: string;
  registradoPor: string;
  creadoEn: string;
  cerrada?: boolean;
  cerradaPor?: string | null;
}

export interface AsistenciaMaestroRegistro {
  id: number;
  fecha: string;
  turno: Turno;
  servicioId: number | null;
  maestroId: number;
  maestroNombre: string;
  grupo?: string;
  presente: boolean;
  justificacion?: string;
  registradoPor: string;
  creadoEn: string;
  cerrada?: boolean;
  cerradaPor?: string | null;
}

export interface DashboardSummary {
  totalNinosActivos: number;
  totalMaestrosActivos: number;
  asistenciasRegistradasHoy: number;
  presentesHoy: number;
  maestrosPresentesHoy: number;
  asistenciaPorTurno: Array<{
    turno: Turno;
    total: number;
    presentes: number;
  }>;
  asistenciaPorGrupo: Array<{
    grupo: string;
    total: number;
    presentes: number;
  }>;
  ninosPorAula: Array<{
    grupo: string;
    ninos: number;
    ninas: number;
    total: number;
  }>;
  ultimoServicio: {
    fecha: string;
    servicioId: number;
    servicioNombre: string;
    stats: Array<{
      grupo: string;
      ninosPresentes: number;
      ninasPresentes: number;
      sinEspecificarPresentes: number;
      totalRegistrados: number;
      totalPresentes: number;
      sinEspecificarPresentes?: number;
    }>;
    personal?: {
      maestros: {
        varones: number;
        mujeres: number;
        sinEspecificar: number;
        total: number;
      };
      staff: {
        varones: number;
        mujeres: number;
        sinEspecificar: number;
        total: number;
      };
      supervisores: {
        varones: number;
        mujeres: number;
        sinEspecificar: number;
        total: number;
      };
    };
    totalGeneralServicio?: {
      ninos: {
        varones: number;
        mujeres: number;
        sinEspecificar: number;
        total: number;
      };
      adultos: {
        varones: number;
        mujeres: number;
        sinEspecificar: number;
        total: number;
      };
      granTotal: number;
    };
  } | null;
  ninosCumpleanosMes?: number;
  recientes: AsistenciaRegistro[];
}

export interface AttendanceReportRow {
  fecha: string;
  turno: Turno;
  id?: number;
  nino_nombre?: string;
  grupo?: string;
  presente?: boolean;
  justificacion?: string;
  servicio_id?: number;
  grupo_trabajo?: string;
  total_registros?: number;
  total_presentes?: number;
  porcentaje?: number;
}

export interface RolePermission {
  role: string;
  accessLevel: string;
  permissions: string[];
}

export interface AdvancedAttendanceBreakdownRow {
  turno?: string;
  grupo?: string;
  total_registros: number;
  total_presentes: number;
  porcentaje: number;
}

export interface TeacherReportRow {
  id: number;
  nombre: string;
  genero?: string;
  grupo: string | null;
  turno: Turno;
  total_registros: number;
  dias_presente: number;
  porcentaje: number;
}

export interface StaffMember {
  id: number;
  nombre: string;
  telefono?: string;
  email?: string;
  fechaCumpleanos?: string;
  genero?: string;
  cargo?: string;
  grupo?: string;
  grupoRotacion?: string | null;
  fotoUrl?: string;
  estado: Estado;
  creadoEn?: string;
}

export interface StaffReportRow {
  id: number;
  nombre: string;
  genero?: string;
  cargo: string;
  total_registros: number;
  dias_presente: number;
  porcentaje: number;
}

export interface ChildAlertReportRow {
  id: number;
  nombre: string;
  grupo: string;
  turno: Turno;
  total_registros: number;
  total_presentes: number;
  total_ausencias: number;
  porcentaje: number;
}

export interface AdvancedReportSummary {
  totalRegistros: number;
  totalPresentes: number;
  porcentajeGeneral: number;
  totalNinosActivos: number;
  totalNinosM?: number;
  totalNinosH?: number;
  totalMaestrosActivos: number;
  totalMaestrosPresentes: number;
  totalMaestrosM?: number;
  totalMaestrosH?: number;
  totalStaffActivo?: number;
  totalStaffPresentes?: number;
  totalStaffM?: number;
  totalStaffH?: number;
}

export interface AdvancedReportResponse {
  summary: AdvancedReportSummary;
  daily: AttendanceReportRow[];
  byTurn: AdvancedAttendanceBreakdownRow[];
  byGroup: AdvancedAttendanceBreakdownRow[];
  teachers: TeacherReportRow[];
  staff?: StaffReportRow[];
  childrenAlerts: ChildAlertReportRow[];
}

export interface NotificationSettings {
  appEnabled: boolean;
  googleCalendarEnabled: boolean;
  daysBefore: number;
  googleCalendarId: string;
  googleServiceAccountJson: string;
  wasenderEnabled: boolean;
  wasenderBaseUrl: string;
  wasenderApiKey: string;
  coordinatorPhone: string;
  telefonoEncargadoArtes: string;
}

export interface AgeRangeCatalogItem {
  label: string;
  min: number;
  max: number;
}

export interface CatalogSettings {
  aulas: string[];
  turnos: string[];
  roles: string[];
  edades: AgeRangeCatalogItem[];
  whatsappGroups?: Record<string, string>;
}

export interface Servicio {
  id: number;
  nombre: string;
  diaSemana: string;
  hora: string;
  tipo: "regular" | "especial";
  fechaEspecial?: string | null;
  duracionMinutos?: number;
  cierreAutomatico?: boolean;
  estado: Estado;
}

export interface UpcomingBirthday {
  entityType: string;
  entityId: number;
  nombre: string;
  email: string;
  fechaCumpleanos: string;
  grupo: string | null;
  nextBirthday: string;
  daysUntil: number;
  cargo?: string | null;
}

export interface AppNotification {
  id: number;
  type: string;
  entityType: string;
  entityId: number;
  title: string;
  message: string;
  triggerDate: string;
  birthdayDate: string;
  daysUntil: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Evento {
  id: number;
  nombre: string;
  descripcion?: string;
  fecha: string;
  lugar?: string;
  edadMinima?: number;
  edadMaxima?: number;
  cuposLimite?: number;
  inversion: number;
  moneda: string;
  estado: "activo" | "inactivo" | "finalizado";
  creadoEn?: string;
  direccion?: string;
  ubicacionMaps?: string;
}

export interface EventoInscripcion {
  id: number;
  eventoId: number;
  ninoId?: number | null;
  nombreNino: string;
  edad?: number;
  grupo?: string;
  responsable?: string;
  telefonoResponsable?: string;
  telefonoAlternativo?: string;
  estadoPago: "pendiente" | "pagado" | "exonerado" | "abono" | "cancelado";
  montoPagado: number;
  asistio: boolean;
  asistioAt?: string | null;
  retirado: boolean;
  retiradoAt?: string | null;
  notas?: string;
  creadoEn?: string;
  autorizacionFirmada?: boolean;
  firmaImagen?: string | null;
  firmaFecha?: string | null;
  autorizacionFisica?: boolean;
  parentescoResponsable?: string;
  parentescoOtroDetalle?: string;
  qrToken?: string;
  padeceEnfermedad?: boolean;
  enfermedadDetalle?: string | null;
  presentaAlergias?: boolean;
  alergiasDetalle?: string | null;
  tomaMedicamento?: boolean;
  medicamentoDetalle?: string | null;
}

export interface CheckinResult {
  alreadyCheckedIn: boolean;
  message: string;
  inscripcion: EventoInscripcion;
}

export interface RetiroResult {
  alreadyRetirado: boolean;
  message: string;
  inscripcion: EventoInscripcion;
}

export interface EventoSummary {
  totalInscritos: number;
  pagados: number;
  pendientes: number;
  exonerados: number;
  abonos: number;
  totalRecaudado: number;
  totalAsistentes: number;
  totalRetirados: number;
  totalEnElEvento: number;
  cuposLimite: number | null;
  cuposDisponibles: number | null;
}

export interface EventoDashboard {
  totalInscritos: number;
  pagados: number;
  pendientes: number;
  exonerados: number;
  abonos: number;
  totalRecaudado: number;
  totalAsistentes: number;
  cuposLimite: number | null;
  cuposDisponibles: number | null;
  totalEsperado: number;
  saldoPendiente: number;
  metaInscritos: number;
  faltanParaMeta: number;
  porEstadoPago: {
    pendiente: number;
    pagado: number;
    abono: number;
    exonerado: number;
    cancelado: number;
  };
  montosPorEstado: {
    pendiente: number;
    pagado: number;
    abono: number;
    exonerado: number;
    cancelado: number;
  };
  asistencia: {
    asistieron: number;
    noAsistieron: number;
    sinMarcar: number;
    retirados: number;
    enElEvento: number;
    eventoYaPaso: boolean;
    mostrarAsistencia: boolean;
  };
  porGrupo: Array<{
    grupo: string;
    cantidad: number;
  }>;
}

export interface Coordinador {
  id: number;
  nombre: string;
  telefono: string;
  grupo: 'A' | 'B' | 'C' | 'D';
  activo: boolean;
  created_at?: string;
}

export interface GrupoActualResponse {
  grupo: string;
  coordinadores: Coordinador[];
}

export interface ConfigRotacionCoordinadores {
  fecha_referencia: string;
  grupo_referencia: string;
}

export interface EncargadoFelicitacion {
  id: number;
  nombre: string;
  telefono: string;
  orden: number;
  activo: boolean;
  created_at?: string;
}

export interface ConfigRotacionFelicitacion {
  mes_referencia: string;
  encargado_referencia_id: number;
  encargado_referencia_nombre?: string;
}

export interface EventoPago {
  id: number;
  inscripcionId: number;
  monto: number;
  tipo: "abono" | "pago_completo" | "devolucion";
  nota?: string;
  registradoPor?: string;
  creadoEn: string;
}

export interface Chat {
  id: number;
  grupo: string;
  servicio_id: number;
  creado_en: string;
}

export interface ChatMessage {
  id: number;
  chat_id: number;
  usuario_id: number | null;
  usuario_nombre: string;
  tipo_usuario: string;
  contenido: string;
  leido: boolean;
  creado_en: string;
  actualizado_en?: string;
}
