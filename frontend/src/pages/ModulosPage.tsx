import { useLocation, useNavigate } from "react-router-dom";
import { Church, Heart, HandHeart, Users, Baby, CalendarDays, ClipboardCheck, Sparkles, Settings, FileBarChart, ShieldCheck, Radio, FolderPlus, Users2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { hasPermission } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardFooter } from "@/components/ui/card";

interface ModuleCard {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  path: string;
  color: string;
  permission?: string;
}

const modules: ModuleCard[] = [
  {
    id: "ministerio-infantil",
    title: "Ministerio Infantil",
    description: "Gestión de niños, maestros, asistencia y más",
    icon: Baby,
    path: "/ministerio-infantil",
    color: "from-blue-500 to-blue-600",
    permission: "dashboard.view",
  },
  {
    id: "servidores",
    title: "Servidores",
    description: "Administración de staff, coordinadores y voluntarios",
    icon: Users,
    path: "/servidores",
    color: "from-emerald-500 to-emerald-600",
  },
  {
    id: "ofrendas-diezmo",
    title: "Ofrendas y Diezmo",
    description: "Registro y reportes de ofrendas y diezmos",
    icon: HandHeart,
    path: "/ofrendas-diezmo",
    color: "from-amber-500 to-amber-600",
  },
];

export default function ModulosPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const visibleModules = modules.filter(
    (m) => !m.permission || hasPermission(m.permission)
  );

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
              className="group cursor-pointer border-border/50 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 overflow-hidden"
              onClick={() => navigate(mod.path, { state: { from: location.pathname } })}
            >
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
                <span className="text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  Ingresar →
                </span>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
