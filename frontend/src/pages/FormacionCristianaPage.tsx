import { useLocation, useNavigate } from "react-router-dom";
import { Users, BookOpen } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { hasPermission } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

interface SubModule {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
  description: string;
}

const subModules: SubModule[] = [
  {
    path: "/formacion-cristiana/maestros",
    label: "Maestros",
    icon: Users,
    permission: "users.manage",
    description: "Listado de maestros autoregistrados",
  },
];

const colorMap: Record<string, string> = {
  Maestros: "from-purple-500 to-purple-600",
};

export default function FormacionCristianaPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const visibleSubModules = subModules.filter(
    (sm) => !sm.permission || hasPermission(sm.permission)
  );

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
                Formación Cristiana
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
                onClick={() => navigate(sm.path, { state: { from: location.pathname } })}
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
