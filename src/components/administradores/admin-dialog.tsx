"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, KeyRound, Loader2, RefreshCw, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { crearAdministrador } from "@/app/(app)/admin/administradores/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { generarPasswordTemporal } from "@/lib/password";
import { type NuevoAdminInput, nuevoAdminSchema } from "@/modules/usuarios/schema";

type AdminDialogProps = {
  puedeCrear: boolean;
  adminsActuales: number;
};

export function AdminDialog({ puedeCrear, adminsActuales }: AdminDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [creado, setCreado] = useState<{ username: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ver, setVer] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const form = useForm<NuevoAdminInput>({
    resolver: zodResolver(nuevoAdminSchema),
    defaultValues: { nombre: "", username: "", email: "", password: "" },
  });

  const password = form.watch("password");

  function cambiarApertura(nuevo: boolean) {
    setAbierto(nuevo);
    if (nuevo) {
      form.reset({ nombre: "", username: "", email: "", password: "" });
      setCreado(null);
      setError(null);
      setVer(false);
      setCopiado(false);
    }
  }

  function generar() {
    form.setValue("password", generarPasswordTemporal(), { shouldValidate: true });
    setVer(true);
  }

  async function enviar(values: NuevoAdminInput) {
    setError(null);

    const resultado = await crearAdministrador(values);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    setCreado({ username: resultado.username ?? values.username, password: values.password });
    router.refresh();
  }

  async function copiar() {
    if (!creado) return;

    try {
      await navigator.clipboard.writeText(
        `Usuario: ${creado.username}\nContraseña temporal: ${creado.password}`,
      );
      setCopiado(true);
      toast.success("Credenciales copiadas");
    } catch {
      toast.error("No pudimos copiar; selecciona el texto a mano.");
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={cambiarApertura}>
      <DialogTrigger
        render={
          <Button
            className="h-8"
            disabled={!puedeCrear}
            title={puedeCrear ? undefined : "Ya hay 3 administradores activos"}
          />
        }
      >
        <UserPlus className="size-4" />
        Nuevo administrador
      </DialogTrigger>

      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {creado ? "Cuenta de administrador creada" : "Nuevo administrador"}
          </DialogTitle>
          <DialogDescription>
            {creado
              ? "Entrega estas credenciales a la persona. Deberá cambiar la contraseña en su primer ingreso."
              : `Los administradores tienen todos los permisos. Actualmente hay ${adminsActuales} de 3.`}
          </DialogDescription>
        </DialogHeader>

        {creado ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-secondary">
                <KeyRound className="size-3.5" />
                Credenciales temporales
              </p>
              <dl className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Usuario</dt>
                  <dd className="font-mono font-semibold">{creado.username}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Contraseña</dt>
                  <dd className="break-all font-mono font-semibold">{creado.password}</dd>
                </div>
              </dl>
            </div>

            <Button variant="outline" className="w-full" onClick={copiar}>
              {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copiado ? "Copiado" : "Copiar credenciales"}
            </Button>

            <DialogFooter>
              <Button onClick={() => setAbierto(false)}>Listo</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(enviar)} className="grid gap-3" noValidate>
            <div className="grid gap-1.5">
              <Label htmlFor="admin-nombre">Nombre completo</Label>
              <Input
                id="admin-nombre"
                autoComplete="name"
                placeholder="María Fernanda López"
                aria-invalid={Boolean(form.formState.errors.nombre)}
                {...form.register("nombre")}
              />
              {form.formState.errors.nombre && (
                <p className="text-xs text-destructive">{form.formState.errors.nombre.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="admin-usuario">Usuario</Label>
                <Input
                  id="admin-usuario"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="maria"
                  aria-invalid={Boolean(form.formState.errors.username)}
                  {...form.register("username")}
                />
                {form.formState.errors.username && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.username.message}
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="admin-correo">Correo (opcional)</Label>
                <Input
                  id="admin-correo"
                  type="email"
                  autoComplete="off"
                  placeholder="maria@correo.com"
                  aria-invalid={Boolean(form.formState.errors.email)}
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="admin-password">Contraseña temporal</Label>
              <div className="flex gap-2">
                <Input
                  id="admin-password"
                  type={ver ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Mínimo 8 caracteres"
                  aria-invalid={Boolean(form.formState.errors.password)}
                  {...form.register("password")}
                />
                <Button type="button" variant="outline" onClick={generar}>
                  <RefreshCw className="size-4" />
                  Generar
                </Button>
              </div>
              {password && (
                <button
                  type="button"
                  className="w-fit text-xs text-primary underline-offset-2 hover:underline"
                  onClick={() => setVer((valor) => !valor)}
                >
                  {ver ? "Ocultar" : "Mostrar"} contraseña
                </button>
              )}
              {form.formState.errors.password && (
                <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            <DialogFooter>
              <DialogClose render={<Button variant="outline" type="button" />}>
                Cancelar
              </DialogClose>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
                Crear administrador
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
