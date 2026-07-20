import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { PhotoUpload } from "@/components/shared/PhotoUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createNino, updateNino, getServicios, findNinoByName } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatServicioOption } from "@/lib/servicios";
import type { Estado, Nino, Servicio } from "@/types";

const emptyForm = {
  nombre: "",
  fechaNacimiento: "",
  genero: "Varon" as string,
  fotoUrl: "",
  grupo: "3-6",
  servicioId: "" as string,
  responsable: "",
  telefonoResponsable: "",
  estado: "activo" as Estado,
};

interface NinoFormProps {
  editingNino?: Nino | null;
  onSuccess: (nino: Nino) => void;
  onCancel?: () => void;
  defaultValues?: Partial<typeof emptyForm>;
  canSeeAll?: boolean;
}

export function NinoForm({ editingNino, onSuccess, onCancel, defaultValues, canSeeAll = true }: NinoFormProps) {
  const [form, setForm] = useState(emptyForm);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [loading, setLoading] = useState(false);
  const [duplicateNino, setDuplicateNino] = useState<Nino | null>(null);

  const serviciosActivos = useMemo(
    () => (Array.isArray(servicios) ? servicios.filter((s) => s.estado === "activo") : []),
    [servicios],
  );

  useEffect(() => {
    async function loadServicios() {
      try {
        const serviciosData = await getServicios({ estado: "activo" });
        setServicios(serviciosData);

        if (!editingNino && !form.servicioId && serviciosData.length > 0) {
            // Only set if not provided by defaultValues
            if (!defaultValues?.servicioId) {
                setForm(prev => ({ ...prev, servicioId: String(serviciosData[0].id) }));
            }
        }
      } catch (err) {
        console.error("Error loading services in NinoForm", err);
      }
    }
    loadServicios();
  }, [editingNino]);

  useEffect(() => {
    if (editingNino || !form.nombre.trim() || form.nombre.length < 3) {
      setDuplicateNino(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const found = await findNinoByName(form.nombre.trim());
        setDuplicateNino(found);
      } catch (err) {
        console.error("Error checking duplicate name", err);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [form.nombre, editingNino]);

  useEffect(() => {
    if (editingNino) {
      const initialFecha = editingNino.fechaNacimiento ? new Date(editingNino.fechaNacimiento).toISOString().slice(0, 10) : "";
      let normalizedGenero = editingNino.genero;
      if (normalizedGenero === "M" || normalizedGenero === "Masculino" || normalizedGenero === "masculino" || normalizedGenero === "Varon") {
        normalizedGenero = "Varon";
      } else if (normalizedGenero === "F" || normalizedGenero === "Femenino" || normalizedGenero === "femenino" || normalizedGenero === "Mujer") {
        normalizedGenero = "Mujer";
      } else {
        normalizedGenero = "Varon";
      }
      setForm({
        nombre: editingNino.nombre,
        fechaNacimiento: initialFecha,
        genero: normalizedGenero,
        fotoUrl: editingNino.fotoUrl || "",
        grupo: editingNino.grupo,
        servicioId: editingNino.servicioId ? String(editingNino.servicioId) : "",
        responsable: editingNino.responsable || "",
        telefonoResponsable: editingNino.telefonoResponsable || "",
        estado: editingNino.estado,
      });
    } else {
      setForm({
        ...emptyForm,
        ...defaultValues,
      });
    }
  }, [editingNino, defaultValues]);

  async function handleSave() {
    if (!form.nombre.trim()) {
        toast.error("El nombre es obligatorio.");
        return;
    }

    if (!editingNino && duplicateNino) {
      const confirm = window.confirm(
        `Ya existe un niño registrado con el nombre ${duplicateNino.nombre}. ¿Deseas continuar de todas formas?`
      );
      if (!confirm) return;
    }
    // Bug 4: Date of birth is now optional in frontend.
    if (!form.servicioId) {
      toast.error("Selecciona un servicio.");
      return;
    }

    setLoading(true);
    const payload = {
      ...form,
      servicioId: Number(form.servicioId),
    };

    try {
      if (editingNino) {
        const updated = await updateNino(editingNino.id, payload);
        toast.success("Niño actualizado.");
        onSuccess(updated);
      } else {
        const created = await createNino(payload);
        toast.success("Niño registrado.");
        onSuccess(created);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el niño.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 items-center md:grid-cols-[200px_1fr] md:gap-6 py-2">
      <div className="space-y-2">
        <Label className="text-xs md:text-sm">Foto de perfil</Label>
        <PhotoUpload
          value={form.fotoUrl}
          onChange={(base64) => setForm({ ...form, fotoUrl: base64 })}
        />
      </div>
      <div className="space-y-3 md:space-y-4">
        <div className="space-y-1 md:space-y-2">
          <Label className="text-xs md:text-sm">Nombre completo</Label>
          <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="h-9 md:h-10" />
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 items-center">
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Fecha de nacimiento</Label>
            <Input type="date" value={form.fechaNacimiento} onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })} className="h-9 md:h-10 text-xs md:text-sm" />
          </div>
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Género</Label>
            <Select value={form.genero || "Varon"} onValueChange={(value) => setForm({ ...form, genero: value })}>
              <SelectTrigger className="h-9 md:h-10 text-xs md:text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Varon">Varón</SelectItem>
                <SelectItem value="Mujer">Mujer</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 items-center">
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Aula</Label>
            <Select value={form.grupo} onValueChange={(value) => setForm({ ...form, grupo: value })}>
              <SelectTrigger className="h-9 md:h-10 text-xs md:text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="3-6">3-6 años</SelectItem>
                <SelectItem value="7-9">7-9 años</SelectItem>
                <SelectItem value="10-12">10-12 años</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Servicio</Label>
            <Select value={form.servicioId} onValueChange={(value) => setForm({ ...form, servicioId: value })}>
              <SelectTrigger className="h-9 md:h-10 text-xs md:text-sm"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>
                {serviciosActivos.map((servicio) => (
                  <SelectItem key={servicio.id} value={String(servicio.id)}>
                    {formatServicioOption(servicio)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 items-center">
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Responsable</Label>
            <Input value={form.responsable} onChange={(e) => setForm({ ...form, responsable: e.target.value })} className="h-9 md:h-10" />
          </div>
          <div className="space-y-1 md:space-y-2">
            <Label className="text-xs md:text-sm">Teléfono</Label>
            <Input value={form.telefonoResponsable} onChange={(e) => setForm({ ...form, telefonoResponsable: e.target.value })} className="h-9 md:h-10" />
          </div>
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
          {onCancel && (
            <Button variant="outline" onClick={onCancel} className="w-full sm:flex-1 h-10" disabled={loading}>
              Cancelar
            </Button>
          )}
          <Button onClick={handleSave} className="w-full sm:flex-1 h-10" disabled={loading}>
            {loading ? "Guardando..." : (editingNino ? "Guardar" : "Registrar Niño")}
          </Button>
        </div>
      </div>
    </div>
  );
}
