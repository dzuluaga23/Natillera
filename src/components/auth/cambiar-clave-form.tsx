"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { marcarClaveCambiada } from "@/app/cambiar-clave/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

const claveSchema = z
  .object({
    actual: z.string().min(1, "Escribe tu contraseña temporal."),
    nueva: z
      .string()
      .min(8, "La nueva contraseña debe tener al menos 8 caracteres.")
      .max(72, "La nueva contraseña es demasiado larga."),
    confirmar: z.string().min(1, "Confirma la nueva contraseña."),
  })
  .refine((datos) => datos.nueva === datos.confirmar, {
    path: ["confirmar"],
    message: "Las contraseñas no coinciden.",
  })
  .refine((datos) => datos.nueva !== datos.actual, {
    path: ["nueva"],
    message: "La nueva contraseña debe ser diferente a la temporal.",
  });

type ClaveValues = z.infer<typeof claveSchema>;

type CambiarClaveFormProps = {
  nombre: string;
  destino: string;
};

export function CambiarClaveForm({ nombre, destino }: CambiarClaveFormProps) {
  const [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);

  const form = useForm<ClaveValues>({
    resolver: zodResolver(claveSchema),
    defaultValues: { actual: "", nueva: "", confirmar: "" },
  });

  async function enviar(values: ClaveValues) {
    setEnviando(true);
    setError(null);

    const { error: errorAuth } = await authClient.changePassword({
      currentPassword: values.actual,
      newPassword: values.nueva,
      revokeOtherSessions: true,
    });

    if (errorAuth) {
      setError(
        errorAuth.status === 400
          ? "La contraseña temporal no es correcta."
          : (errorAuth.message ?? "No pudimos cambiar la contraseña."),
      );
      setEnviando(false);
      return;
    }

    const resultado = await marcarClaveCambiada();

    if (!resultado.ok) {
      setError(resultado.error);
      setEnviando(false);
      return;
    }

    toast.success("Contraseña actualizada");
    window.location.assign(destino);
  }

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl bg-card p-6 ring-1 ring-border sm:p-8">
        <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <KeyRound className="size-5" />
        </div>
        <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight">
          Cambia tu contraseña
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hola, {nombre}. Tu cuenta se creó con una contraseña temporal. Elige una nueva para
          continuar.
        </p>

        <form
          method="post"
          onSubmit={form.handleSubmit(enviar)}
          className="mt-6 space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="actual">Contraseña temporal actual</Label>
            <div className="relative">
              <Input
                id="actual"
                type={ver ? "text" : "password"}
                autoComplete="current-password"
                className="h-11 pr-11"
                aria-invalid={Boolean(form.formState.errors.actual)}
                {...form.register("actual")}
              />
              <button
                type="button"
                onClick={() => setVer((valor) => !valor)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label={ver ? "Ocultar contraseñas" : "Mostrar contraseñas"}
              >
                {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {form.formState.errors.actual && (
              <p className="text-xs text-destructive">{form.formState.errors.actual.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nueva">Nueva contraseña</Label>
            <Input
              id="nueva"
              type={ver ? "text" : "password"}
              autoComplete="new-password"
              className="h-11"
              aria-invalid={Boolean(form.formState.errors.nueva)}
              {...form.register("nueva")}
            />
            <p className="text-xs text-muted-foreground">
              Mínimo 8 caracteres. Usa algo que puedas recordar y no compartas.
            </p>
            {form.formState.errors.nueva && (
              <p className="text-xs text-destructive">{form.formState.errors.nueva.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmar">Confirmar nueva contraseña</Label>
            <Input
              id="confirmar"
              type={ver ? "text" : "password"}
              autoComplete="new-password"
              className="h-11"
              aria-invalid={Boolean(form.formState.errors.confirmar)}
              {...form.register("confirmar")}
            />
            {form.formState.errors.confirmar && (
              <p className="text-xs text-destructive">{form.formState.errors.confirmar.message}</p>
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

          <Button
            type="submit"
            size="lg"
            className="h-11 w-full text-base"
            disabled={!montado || enviando}
          >
            {enviando ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            {enviando ? "Guardando…" : "Guardar y continuar"}
          </Button>
        </form>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Después de este paso entrarás directamente a tu panel.
      </p>
    </div>
  );
}
