import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Loader2,
  BookOpen,
} from "lucide-react";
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
import { API_BASE_URL } from "@/lib/api";

interface FormacionForm {
  nombre: string;
  telefono: string;
  email: string;
  fechaNacimiento: string;
  genero: string;
}

export default function PublicFormacionPage() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Honeypot state
  const [website, setWebsite] = useState("");

  // Form state
  const [form, setForm] = useState<FormacionForm>({
    nombre: "",
    telefono: "",
    email: "",
    fechaNacimiento: "",
    genero: "Varon",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.nombre.trim()) {
      toast.error("El nombre completo es requerido.");
      return;
    }
    if (!form.telefono.trim()) {
      toast.error("El teléfono de contacto es requerido.");
      return;
    }
    if (!form.fechaNacimiento.trim()) {
      toast.error("La fecha de nacimiento es requerida.");
      return;
    }

    const bodyData = {
      ...form,
      website: website, // Honeypot field
    };

    try {
      setSubmitting(true);
      const url = API_BASE_URL
        ? `${API_BASE_URL.replace(/\/$/, "")}/api/public/registro-formacion`
        : "/api/public/registro-formacion";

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
        <div className="h-2 bg-gradient-to-r from-purple-500 via-indigo-500 to-indigo-600" />

        {/* Brand Header */}
        <div className="pt-8 pb-6 px-8 border-b border-slate-100 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen className="h-6 w-6 text-purple-600 animate-pulse" />
            <span className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Formación Cristiana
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
                Tu registro fue completado con éxito en el sistema de Formación Cristiana y ya se encuentra activo.
              </p>
              <Button
                onClick={() => {
                  setIsSubmitted(false);
                  setForm({
                    nombre: "",
                    telefono: "",
                    email: "",
                    fechaNacimiento: "",
                    genero: "Varon",
                  });
                }}
                variant="outline"
                className="rounded-xl px-6 py-2"
              >
                Realizar otro registro
              </Button>
            </div>
          ) : (
            /* Form View */
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold text-slate-900">
                  Formulario de Registro
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Completa tus datos para registrarte como Maestro en Formación Cristiana.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nombre" className="text-slate-700 font-medium">Nombre completo</Label>
                  <Input
                    id="nombre"
                    required
                    placeholder="Ej: Edwin Rostrán"
                    value={form.nombre}
                    onChange={(e) =>
                      setForm({ ...form, nombre: e.target.value })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="telefono" className="text-slate-700 font-medium">Teléfono de contacto</Label>
                    <Input
                      id="telefono"
                      required
                      placeholder="Ej: 88888888"
                      value={form.telefono}
                      onChange={(e) =>
                        setForm({ ...form, telefono: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-slate-700 font-medium">Email (Opcional)</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="Ej: edwin@ejemplo.com"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fechaNacimiento" className="text-slate-700 font-medium">Fecha de nacimiento</Label>
                    <Input
                      id="fechaNacimiento"
                      required
                      type="date"
                      value={form.fechaNacimiento}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          fechaNacimiento: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-medium">Género</Label>
                    <Select
                      value={form.genero}
                      onValueChange={(val) =>
                        setForm({ ...form, genero: val })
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
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-base font-semibold rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-500/95 hover:to-indigo-600/95 transition gap-2 shadow-md text-white"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Procesando registro...
                  </>
                ) : (
                  "Registrarme"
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
