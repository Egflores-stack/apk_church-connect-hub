import { useNavigate } from "react-router-dom";
import { Baby, FolderPlus, Users, Users2, ClipboardCheck, CalendarDays, Sparkles, Radio, FileBarChart, ShieldCheck, Settings, ArrowLeft } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { hasPermission } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface SubModule {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
  description: string;
}

const subModules: SubModule[] = [
  { path: "/ingreso-datos", label: "Ingreso de Datos", icon: FolderPlus, permission: "ninos.manage", description: "Registro de niños y datos generales" },
  { path: "/maestros", label: "Maestros", icon: Users, permission: "maestros.manage", description: "Gestión de maestros del ministerio" },
  { path: "/staff", label: "Staff", icon: Users2, permission: "maestros.manage", description: "Administración del personal" },
  { path: "/ninos", label: "Niños", icon: Baby, permission: "ninos.manage", description: "Listado y gestión de niños" },
  { path: "/asistencia", label: "Asistencia", icon: ClipboardCheck, permission: "attendance.manage", description: "Control de asistencia por aula" },
  { path: "/eventos", label: "Eventos", icon: CalendarDays, permission: "eventos.manage", description: "Agenda y administración de eventos" },
  { path: "/asistente-ia", label: "Asistente IA", icon: Sparkles, permission: "users.manage", description: "Predicciones y análisis inteligente" },
  { path: "/walkie-talkie", label: "Chat por Aula", icon: Radio, permission: "chats.view", description: "Comunicación en tiempo real" },
  { path: "/reportes", label: "Reportes", icon: FileBarChart, permission: "reports.view", description: "Reportes y estadísticas" },
  { path: "/usuarios", label: "Usuarios", icon: ShieldCheck, permission: "users.manage", description: "Gestión de usuarios del sistema" },
  { path: "/coordinadores", label: "Coordinadores", icon: ShieldCheck, permission: "settings.manage", description: "Gestión de coordinadores" },
  { path: "/parametrizacion", label: "Configuración", icon: Settings, permission: "settings.manage", description: "Ajustes y parametrización" },
];

const colorMap: Record<string, string> = {
  "Ingreso de Datos": "from-violet-500 to-violet-600",
  Maestros: "from-blue-500 to-blue-600",
  Staff: "from-cyan-500 to-cyan-600",
  Niños: "from-emerald-500 to-emerald-600",
  Asistencia: "from-amber-500 to-amber-600",
  Eventos: "from-rose-500 to-rose-600",
  "Asistente IA": "from-purple-500 to-purple-600",
  "Chat por Aula": "from-pink-500 to-pink-600",
  Reportes: "from-indigo-500 to-indigo-600",
  Usuarios: "from-slate-600 to-slate-700",
  Coordinadores: "from-teal-500 to-teal-600",
  Configuración: "from-gray-500 to-gray-600",
};

export default function MinisterioInfantilPage() {
  const navigate = useNavigate();

  const visibleSubModules = subModules.filter(
    (sm) => !sm.permission || hasPermission(sm.permission)
  );

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="gap-2 text-muted-foreground">
            <ArrowLeft className="h-4 w-4" />
            Volver a Módulos
          </Button>
        </div>

        <div className="mb-8 animate-fade-in">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-sm">
              <Baby className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold font-display text-foreground">
                Ministerio Infantil
              </h1>
              <p className="text-muted-foreground mt-1">
                Selecciona una opción para gestionar
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleSubModules.map((sm) => {
            const gradient = colorMap[sm.label] || "from-primary to-primary/70";
            return (
              <Card
                key={sm.path}
                className="group cursor-pointer border-border/50 hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 overflow-hidden"
                onClick={() => navigate(sm.path)}
              >
                <div className={cn("h-1.5 w-full bg-gradient-to-r", gradient)} />
                <CardContent className="p-5">
                  <div className={cn(
                    "mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br shadow-sm",
                    gradient
                  )}>
                    <sm.icon className="h-5 w-5 text-white" />
                  </div>
                  <h3 className="font-bold font-display text-foreground text-sm mb-1">
                    {sm.label}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {sm.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
}
