import { useNavigate } from "react-router-dom";
import { Users, Users2, ShieldCheck, ArrowLeft } from "lucide-react";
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
  { path: "/staff", label: "Staff", icon: Users2, permission: "maestros.manage", description: "Administración del personal" },
  { path: "/coordinadores", label: "Coordinadores", icon: ShieldCheck, permission: "settings.manage", description: "Gestión de coordinadores" },
];

const colorMap: Record<string, string> = {
  Staff: "from-cyan-500 to-cyan-600",
  Coordinadores: "from-teal-500 to-teal-600",
};

export default function ServidoresPage() {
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
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-sm">
              <Users className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold font-display text-foreground">
                Servidores
              </h1>
              <p className="text-muted-foreground mt-1">
                Administración del equipo de servicio
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
