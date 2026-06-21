export const GRUPO_TRABAJO_OPTIONS = [
  { value: "grupo-a", label: "Grupo A" },
  { value: "grupo-b", label: "Grupo B" },
  { value: "grupo-c", label: "Grupo C" },
  { value: "grupo-d", label: "Grupo D" },
] as const;

export function formatGrupoTrabajo(value?: string | null): string {
  const match = GRUPO_TRABAJO_OPTIONS.find((option) => option.value === value);
  return match?.label ?? value ?? "—";
}
