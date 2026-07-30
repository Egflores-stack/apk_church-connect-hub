import { useState, useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";

interface MiembroFormacion {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  fecha_nacimiento: string;
  fecha_registro: string;
  estado: string;
}

export default function FormacionMaestrosPage() {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [miembros, setMiembros] = useState<MiembroFormacion[]>([]);

  useEffect(() => {
    async function loadMiembros() {
      try {
        const response = await fetch("/api/miembros-formacion", {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        if (!response.ok) {
          throw new Error("No se pudo obtener el listado de miembros");
        }
        const data = await response.json();
        setMiembros(data);
      } catch (err: any) {
        toast.error(err.message || "Error al cargar miembros");
      } finally {
        setLoading(false);
      }
    }
    if (token) {
      loadMiembros();
    }
  }, [token]);

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        <div className="mb-8 animate-fade-in">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 shadow-sm">
              <BookOpen className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold font-display text-foreground">
                Maestros - Formación Cristiana
              </h1>
              <p className="text-muted-foreground mt-1">
                Listado de maestros autoregistrados en el programa de Formación Cristiana
              </p>
            </div>
          </div>
        </div>

        <Card className="border-border/50">
          <CardContent className="p-0">
            {loading ? (
              <div className="p-8 text-center text-muted-foreground">Cargando...</div>
            ) : miembros.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                No hay maestros registrados actualmente.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre Completo</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Fecha de Nacimiento</TableHead>
                      <TableHead>Fecha de Registro</TableHead>
                      <TableHead className="text-right">Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {miembros.map((miembro) => (
                      <TableRow key={miembro.id}>
                        <TableCell className="font-medium">{miembro.nombre}</TableCell>
                        <TableCell>{miembro.telefono}</TableCell>
                        <TableCell>{miembro.email || "-"}</TableCell>
                        <TableCell>
                          {new Date(miembro.fecha_nacimiento).toLocaleDateString("es-ES", {
                            timeZone: "UTC",
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit"
                          })}
                        </TableCell>
                        <TableCell>
                          {new Date(miembro.fecha_registro).toLocaleDateString("es-ES", {
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit"
                          })}
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                            {miembro.estado}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
