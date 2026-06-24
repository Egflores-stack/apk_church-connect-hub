import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { PhotoUpload } from "@/components/shared/PhotoUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createNino, updateNino, getServicios } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatServicioOption } from "@/lib/servicios";
import type { Estado, Nino, Servicio } from "@/types";

const emptyForm = {
  nombre: "",
  fechaNacimiento: "",
  genero: "M" as string,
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
    if (editingNino) {
      const initialFecha = editingNino.fechaNacimiento ? new Date(editingNino.fechaNacimiento).toISOString().slice(0, 10) : "";
      setForm({
        nombre: editingNino.nombre,
        fechaNacimiento: initialFecha,
        genero: editingNino.genero || "M",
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
    if (!form.fechaNacimiento) {
        toast.error("La fecha de nacimiento es obligatoria.");
        return;
    }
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
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr] py-2">
      <div className="space-y-2">
        <Label>Foto de perfil</Label>
        <PhotoUpload
          value={form.fotoUrl}
          onChange={(base64) => setForm({ ...form, fotoUrl: base64 })}
        />
      </div>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Nombre completo</Label>
          <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Fecha de nacimiento</Label>
            <Input type="date" value={form.fechaNacimiento} onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Género</Label>
            <Select value={form.genero || "M"} onValueChange={(value) => setForm({ ...form, genero: value })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="M">Varón</SelectItem>
                <SelectItem value="F">Mujer</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Aula</Label>
            <Select value={form.grupo} onValueChange={(value) => setForm({ ...form, grupo: value })}>
              <SelectTrigger disabled={!canSeeAll}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="3-6">3-6 años</SelectItem>
                <SelectItem value="7-9">7-9 años</SelectItem>
                <SelectItem value="10-12">10-12 años</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Servicio</Label>
            <Select value={form.servicioId} onValueChange={(value) => setForm({ ...form, servicioId: value })}>
              <SelectTrigger><SelectValue placeholder="Seleccionar servicio" /></SelectTrigger>
              <SelectContent>
                {serviciosActivos.map((servicio) => (
                  <SelectItem key={servicio.id} value={String(servicio.id)}>
                    {formatServicioOption(servicio)} — {servicio.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Responsable</Label>
          <Input value={form.responsable} onChange={(e) => setForm({ ...form, responsable: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Teléfono del responsable</Label>
          <Input value={form.telefonoResponsable} onChange={(e) => setForm({ ...form, telefonoResponsable: e.target.value })} />
        </div>
        <div className="flex gap-3">
          {onCancel && (
            <Button variant="outline" onClick={onCancel} className="flex-1" disabled={loading}>
              Cancelar
            </Button>
          )}
          <Button onClick={handleSave} className="flex-1" disabled={loading}>
            {loading ? "Guardando..." : (editingNino ? "Guardar Cambios" : "Registrar Niño")}
          </Button>
        </div>
      </div>
    </div>
  );
}
