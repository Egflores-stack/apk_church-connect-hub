import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getUpcomingBirthdays } from "@/lib/api";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { UpcomingBirthday } from "@/types";

function formatBirthdayShort(dateStr?: string) {
  if (!dateStr) return "Fecha no disponible";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length < 3) return dateStr;
  const months = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const day = Number(parts[2]);
  const monthIndex = Number(parts[1]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return dateStr;
  return `${day} de ${months[monthIndex]}`;
}

export function BirthdayBell() {
  const { user } = useAuth();
  const [birthdays, setBirthdays] = useState<UpcomingBirthday[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Load birthdays
  const loadBirthdays = async () => {
    try {
      setLoading(true);
      // We are fetching the upcoming birthdays for the next 30 days
      const data = await getUpcomingBirthdays(30);
      setBirthdays(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading upcoming birthdays for bell:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadBirthdays();
    }
  }, [user]);

  // Handle manual/re-fetch when popover opens
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      loadBirthdays();
    }
  };

  const isMaestro = user?.role === "maestro";
  const notificationCount = birthdays.length;

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative h-10 w-10 rounded-full border border-border bg-card shadow-sm hover:bg-muted"
          aria-label="Notificaciones de cumpleaños"
        >
          <Bell className="h-5 w-5 text-foreground" />
          {notificationCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-background">
              {notificationCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 sm:w-96 rounded-2xl shadow-lg border border-border/60 bg-popover overflow-hidden">
        <div className="flex flex-col">
          {/* Header */}
          <div className="border-b border-border/50 px-4 py-3 bg-muted/40">
            <h3 className="text-md font-bold font-display text-foreground">
              {isMaestro ? "Cumpleaños de tu Aula" : "Cumpleaños Próximos"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isMaestro
                ? "Cumpleaños de los niños de tu aula asignada para los próximos 30 días"
                : "Cumpleaños en el ministerio para los próximos 30 días"}
            </p>
          </div>

          {/* List */}
          <ScrollArea className="h-72 max-h-72">
            <div className="p-2 space-y-1">
              {loading && birthdays.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Cargando cumpleaños...
                </div>
              ) : birthdays.length > 0 ? (
                birthdays.map((b) => (
                  <div
                    key={`${b.entityType}-${b.entityId}`}
                    className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 bg-white shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-500 font-bold text-xs font-display border border-rose-100">
                        {b.nombre.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate font-display">
                          {b.nombre}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {b.entityType === "staff"
                            ? `${b.cargo || "Staff"} • `
                            : b.grupo
                              ? `Aula ${b.grupo} • `
                              : ""}
                          {formatBirthdayShort(b.fechaCumpleanos)}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 pl-2">
                      {b.daysUntil === 0 ? (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full select-none shadow-sm animate-pulse">
                          ¡Hoy! 🎂
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full select-none shadow-sm">
                          En {b.daysUntil} d
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-12 text-center text-sm text-muted-foreground px-4 leading-relaxed">
                  {isMaestro ? (
                    <>No hay cumpleaños próximos en tu aula 🎉</>
                  ) : (
                    <>No hay cumpleaños próximos 🎉</>
                  )}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </PopoverContent>
    </Popover>
  );
}
