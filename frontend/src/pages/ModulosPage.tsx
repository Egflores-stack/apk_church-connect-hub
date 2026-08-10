import { useLocation, useNavigate } from "react-router-dom";
import { Baby, HandHeart, Users, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { hasPermission } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ModuleCard {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  path: string;
  color: string;
  permission?: string;
  disabled?: boolean;
}

const modules: ModuleCard[] = [
  {
    id: "ministerio-infantil",
    title: "Ministerio Infantil",
    description: "Gestión de niños, maestros, asistencia y más",
    icon: Baby,
    path: "/ministerio-infantil",
    color: "from-blue-500 to-blue-600",
    permission: "ninos.manage",
  },
  {
    id: "formacion-cristiana",
    title: "Formación Cristiana",
    description: "Gestión de miembros y formación de maestros",
    icon: BookOpen,
    path: "/formacion-cristiana",
    color: "from-purple-500 to-purple-600",
    permission: "users.manage",
  },
  {
    id: "servidores",
    title: "Servidores",
    description: "Administración de staff, coordinadores y voluntarios",
    icon: Users,
    path: "/servidores",
    color: "from-emerald-500 to-emerald-600",
    disabled: true,
  },
  {
    id: "ofrendas-diezmo",
    title: "Ofrendas y Diezmo",
    description: "Registro y reportes de ofrendas y diezmos",
    icon: HandHeart,
    path: "/ofrendas-diezmo",
    color: "from-amber-500 to-amber-600",
    disabled: true,
  },
];

export default function ModulosPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const visibleModules = modules.filter(
    (m) => m.disabled || !m.permission || hasPermission(m.permission)
  );

  function handleCardClick(mod: ModuleCard) {
    if (mod.disabled) {
      toast("Este módulo estará disponible próximamente");
      return;
    }
    navigate(mod.path, { state: { from: location.pathname } });
  }

  return (
    <AppLayout>
      <div className="max-w-5xl mx-auto">
        <div className="mb-8 text-center animate-fade-in">
          <h1 className="text-3xl md:text-4xl font-bold font-display text-foreground">
            Módulos del Sistema
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Selecciona un módulo para comenzar
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleModules.map((mod) => (
            <Card
              key={mod.id}
              className={cn(
                "border-border/50 overflow-hidden relative",
                mod.disabled
                  ? "opacity-50 cursor-not-allowed"
                  : "group cursor-pointer hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
              )}
              onClick={() => handleCardClick(mod)}
            >
              {mod.disabled && (
                <Badge
                  variant="secondary"
                  className="absolute top-3 right-3 z-10 bg-muted-foreground/20 text-muted-foreground text-[10px] px-2 py-0.5"
                >
                  Próximamente
                </Badge>
              )}
              <div className={cn("h-2 w-full bg-gradient-to-r", mod.color)} />
              <CardContent className="p-6">
                <div className={cn(
                  "mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-gradient-to-br shadow-sm",
                  mod.color
                )}>
                  <mod.icon className="h-7 w-7 text-white" />
                </div>
                <h3 className="text-xl font-bold font-display text-foreground mb-2">
                  {mod.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {mod.description}
                </p>
              </CardContent>
              <CardFooter className="px-6 pb-4 pt-0">
                {!mod.disabled && (
                  <span className="text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                    Ingresar →
                  </span>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
