"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ajustarSaldoBolsillo } from "@/app/(app)/admin/banco/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCOP } from "@/lib/money";
import type { BolsilloVista } from "@/modules/banco/queries";
import { type AjusteSaldoInput, ajusteSaldoSchema } from "@/modules/banco/schema";

type AjusteSaldoDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  bolsillo: BolsilloVista;
};

export function AjusteSaldoDialog({ abierto, onOpenChange, bolsillo }: AjusteSaldoDialogProps) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<AjusteSaldoInput>({
    resolver: zodResolver(ajusteSaldoSchema),
    defaultValues: { nuevoSaldo: bolsillo.saldo, motivo: "" },
  });

  const nuevoSaldo = form.watch("nuevoSaldo");
  const diferencia = (Number.isFinite(nuevoSaldo) ? nuevoSaldo : 0) - bolsillo.saldo;

  async function enviar(values: AjusteSaldoInput) {
    setEnviando(true);
    setError(null);

    const resultado = await ajustarSaldoBolsillo(bolsillo.id, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Saldo ajustado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-md">
        <DialogHeader className="shrink-0">
          <DialogTitle>Ajustar saldo</DialogTitle>
          <DialogDescription>
            {bolsillo.nombre} · saldo actual {formatCOP(bolsillo.saldo)}. El ajuste queda como
            movimiento auditado.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="ajuste-saldo">Saldo real (COP)</Label>
              <Input
                id="ajuste-saldo"
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                className="money"
                autoFocus
                {...form.register("nuevoSaldo", { valueAsNumber: true })}
              />
              {form.formState.errors.nuevoSaldo && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.nuevoSaldo.message}
                </p>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Scale className="mt-0.5 size-3.5 shrink-0" />
              {diferencia === 0 ? (
                "El saldo no cambia."
              ) : (
                <>
                  Se registrará un {diferencia > 0 ? "ingreso" : "egreso"} de{" "}
                  {formatCOP(Math.abs(diferencia))} por ajuste.
                </>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="ajuste-motivo">Motivo del ajuste</Label>
              <Input
                id="ajuste-motivo"
                placeholder="Ej.: diferencia de conteo en efectivo"
                {...form.register("motivo")}
              />
              {form.formState.errors.motivo && (
                <p className="text-xs text-destructive">{form.formState.errors.motivo.message}</p>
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
          </div>

          <DialogFooter className="shrink-0">
            <DialogClose render={<Button variant="outline" type="button" />}>Cancelar</DialogClose>
            <Button type="submit" disabled={enviando || diferencia === 0}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              Guardar saldo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
