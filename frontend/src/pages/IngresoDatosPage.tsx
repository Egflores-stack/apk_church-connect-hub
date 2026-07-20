import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { BookUser, Save, Users, UserCog } from "lucide-react";
import { toast } from "sonner";
import { PhotoUpload } from "@/components/shared/PhotoUpload";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createMaestro,
  createNino,
  createStaff,
  getCatalogSettings,
  getMaestros,
  getNinos,
  getServicios,
  getStaff,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatGrupoTrabajo, GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { formatServicioOption } from "@/lib/servicios";
import type { CatalogSettings, Estado, Maestro, Nino, Servicio, StaffMember, Turno } from "@/types";
import { getDefaultRoute } from "@/lib/auth";

const maestroFormBase = {
  nombre: "",
  telefono: "",
  email: "",
  fechaCumpleanos: "",
  genero: "M",
  fotoUrl: "",
  grupo: "3-6",
  grupoTrabajo: "grupo-a" as Turno,
  turno: "grupo-a" as Turno,
  estado: "activo" as Estado,
  esCoordinadorNinos: false,
};

const staffFormBase = {
  nombre: "",
  telefono: "",
  email: "",
  fechaCumpleanos: "",
  genero: "M",
  cargo: "Asistente",
  grupo: "grupo-a",
  fotoUrl: "",
  estado: "activo" as Estado,
};

const ninoFormBase = {
  nombre: "",
  fechaNacimiento: "",
  genero: "M",
  fotoUrl: "",
  grupo: "3-6",
  servicioId: "",
  responsable: "",
  telefonoResponsable: "",
  estado: "activo" as Estado,
};

function canIngresoNinos(role?: string) {
  return role === "admin" || role === "digitador";
}

function canIngresoMaestrosStaff(role?: string) {
  return role === "admin" || role === "supervisor";
}

export default function IngresoDatosPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [maestroForm, setMaestroForm] = useState(maestroFormBase);
  const [staffForm, setStaffForm] = useState(staffFormBase);
  const [ninoForm, setNinoForm] = useState(ninoFormBase);
  const [catalogs, setCatalogs] = useState<CatalogSettings>({
    aulas: ["3-6", "7-9", "10-12"],
    turnos: ["grupo-a", "grupo-b", "grupo-c", "grupo-d"],
    roles: ["admin", "supervisor", "digitador"],
    edades: [],
  });

  const allowNinos = canIngresoNinos(user?.role);
  const allowMaestrosStaff = canIngresoMaestrosStaff(user?.role);

  const defaultTab = useMemo(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "ninos" && allowNinos) return "ninos";
    if (tabParam === "maestros" && allowMaestrosStaff) return "maestros";
    if (tabParam === "staff" && allowMaestrosStaff) return "staff";

    if (allowMaestrosStaff) return "maestros";
    if (allowNinos) return "ninos";
    return "maestros";
  }, [allowMaestrosStaff, allowNinos, searchParams]);

  useEffect(() => {
    if (!allowNinos && !allowMaestrosStaff) {
      navigate(getDefaultRoute(), { replace: true });
    } else {
      loadData();
    }
  }, [allowNinos, allowMaestrosStaff, navigate]);

  async function loadData() {
    try {
      const [maestrosData, ninosData, staffData, catalogsData, serviciosData] = await Promise.all([
        getMaestros(),
        getNinos(),
        getStaff(),
        getCatalogSettings(),
        getServicios({ estado: "activo" }),
      ]);
      setMaestros(maestrosData);
      setNinos(ninosData);
      setStaffMembers(staffData);
      setCatalogs(catalogsData);
      setServicios(serviciosData);

      const firstAula = catalogsData.aulas[0] || "3-6";
      const firstServicio = serviciosData[0];
      setMaestroForm((current) => ({ ...current, grupo: current.grupo || firstAula }));
      const aulaParam = searchParams.get("aula");
      const servicioIdParam = searchParams.get("servicioId");

      setNinoForm((current) => ({
        ...current,
        grupo: aulaParam || current.grupo || firstAula,
        servicioId: servicioIdParam || current.servicioId || (firstServicio ? String(firstServicio.id) : ""),
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron cargar los datos.");
    }
  }

  async function handleCreateMaestro() {
    try {
      const created = await createMaestro(maestroForm);
      setMaestros((current) => [created, ...current]);
      setMaestroForm({
        ...maestroFormBase,
        grupo: catalogs.aulas[0] || maestroFormBase.grupo,
      });
      toast.success("Maestro registrado correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el maestro.");
    }
  }

  async function handleCreateStaff() {
    try {
      const created = await createStaff(staffForm);
      setStaffMembers((current) => [created, ...current]);
      setStaffForm(staffFormBase);
      toast.success("Staff registrado correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el staff.");
    }
  }

  async function handleCreateNino() {
    if (!ninoForm.servicioId) {
      toast.error("Selecciona un servicio.");
      return;
    }

    try {
      const created = await createNino({
        ...ninoForm,
        servicioId: Number(ninoForm.servicioId),
      });
      setNinos((current) => [created, ...current]);
      setNinoForm({
        ...ninoFormBase,
        grupo: catalogs.aulas[0] || ninoFormBase.grupo,
        servicioId: servicios[0] ? String(servicios[0].id) : "",
      });
      toast.success("Nino registrado correctamente.");

      if (searchParams.get("from") === "asistencia") {
        setTimeout(() => {
          navigate("/asistencia");
        }, 1500);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el nino.");
    }
  }

  if (!allowNinos && !allowMaestrosStaff) {
    return null;
  }

  return (
    <AppLayout>
      <PageHeader
        title="Ingreso de Datos"
        description="Captura maestros, staff y ninos desde una sola pantalla"
      />

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border/50 bg-card p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Maestros registrados</h3>
          </div>
          <p className="text-3xl font-bold text-foreground">{maestros.length}</p>
        </div>
        <div className="rounded-xl border border-border/50 bg-card p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <UserCog className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Staff registrado</h3>
          </div>
          <p className="text-3xl font-bold text-foreground">{staffMembers.length}</p>
        </div>
        <div className="rounded-xl border border-border/50 bg-card p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <BookUser className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Ninos registrados</h3>
          </div>
          <p className="text-3xl font-bold text-foreground">{ninos.length}</p>
        </div>
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-6">
        <TabsList className="flex w-full max-w-xl overflow-x-auto bg-muted p-1">
          {allowMaestrosStaff && <TabsTrigger value="maestros" className="flex-1">Maestros</TabsTrigger>}
          {allowMaestrosStaff && <TabsTrigger value="staff" className="flex-1">Staff</TabsTrigger>}
          {allowNinos && <TabsTrigger value="ninos" className="flex-1">Ninos</TabsTrigger>}
        </TabsList>

        {allowMaestrosStaff && (
          <TabsContent value="maestros" className="space-y-6">
            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Registrar Maestro</h3>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr] items-center">
                <div className="space-y-2">
                  <Label>Foto de perfil</Label>
                  <PhotoUpload
                    value={maestroForm.fotoUrl}
                    onChange={(base64) => setMaestroForm({ ...maestroForm, fotoUrl: base64 })}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 items-center">
                <div className="space-y-2">
                  <Label>Nombre completo</Label>
                  <Input value={maestroForm.nombre} onChange={(e) => setMaestroForm({ ...maestroForm, nombre: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Telefono</Label>
                  <Input value={maestroForm.telefono} onChange={(e) => setMaestroForm({ ...maestroForm, telefono: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={maestroForm.email} onChange={(e) => setMaestroForm({ ...maestroForm, email: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Fecha de cumpleanos</Label>
                  <Input type="date" value={maestroForm.fechaCumpleanos} onChange={(e) => setMaestroForm({ ...maestroForm, fechaCumpleanos: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Aula</Label>
                  <Select value={maestroForm.grupo || catalogs.aulas[0] || "3-6"} onValueChange={(value) => setMaestroForm({ ...maestroForm, grupo: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {catalogs.aulas.map((aula) => (
                        <SelectItem key={aula} value={aula}>{aula} anos</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Grupo</Label>
                  <Select value={maestroForm.grupoTrabajo} onValueChange={(value) => setMaestroForm({ ...maestroForm, grupoTrabajo: value as Turno, turno: value as Turno })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GRUPO_TRABAJO_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
              <div className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3 mt-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Coordinador de Aula</p>
                  <p className="text-xs text-muted-foreground">Recibe avisos de cumpleaños de niños</p>
                </div>
                <Switch
                  checked={maestroForm.esCoordinadorNinos}
                  onCheckedChange={(checked) => setMaestroForm({ ...maestroForm, esCoordinadorNinos: checked })}
                />
              </div>
              <Button onClick={handleCreateMaestro} className="mt-5 gap-2">
                <Save className="h-4 w-4" /> Guardar Maestro
              </Button>
            </div>

            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Ultimos Maestros</h3>
              <div className="space-y-3">
                {maestros.slice(0, 8).map((maestro) => (
                  <div key={maestro.id} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{maestro.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        Aula {maestro.grupo || "Sin aula"} - {formatGrupoTrabajo(maestro.grupoTrabajo || maestro.turno)}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">{maestro.estado}</span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        )}

        {allowMaestrosStaff && (
          <TabsContent value="staff" className="space-y-6">
            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Registrar Staff</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 items-center">
                <div className="space-y-2 md:col-span-2">
                  <Label>Foto de perfil</Label>
                  <PhotoUpload
                    value={staffForm.fotoUrl}
                    onChange={(base64) => setStaffForm({ ...staffForm, fotoUrl: base64 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Nombre completo</Label>
                  <Input value={staffForm.nombre} onChange={(e) => setStaffForm({ ...staffForm, nombre: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Telefono</Label>
                  <Input value={staffForm.telefono} onChange={(e) => setStaffForm({ ...staffForm, telefono: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Fecha de cumpleanos</Label>
                  <Input type="date" value={staffForm.fechaCumpleanos} onChange={(e) => setStaffForm({ ...staffForm, fechaCumpleanos: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Genero</Label>
                  <Select value={staffForm.genero || "M"} onValueChange={(value) => setStaffForm({ ...staffForm, genero: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M">Masculino</SelectItem>
                      <SelectItem value="F">Femenino</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Cargo</Label>
                  <Input value={staffForm.cargo} onChange={(e) => setStaffForm({ ...staffForm, cargo: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Grupo</Label>
                  <Select value={staffForm.grupo} onValueChange={(value) => setStaffForm({ ...staffForm, grupo: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GRUPO_TRABAJO_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={handleCreateStaff} className="mt-5 gap-2">
                <Save className="h-4 w-4" /> Guardar Staff
              </Button>
            </div>

            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Ultimo Staff</h3>
              <div className="space-y-3">
                {staffMembers.slice(0, 8).map((member) => (
                  <div key={member.id} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{member.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {member.cargo} - {formatGrupoTrabajo(member.grupo)}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">{member.estado}</span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        )}

        {allowNinos && (
          <TabsContent value="ninos" className="space-y-6">
            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Registrar Nino</h3>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr] items-center">
                <div className="space-y-2">
                  <Label>Foto de perfil</Label>
                  <PhotoUpload
                    value={ninoForm.fotoUrl}
                    onChange={(base64) => setNinoForm({ ...ninoForm, fotoUrl: base64 })}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 items-center">
                <div className="space-y-2">
                  <Label>Nombre completo</Label>
                  <Input value={ninoForm.nombre} onChange={(e) => setNinoForm({ ...ninoForm, nombre: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Fecha de nacimiento</Label>
                  <Input type="date" value={ninoForm.fechaNacimiento} onChange={(e) => setNinoForm({ ...ninoForm, fechaNacimiento: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Aula</Label>
                  <Select value={ninoForm.grupo} onValueChange={(value) => setNinoForm({ ...ninoForm, grupo: value })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {catalogs.aulas.map((aula) => (
                        <SelectItem key={aula} value={aula}>{aula} anos</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Servicio</Label>
                  <Select value={ninoForm.servicioId} onValueChange={(value) => setNinoForm({ ...ninoForm, servicioId: value })}>
                    <SelectTrigger><SelectValue placeholder="Seleccionar servicio" /></SelectTrigger>
                    <SelectContent>
                      {servicios.map((servicio) => (
                        <SelectItem key={servicio.id} value={String(servicio.id)}>
                          {formatServicioOption(servicio)} — {servicio.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Responsable</Label>
                  <Input value={ninoForm.responsable} onChange={(e) => setNinoForm({ ...ninoForm, responsable: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Telefono del responsable</Label>
                  <Input value={ninoForm.telefonoResponsable} onChange={(e) => setNinoForm({ ...ninoForm, telefonoResponsable: e.target.value })} />
                </div>
                </div>
              </div>
              <Button onClick={handleCreateNino} className="mt-5 gap-2">
                <Save className="h-4 w-4" /> Guardar Nino
              </Button>
            </div>

            <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-foreground">Ultimos Ninos</h3>
              <div className="space-y-3">
                {ninos.slice(0, 10).map((nino) => (
                  <div key={nino.id} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{nino.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        Aula {nino.grupo} - {nino.edad} anos - {nino.servicioNombre || "Sin servicio"}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">{nino.estado}</span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        )}
      </Tabs>
    </AppLayout>
  );
}
