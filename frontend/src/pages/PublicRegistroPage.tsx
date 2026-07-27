import { useState } from "react";
import { toast } from "sonner";
import {
  User,
  Users,
  UserCheck,
  CheckCircle2,
  ArrowLeft,
  Loader2,
  Sparkles,
} from "lucide-react";
import { PhotoUpload } from "@/components/shared/PhotoUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { GRUPO_TRABAJO_OPTIONS } from "@/lib/grupos";
import { API_BASE_URL } from "@/lib/api";

type RoleType = "maestro" | "staff" | "coordinador" | null;

interface MaestroForm {
  nombre: string;
  telefono: string;
  email: string;
  fechaCumpleanos: string;
  genero: string;
  fotoUrl: string;
  grupo: string;
  turno: string;
  esCoordinadorNinos: boolean;
  grupoRotacion: string | null;
}

interface StaffForm {
  nombre: string;
  telefono: string;
  email: string;
  fechaCumpleanos: string;
  genero: string;
  grupo: string;
  grupoRotacion: string | null;
  fotoUrl: string;
}

interface CoordinadorForm {
  nombre: string;
  telefono: string;
  grupo: string;
}

export default function PublicRegistroPage() {
  const [selectedRole, setSelectedRole] = useState<RoleType>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Honeypot state
  const [website, setWebsite] = useState("");

  // Forms state
  const [maestroForm, setMaestroForm] = useState<MaestroForm>({
    nombre: "",
    telefono: "",
    email: "",
    fechaCumpleanos: "",
    genero: "Varon",
    fotoUrl: "",
    grupo: "3-6",
    turno: "grupo-a",
    esCoordinadorNinos: false,
    grupoRotacion: "",
  });

  const [staffForm, setStaffForm] = useState<StaffForm>({
    nombre: "",
    telefono: "",
    email: "",
    fechaCumpleanos: "",
    genero: "Varon",
    grupo: "grupo-a",
    grupoRotacion: "",
    fotoUrl: "",
  });

  const [coordinadorForm, setCoordinadorForm] = useState<CoordinadorForm>({
    nombre: "",
    telefono: "",
    grupo: "A",
  });

  const handleBackToSelector = () => {
    setSelectedRole(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let bodyData: Record<string, any> = {
      rol: selectedRole,
      website: website, // Honeypot field
    };

    if (selectedRole === "maestro") {
      if (!maestroForm.nombre.trim()) {
        toast.error("El nombre completo es requerido.");
        return;
      }
      bodyData = {
        ...bodyData,
        ...maestroForm,
        grupoRotacion: maestroForm.grupoRotacion || null,
      };
    } else if (selectedRole === "staff") {
      if (!staffForm.nombre.trim()) {
        toast.error("El nombre completo es requerido.");
        return;
      }
      bodyData = {
        ...bodyData,
        ...staffForm,
        grupoRotacion: staffForm.grupoRotacion || null,
      };
    } else if (selectedRole === "coordinador") {
      if (!coordinadorForm.nombre.trim()) {
        toast.error("El nombre completo es requerido.");
        return;
      }
      if (!coordinadorForm.telefono.trim()) {
        toast.error("El teléfono de contacto es requerido.");
        return;
      }
      bodyData = {
        ...bodyData,
        ...coordinadorForm,
      };
    }

    try {
      setSubmitting(true);
      const url = API_BASE_URL ? `${API_BASE_URL.replace(/\/$/, "")}/api/public/registro` : "/api/public/registro";

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let parsedError = "Error al procesar el registro.";
        try {
          const errJson = JSON.parse(errorText);
          parsedError = errJson.error || parsedError;
        } catch (_) {}
        throw new Error(parsedError);
      }

      setIsSubmitted(true);
      toast.success("¡Registro completado con éxito!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8">
      {/* Invisible Honeypot Field for Bots */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        style={{ display: "none" }}
        tabIndex={-1}
        autoComplete="off"
      />

      <div className="max-w-xl w-full mx-auto bg-white rounded-2xl border border-slate-200/60 shadow-xl overflow-hidden self-center my-auto transition-all">

        {/* Top Accent Bar */}
        <div className="h-2 bg-gradient-to-r from-primary via-indigo-500 to-indigo-600" />

        {/* Brand Header */}
        <div className="pt-8 pb-6 px-8 border-b border-slate-100 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-6 w-6 text-primary animate-pulse" />
            <span className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              LIDERA
            </span>
          </div>
          <p className="text-sm text-slate-500 font-medium">
            Formulario Público de Autoservicio
          </p>
        </div>

        {/* Dynamic Content */}
        <div className="p-8">
          {isSubmitted ? (
            /* Confirmation View */
            <div className="flex flex-col items-center text-center py-6 animate-fade-in">
              <div className="h-16 w-16 rounded-full bg-emerald-50 flex items-center justify-center mb-6">
                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
                ¡Gracias!
              </h2>
              <p className="text-slate-600 text-base max-w-sm mb-6 leading-relaxed">
                Tu registro fue completado con éxito en el sistema y ya se encuentra activo.
              </p>
              <Button
                onClick={() => {
                  setIsSubmitted(false);
                  setSelectedRole(null);
                  setMaestroForm({
                    nombre: "",
                    telefono: "",
                    email: "",
                    fechaCumpleanos: "",
                    genero: "Varon",
                    fotoUrl: "",
                    grupo: "3-6",
                    turno: "grupo-a",
                    esCoordinadorNinos: false,
                    grupoRotacion: "",
                  });
                  setStaffForm({
                    nombre: "",
                    telefono: "",
                    email: "",
                    fechaCumpleanos: "",
                    genero: "Varon",
                    grupo: "grupo-a",
                    grupoRotacion: "",
                    fotoUrl: "",
                  });
                  setCoordinadorForm({
                    nombre: "",
                    telefono: "",
                    grupo: "A",
                  });
                }}
                variant="outline"
                className="rounded-xl px-6 py-2"
              >
                Realizar otro registro
              </Button>
            </div>
          ) : !selectedRole ? (
            /* Selector View */
            <div className="space-y-6">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold text-slate-900">
                  ¿Cuál es tu rol?
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Selecciona tu rol para mostrar el formulario correspondiente.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedRole("maestro")}
                  className="flex items-center gap-4 p-5 rounded-2xl border-2 border-slate-100 hover:border-primary/40 hover:bg-slate-50/50 text-left transition group"
                >
                  <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                    <User className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">
                      Soy Maestro/a
                    </h3>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Para el equipo de maestros de aulas del ministerio.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("staff")}
                  className="flex items-center gap-4 p-5 rounded-2xl border-2 border-slate-100 hover:border-primary/40 hover:bg-slate-50/50 text-left transition group"
                >
                  <div className="h-12 w-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 group-hover:scale-105 transition-transform">
                    <Users className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">
                      Soy Staff
                    </h3>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Para el personal de apoyo, asistentes y coordinaciones.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("coordinador")}
                  className="flex items-center gap-4 p-5 rounded-2xl border-2 border-slate-100 hover:border-primary/40 hover:bg-slate-50/50 text-left transition group"
                >
                  <div className="h-12 w-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">
                      Soy Coordinador/a de Grupo (A-D)
                    </h3>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Para los coordinadores de grupos generales.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            /* Form View */
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  onClick={handleBackToSelector}
                  className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver al selector
                </button>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 uppercase tracking-wider">
                  {selectedRole === "maestro"
                    ? "Maestro"
                    : selectedRole === "staff"
                    ? "Staff"
                    : "Coordinador"}
                </span>
              </div>

              {/* ── Form: Maestro ── */}
              {selectedRole === "maestro" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Foto de perfil (Opcional)</Label>
                    <PhotoUpload
                      value={maestroForm.fotoUrl}
                      onChange={(base64) =>
                        setMaestroForm({ ...maestroForm, fotoUrl: base64 })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Nombre completo</Label>
                    <Input
                      placeholder="Ej: Edwin Rostrán"
                      value={maestroForm.nombre}
                      onChange={(e) =>
                        setMaestroForm({ ...maestroForm, nombre: e.target.value })
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Teléfono</Label>
                      <Input
                        placeholder="Ej: 88888888"
                        value={maestroForm.telefono}
                        onChange={(e) =>
                          setMaestroForm({ ...maestroForm, telefono: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Email</Label>
                      <Input
                        type="email"
                        placeholder="Ej: edwin@ejemplo.com"
                        value={maestroForm.email}
                        onChange={(e) =>
                          setMaestroForm({ ...maestroForm, email: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Cumpleaños</Label>
                      <Input
                        type="date"
                        value={maestroForm.fechaCumpleanos}
                        onChange={(e) =>
                          setMaestroForm({
                            ...maestroForm,
                            fechaCumpleanos: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Género</Label>
                      <Select
                        value={maestroForm.genero}
                        onValueChange={(val) =>
                          setMaestroForm({ ...maestroForm, genero: val })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Varon">Masculino</SelectItem>
                          <SelectItem value="Mujer">Femenino</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Aula</Label>
                      <Select
                        value={maestroForm.grupo}
                        onValueChange={(val) =>
                          setMaestroForm({ ...maestroForm, grupo: val })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="3-6">3-6 años</SelectItem>
                          <SelectItem value="7-9">7-9 años</SelectItem>
                          <SelectItem value="10-12">10-12 años</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Grupo</Label>
                      <Select
                        value={maestroForm.turno}
                        onValueChange={(val) =>
                          setMaestroForm({ ...maestroForm, turno: val })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GRUPO_TRABAJO_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Rotación</Label>
                      <Select
                        value={maestroForm.grupoRotacion || ""}
                        onValueChange={(val) =>
                          setMaestroForm({
                            ...maestroForm,
                            grupoRotacion: val || null,
                          })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="A">Grupo A</SelectItem>
                          <SelectItem value="B">Grupo B</SelectItem>
                          <SelectItem value="C">Grupo C</SelectItem>
                          <SelectItem value="D">Grupo D</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 px-4 py-3 bg-slate-50/30">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        Coordinador de Aula
                      </p>
                      <p className="text-xs text-slate-500">
                        Recibe avisos de cumpleaños de niños de su aula
                      </p>
                    </div>
                    <Switch
                      checked={maestroForm.esCoordinadorNinos}
                      onCheckedChange={(checked) =>
                        setMaestroForm({
                          ...maestroForm,
                          esCoordinadorNinos: checked,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {/* ── Form: Staff ── */}
              {selectedRole === "staff" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Foto de perfil (Opcional)</Label>
                    <PhotoUpload
                      value={staffForm.fotoUrl}
                      onChange={(base64) =>
                        setStaffForm({ ...staffForm, fotoUrl: base64 })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Nombre completo</Label>
                    <Input
                      placeholder="Ej: Edwin Rostrán"
                      value={staffForm.nombre}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, nombre: e.target.value })
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Teléfono</Label>
                      <Input
                        placeholder="Ej: 88888888"
                        value={staffForm.telefono}
                        onChange={(e) =>
                          setStaffForm({ ...staffForm, telefono: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Email</Label>
                      <Input
                        type="email"
                        placeholder="Ej: edwin@ejemplo.com"
                        value={staffForm.email}
                        onChange={(e) =>
                          setStaffForm({ ...staffForm, email: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Cumpleaños</Label>
                      <Input
                        type="date"
                        value={staffForm.fechaCumpleanos}
                        onChange={(e) =>
                          setStaffForm({
                            ...staffForm,
                            fechaCumpleanos: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Género</Label>
                      <Select
                        value={staffForm.genero}
                        onValueChange={(val) =>
                          setStaffForm({ ...staffForm, genero: val })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Varon">Masculino</SelectItem>
                          <SelectItem value="Mujer">Femenino</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Grupo</Label>
                      <Select
                        value={staffForm.grupo}
                        onValueChange={(val) =>
                          setStaffForm({ ...staffForm, grupo: val })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GRUPO_TRABAJO_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-slate-700 font-medium">Rotación</Label>
                      <Select
                        value={staffForm.grupoRotacion || ""}
                        onValueChange={(val) =>
                          setStaffForm({
                            ...staffForm,
                            grupoRotacion: val || null,
                          })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="A">Grupo A</SelectItem>
                          <SelectItem value="B">Grupo B</SelectItem>
                          <SelectItem value="C">Grupo C</SelectItem>
                          <SelectItem value="D">Grupo D</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {/* ── Form: Coordinador ── */}
              {selectedRole === "coordinador" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Nombre completo</Label>
                    <Input
                      placeholder="Ej: Edwin Rostrán"
                      value={coordinadorForm.nombre}
                      onChange={(e) =>
                        setCoordinadorForm({
                          ...coordinadorForm,
                          nombre: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Teléfono de contacto</Label>
                    <Input
                      placeholder="Ej: 88888888"
                      value={coordinadorForm.telefono}
                      onChange={(e) =>
                        setCoordinadorForm({
                          ...coordinadorForm,
                          telefono: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Grupo (Rotación)</Label>
                    <Select
                      value={coordinadorForm.grupo}
                      onValueChange={(val) =>
                        setCoordinadorForm({ ...coordinadorForm, grupo: val })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="A">Grupo A</SelectItem>
                        <SelectItem value="B">Grupo B</SelectItem>
                        <SelectItem value="C">Grupo C</SelectItem>
                        <SelectItem value="D">Grupo D</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-base font-semibold rounded-xl bg-gradient-to-r from-primary to-indigo-600 hover:from-primary/95 hover:to-indigo-600/95 transition gap-2 shadow-md"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Procesando registro...
                  </>
                ) : (
                  "Completar mi registro"
                )}
              </Button>
            </form>
          )}
        </div>
      </div>

      {/* Brand Footer */}
      <div className="text-center text-xs text-slate-400 font-medium">
        &copy; {new Date().getFullYear()} LIDERA. Todos los derechos reservados.
      </div>
    </div>
  );
}
