import type { Servicio } from "@/types";

const DIA_PREFIX: Record<string, string> = {
  domingo: "D",
  lunes: "L",
  martes: "M",
  miercoles: "M",
  jueves: "J",
  viernes: "V",
  sabado: "S",
};

/** Etiqueta corta para selector: D-08:00, M-18:30, o nombre para eventos especiales */
export function formatServicioOption(servicio: Servicio): string {
  if (servicio.tipo === "especial") {
    return servicio.nombre;
  }

  const dia = servicio.diaSemana.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const prefix = DIA_PREFIX[dia] || dia.charAt(0).toUpperCase();
  const [hourRaw, minuteRaw] = servicio.hora.split(":");
  const hour = hourRaw.padStart(2, "0");
  const minute = (minuteRaw || "00").padStart(2, "0");
  return `${prefix}-${hour}:${minute}`;
}

export function getServicioNombre(servicio: Servicio): string {
  return servicio.nombre;
}
