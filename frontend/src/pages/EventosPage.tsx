import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getEventos, createEvento } from "@/lib/api";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Plus, Search, Calendar, MapPin } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { hasPermission, getDefaultRoute } from "@/lib/auth";
import { useEffect } from "react";

export default function EventosPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("eventos.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: eventos, isLoading } = useQuery({
    queryKey: ["eventos", { search }],
    queryFn: () => getEventos({ search }),
    enabled: hasAccess,
  });

  const createMutation = useMutation({
    mutationFn: createEvento,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eventos"] });
      setIsModalOpen(false);
      toast.success("Evento creado exitosamente");
    },
    onError: (error: any) => {
      toast.error("Error al crear evento: " + error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const payload = {
      nombre: formData.get("nombre") as string,
      descripcion: formData.get("descripcion") as string,
      fecha: formData.get("fecha") as string,
      lugar: formData.get("lugar") as string,
      edadMinima: formData.get("edadMinima") ? Number(formData.get("edadMinima")) : undefined,
      edadMaxima: formData.get("edadMaxima") ? Number(formData.get("edadMaxima")) : undefined,
      cuposLimite: formData.get("cuposLimite") ? Number(formData.get("cuposLimite")) : undefined,
      inversion: Number(formData.get("inversion") || 0),
      moneda: (formData.get("moneda") as string) || "C$",
      estado: "activo" as const,
      direccion: formData.get("direccion") as string || undefined,
      ubicacionMaps: formData.get("ubicacionMaps") as string || undefined,
    };
    createMutation.mutate(payload);
  };

  if (!hasAccess) {
    return null;
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Eventos</h1>
            <p className="text-muted-foreground">Gestiona campamentos, retiros y actividades especiales.</p>
          </div>
          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto">
                <Plus className="mr-2 h-4 w-4" />
                Nuevo Evento
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Crear Nuevo Evento</DialogTitle>
                <DialogDescription className="sr-only">Formulario para crear un nuevo evento</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="nombre">Nombre del Evento</Label>
                  <Input
                    id="nombre"
                    name="nombre"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="descripcion">Descripción</Label>
                  <textarea
                    id="descripcion"
                    name="descripcion"
                    rows={3}
                    className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fecha">Fecha</Label>
                    <Input
                      id="fecha"
                      name="fecha"
                      type="date"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lugar">Lugar</Label>
                    <Input
                      id="lugar"
                      name="lugar"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="direccion">Dirección Física</Label>
                    <Input
                      id="direccion"
                      name="direccion"
                      placeholder="Dirección del evento"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ubicacionMaps">Enlace Google Maps</Label>
                    <Input
                      id="ubicacionMaps"
                      name="ubicacionMaps"
                      placeholder="Enlace de ubicación"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edadMinima">Edad Mín.</Label>
                    <Input
                      id="edadMinima"
                      name="edadMinima"
                      type="number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edadMaxima">Edad Máx.</Label>
                    <Input
                      id="edadMaxima"
                      name="edadMaxima"
                      type="number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cuposLimite">Cupos</Label>
                    <Input
                      id="cuposLimite"
                      name="cuposLimite"
                      type="number"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="inversion">Inversión</Label>
                    <Input
                      id="inversion"
                      name="inversion"
                      type="number"
                      step="0.01"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="moneda">Moneda</Label>
                    <select
                      id="moneda"
                      name="moneda"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="C$">C$ (Córdobas)</option>
                      <option value="$">$ (Dólares)</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} className="w-full sm:w-auto">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending} className="w-full sm:w-auto">
                    {createMutation.isPending ? "Creando..." : "Crear Evento"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar eventos..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader className="h-24 bg-muted/50" />
                <CardContent className="h-32" />
              </Card>
            ))}
          </div>
        ) : eventos?.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed text-center p-8">
            <Calendar className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-medium">No hay eventos</h3>
            <p className="text-muted-foreground">Crea tu primer evento para comenzar a gestionar inscripciones.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(Array.isArray(eventos) ? eventos : []).map((evento) => (
              <Link key={evento.id} to={`/eventos/${evento.id}`}>
                <Card className="h-full transition-shadow hover:shadow-md cursor-pointer overflow-hidden group">
                  <div className={cn(
                    "h-2 w-full",
                    evento.estado === 'activo' ? "bg-green-500" :
                    evento.estado === 'finalizado' ? "bg-blue-500" : "bg-gray-400"
                  )} />
                  <CardHeader>
                    <CardTitle className="line-clamp-1">{evento.nombre}</CardTitle>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {evento.fecha ? format(new Date(evento.fecha + 'T00:00:00'), "PPP", { locale: es }) : 'Sin fecha'}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {evento.lugar && (
                      <div className="flex items-start gap-2 text-sm">
                        <MapPin className="h-3.5 w-3.5 mt-1 text-muted-foreground shrink-0" />
                        <span className="line-clamp-2">{evento.lugar}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground capitalize">
                        {evento.estado}
                      </span>
                      <span className="text-sm font-semibold text-primary">
                        {evento.inversion > 0 ? `${evento.moneda}${evento.inversion}` : "Gratis"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
