"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { restablecerPassword } from "@/app/(app)/admin/administradores/actions";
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
import { type NuevaPasswordInput, nuevaPasswordSchema } from "@/modules/usuarios/schema";

type ResetPasswordDialogProps = {
  usuarioId: string;
  nombre: string;
  username: string;
};

export function ResetPasswordDialog({ usuarioId, nombre, username }: ResetPasswordDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [temporal, setTemporal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ver, setVer] = useState(true);
  const [copiado, setCopiado] = useState(false);

  const form = useForm<NuevaPasswordInput>({
    resolver: zodResolver(nuevaPasswordSchema),
    defaultValues: { password: "" },
  });

  function cambiarApertura(nuevo: boolean) {
    setAbierto(nuevo);

    if (nuevo) {
      form.reset({ password: generarPasswordTemporal() });
      setTemporal(null);
      setError(null);
      setVer(true);
      setCopiado(false);
    }
  }

  function generar() {
    form.setValue("password", generarPasswordTemporal(), { shouldValidate: true });
    setVer(true);
  }

  async function enviar(values: NuevaPasswordInput) {
    setError(null);

    const resultado = await restablecerPassword(usuarioId, values);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    setTemporal(values.password);
    router.refresh();
  }

  async function copiar() {
    if (!temporal) return;

    try {
      await navigator.clipboard.writeText(`Usuario: ${username}\nContraseña temporal: ${temporal}`);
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
          <Button variant="ghost" size="icon-sm" aria-label={`Cambiar contraseña de ${nombre}`} />
        }
      >
        <KeyRound className="size-4" />
      </DialogTrigger>

      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {temporal ? "Contraseña restablecida" : "Restablecer contraseña"}
          </DialogTitle>
          <DialogDescription>
            {temporal
              ? "Entrega esta contraseña temporal. La cuenta deberá cambiarla en su próximo ingreso."
              : `Se cerrarán las sesiones abiertas de ${nombre} y deberá usar una contraseña temporal.`}
          </DialogDescription>
        </DialogHeader>

        {temporal ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-secondary">
                <KeyRound className="size-3.5" />
                Credenciales temporales
              </p>
              <dl className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Usuario</dt>
                  <dd className="font-mono font-semibold">{username}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Contraseña</dt>
                  <dd className="break-all font-mono font-semibold">{temporal}</dd>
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
              <Label htmlFor={`reset-password-${usuarioId}`}>Contraseña temporal</Label>
              <div className="flex gap-2">
                <Input
                  id={`reset-password-${usuarioId}`}
                  type={ver ? "text" : "password"}
                  autoComplete="new-password"
                  aria-invalid={Boolean(form.formState.errors.password)}
                  {...form.register("password")}
                />
                <Button type="button" variant="outline" onClick={generar}>
                  <RefreshCw className="size-4" />
                  Generar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Mínimo 8 caracteres. Se mostrará una sola vez para que la entregues.
              </p>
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
                Restablecer contraseña
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
