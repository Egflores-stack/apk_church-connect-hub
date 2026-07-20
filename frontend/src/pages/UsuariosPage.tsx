import { useEffect, useState } from "react";
import { KeyRound, Save, ShieldCheck, Trash2, UserPlus, Settings2, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { createUser, deleteUser, getMaestros, getRolePermissions, getUsers, updateUser, updateRolePermissions } from "@/lib/api";
import { getAuthUser, hasPermission, getDefaultRoute } from "@/lib/auth";
import type { Estado, RolePermission, User, Maestro } from "@/types";
import { useNavigate } from "react-router-dom";

const formBase = {
  nombre: "",
  email: "",
  password: "",
  fechaCumpleanos: "",
  role: "digitador",
  estado: "activo" as Estado,
  maestroId: null as number | null,
};

const ALL_AVAILABLE_PERMISSIONS = [
  "dashboard.view",
  "data.entry",
  "attendance.view",
  "attendance.manage",
  "maestros.view",
  "maestros.manage",
  "staff.view",
  "ninos.view",
  "ninos.manage",
  "eventos.manage",
  "reports.view",
  "reports.export",
  "settings.manage",
  "users.manage",
  "chats.view",
  "chats.send_message",
  "chats.manage_participants",
];

export default function UsuariosPage() {
  const navigate = useNavigate();
  const hasAccess = hasPermission("users.manage");

  useEffect(() => {
    if (!hasAccess) {
      navigate(getDefaultRoute(), { replace: true });
    }
  }, [hasAccess, navigate]);

  const currentUser = getAuthUser();
  const [users, setUsers] = useState<User[]>([]);
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [maestros, setMaestros] = useState<Maestro[]>([]);
  const [form, setForm] = useState(formBase);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [permDialogOpen, setPermDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RolePermission | null>(null);

  useEffect(() => {
    if (!hasAccess) return;
    async function loadInitialData() {
      try {
        const [usersData, permissionsData, maestrosData] = await Promise.all([
          getUsers(),
          getRolePermissions(),
          getMaestros({ estado: 'activo' })
        ]);
        setUsers(usersData);
        setPermissions(permissionsData);
        setMaestros(maestrosData);
        if (permissionsData[0] && !formBase.role) {
          setForm((current) => ({ ...current, role: permissionsData[0].role }));
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo cargar el modulo de usuarios.");
      }
    }

    void loadInitialData();
  }, []);

  function startEdit(user: User) {
    setEditingId(user.id);
    setForm({
      nombre: user.nombre,
      email: user.email,
      password: "",
      fechaCumpleanos: user.fechaCumpleanos || "",
      role: user.role,
      estado: (user.estado || "activo") as Estado,
      maestroId: user.maestroId || null,
    });
    setDialogOpen(true);
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      ...formBase,
      role: permissions[0]?.role || formBase.role,
    });
    setDialogOpen(false);
  }

  async function handleSubmit() {
    try {
      if (editingId) {
        const updated = await updateUser(editingId, form);
        setUsers((current) => current.map((user) => (user.id === editingId ? updated : user)));
        toast.success("Usuario actualizado.");
      } else {
        if (!form.password.trim()) {
          toast.error("La contrasena es obligatoria para nuevos usuarios.");
          return;
        }

        const created = await createUser(form);
        setUsers((current) => [...current, created]);
        toast.success("Usuario creado correctamente.");
      }

      resetForm();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el usuario.");
    }
  }

  async function handleUpdatePermissions() {
    if (!editingRole) return;
    try {
      await updateRolePermissions(editingRole.role, editingRole.permissions);
      const updatedPermissions = await getRolePermissions();
      setPermissions(updatedPermissions);
      setPermDialogOpen(false);
      toast.success("Permisos actualizados correctamente.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron actualizar los permisos.");
    }
  }

  function togglePermission(permission: string) {
    if (!editingRole) return;
    const current = editingRole.permissions;
    const updated = current.includes(permission)
      ? current.filter((p) => p !== permission)
      : [...current, permission];
    setEditingRole({ ...editingRole, permissions: updated });
  }

  async function handleDelete(userId: number) {
    try {
      await deleteUser(userId);
      setUsers((current) => (Array.isArray(current) ? current : []).filter((user) => user.id !== userId));
      if (editingId === userId) {
        resetForm();
      }
      toast.success("Usuario eliminado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el usuario.");
    }
  }

  if (!hasAccess) {
    return null;
  }

  const usersList = Array.isArray(users) ? users : [];
  const permissionsList = Array.isArray(permissions) ? permissions : [];

  return (
    <AppLayout>
      <PageHeader
        title="Usuarios y Permisos"
        description="Administra cuentas del sistema y revisa el alcance de cada rol"
        actions={
          <Button onClick={() => setDialogOpen(true)} className="gap-2">
            <UserPlus className="h-4 w-4" /> Nuevo Usuario
          </Button>
        }
      />

      <Dialog open={permDialogOpen} onOpenChange={setPermDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Gestionar permisos: <span className="capitalize">{editingRole?.role}</span>
            </DialogTitle>
            <DialogDescription className="sr-only">Detalles del usuario seleccionado</DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-4 md:grid-cols-2">
            <div className="space-y-3">
              <Label className="text-primary flex items-center gap-2">
                Permisos activos
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px]">{editingRole?.permissions.length}</span>
              </Label>
              <div className="rounded-xl border border-border/50 bg-muted/30 p-2 min-h-[300px] max-h-[400px] overflow-y-auto space-y-1">
                {editingRole?.permissions.map((p) => (
                  <div key={p} className="flex items-center justify-between rounded-lg bg-card p-2.5 text-xs shadow-sm border border-border/30">
                    <span className="font-medium">{p}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => togglePermission(p)}>
                      <ArrowLeftRight className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                {editingRole?.permissions.length === 0 && (
                  <p className="text-center text-muted-foreground text-xs py-10">No tiene permisos activos</p>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-muted-foreground flex items-center gap-2">
                Permisos disponibles
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px]">
                  {ALL_AVAILABLE_PERMISSIONS.filter(p => !editingRole?.permissions.includes(p)).length}
                </span>
              </Label>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-2 min-h-[300px] max-h-[400px] overflow-y-auto space-y-1">
                {ALL_AVAILABLE_PERMISSIONS.filter(p => !editingRole?.permissions.includes(p)).map((p) => (
                  <div key={p} className="flex items-center justify-between rounded-lg bg-card/50 p-2.5 text-xs border border-dashed border-border">
                    <span className="text-muted-foreground">{p}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-primary" onClick={() => togglePermission(p)}>
                      <ArrowLeftRight className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setPermDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUpdatePermissions} className="gap-2">
              <Save className="h-4 w-4" /> Guardar cambios
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={(open) => {
        if (!open) resetForm();
      }}>
        <DialogContent className="sm:max-w-md" key={editingId ? `edit-${editingId}` : "new"}>
          <DialogHeader>
            <DialogTitle className="font-display">{editingId ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
            <DialogDescription className="sr-only">{editingId ? "Formulario para editar los datos del usuario" : "Formulario para crear un nuevo usuario"}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Nombre</Label>
              <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Correo</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{editingId ? "Nueva contraseña opcional" : "Contraseña"}</Label>
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Fecha de cumpleaños</Label>
              <Input type="date" value={form.fechaCumpleanos} onChange={(e) => setForm({ ...form, fechaCumpleanos: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Rol</Label>
              <Select value={form.role} onValueChange={(value) => setForm({ ...form, role: value })}>
                <SelectTrigger><SelectValue placeholder="Seleccionar rol" /></SelectTrigger>
                <SelectContent>
                  {permissionsList
                    .filter((item) => !(currentUser?.role === "supervisor" && item.role === "admin"))
                    .map((item) => (
                      <SelectItem key={item.role} value={item.role}>{item.role}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Estado</Label>
              <Select value={form.estado} onValueChange={(value) => setForm({ ...form, estado: value as Estado })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="activo">Activo</SelectItem>
                  <SelectItem value="inactivo">Inactivo</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.role === 'maestro' && (
              <div className="space-y-2">
                <Label>Maestro asociado</Label>
                <Select
                  value={form.maestroId ? String(form.maestroId) : "ninguno"}
                  onValueChange={(value) => setForm({ ...form, maestroId: value === "ninguno" ? null : Number(value) })}
                >
                  <SelectTrigger><SelectValue placeholder="Seleccionar maestro" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ninguno">Ninguno</SelectItem>
                    {maestros.map((m) => (
                      <SelectItem key={m.id} value={String(m.id)}>{m.nombre} ({m.grupo})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3 items-center">
            <Button variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} className="gap-2">
              <Save className="h-4 w-4" /> {editingId ? "Actualizar" : "Guardar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.5fr]">
        <div className="space-y-6">
          <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground">Permisos por rol</h3>
            </div>
            <div className="space-y-4">
              {permissionsList.map((item) => (
                <div key={item.role} className="rounded-lg border border-border/50 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-foreground capitalize">{item.role}</p>
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{item.accessLevel}</span>
                    </div>
                    {currentUser?.role === 'admin' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => {
                          setEditingRole(item);
                          setPermDialogOpen(true);
                        }}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        Editar permisos
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(item.permissions) ? item.permissions : []).map((permission) => (
                      <span key={permission} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                        {permission}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 bg-card p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Usuarios registrados</h3>
          </div>

          <div className="space-y-3">
            {usersList.map((user) => (
              <div key={user.id} className="flex items-center justify-between rounded-lg border border-border/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{user.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {user.email} - Rol {user.role} - {user.estado || "activo"}
                  </p>
                </div>
                <div className="flex gap-2">
                  {!(currentUser?.role === "supervisor" && user.role === "admin") && (
                    <Button variant="outline" size="sm" onClick={() => startEdit(user)}>
                      Editar
                    </Button>
                  )}
                  {currentUser?.role !== "supervisor" && (
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(user.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {usersList.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">Todavia no hay usuarios creados.</p>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
