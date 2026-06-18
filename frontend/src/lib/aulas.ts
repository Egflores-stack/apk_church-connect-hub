import type { Maestro, User } from "@/types";

export const AULAS = ["4-6", "7-9", "10-12"];
export const TURNOS = ["manana", "tarde"] as const;

export function canAccessAllAulas(user: User | null) {
  return user?.role === "admin" || user?.role === "supervisor";
}

export function getAssignedMaestro(user: User | null, maestros: Maestro[]) {
  if (!user?.email) {
    return null;
  }

  return maestros.find((maestro) => maestro.email?.toLowerCase() === user.email.toLowerCase()) ?? null;
}

export function getAllowedAula(user: User | null, maestros: Maestro[]) {
  if (canAccessAllAulas(user)) {
    return null;
  }

  return getAssignedMaestro(user, maestros)?.grupo ?? null;
}

export function getAllowedTurno(user: User | null, maestros: Maestro[]) {
  if (canAccessAllAulas(user)) {
    return null;
  }

  return getAssignedMaestro(user, maestros)?.turno ?? null;
}
