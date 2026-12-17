"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HandCoins, Info, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { actualizarPrestamo, crearPrestamo } from "@/app/(app)/admin/prestamos/actions";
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
import { fechaHoyBogota } from "@/lib/fecha";
import { formatCOP } from "@/lib/money";
import { calcularInteresSugerido } from "@/modules/prestamos/domain/prestamo";
import type { PrestamoVista, SocioPrestamo } from "@/modules/prestamos/queries";
import { type PrestamoInput, prestamoSchema } from "@/modules/prestamos/schema";

type PrestamoDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  socios: SocioPrestamo[];
  prestamo?: PrestamoVista | null;
};

function valoresIniciales(prestamo: PrestamoVista | null | undefined): PrestamoInput {
  return {
    socioId: prestamo?.socioId ?? "",
    monto: prestamo?.monto ?? 500_000,
    tasaMensual: prestamo?.tasaMensual ?? 5,
    fechaDesembolso: prestamo?.fechaDesembolso ?? fechaHoyBogota(),
    nota: prestamo?.nota ?? "",
  };
}

export function PrestamoDialog({
  abierto,
  onOpenChange,
  periodoId,
  socios,
  prestamo,
}: PrestamoDialogProps) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tienePagos = Boolean(prestamo && prestamo.pagos.length > 0);

  const form = useForm<PrestamoInput>({
    resolver: zodResolver(prestamoSchema),
    defaultValues: valoresIniciales(prestamo),
  });

  const monto = form.watch("monto");
  const tasa = form.watch("tasaMensual");

  useEffect(() => {
    if (prestamo) return;
    const primero = socios.find((socio) => socio.estado === "activo");
    if (primero) form.setValue("socioId", primero.socioId);
  }, [prestamo, socios, form]);

  async function enviar(values: PrestamoInput) {
    setEnviando(true);
    setError(null);

    const resultado = prestamo
      ? await actualizarPrestamo(prestamo.id, values)
      : await crearPrestamo(periodoId, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(prestamo ? "Préstamo actualizado" : "Préstamo registrado");
    onOpenChange(false);
    router.refresh();
  }

  const interesSugerido = calcularInteresSugerido(
    Number.isFinite(monto) ? monto : 0,
    Number.isFinite(tasa) ? tasa : 0,
  );

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle>{prestamo ? "Editar préstamo" : "Nuevo préstamo"}</DialogTitle>
          <DialogDescription>
            {prestamo
              ? "Ajusta la tasa, la fecha o la nota. El capital original solo se cambia si aún no hay abonos."
              : "Registra el dinero que la natillera le presta a un socio. Los intereses son ganancia común."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="prestamo-socio">Socio</Label>
              <select
                id="prestamo-socio"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                {...form.register("socioId")}
              >
                <option value="">Selecciona un socio</option>
                {socios.map((socio) => (
                  <option key={socio.socioId} value={socio.socioId}>
                    {socio.numeroPolla} · {socio.nombre}
                    {socio.estado === "retirado" ? " (retirado)" : ""}
                  </option>
                ))}
              </select>
              {form.formState.errors.socioId && (
                <p className="text-xs text-destructive">{form.formState.errors.socioId.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="prestamo-monto">Capital prestado (COP)</Label>
                <Input
                  id="prestamo-monto"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  disabled={tienePagos}
                  {...form.register("monto", { valueAsNumber: true })}
                />
                {form.formState.errors.monto && (
                  <p className="text-xs text-destructive">{form.formState.errors.monto.message}</p>
                )}
                {tienePagos && (
                  <p className="text-[11px] text-muted-foreground">
                    Ya tiene abonos. Elimínalos para cambiar el capital.
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="prestamo-tasa">Tasa mensual (%)</Label>
                <Input
                  id="prestamo-tasa"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  {...form.register("tasaMensual", { valueAsNumber: true })}
                />
                {form.formState.errors.tasaMensual && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.tasaMensual.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="prestamo-fecha">Fecha de desembolso</Label>
              <Input id="prestamo-fecha" type="date" {...form.register("fechaDesembolso")} />
              {form.formState.errors.fechaDesembolso && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.fechaDesembolso.message}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="prestamo-nota">Observaciones (opcional)</Label>
              <Input
                id="prestamo-nota"
                placeholder="Ej.: préstamo para arreglo de vivienda"
                {...form.register("nota")}
              />
              {form.formState.errors.nota && (
                <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <HandCoins className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Interés del primer mes: <strong>{formatCOP(interesSugerido)}</strong>. Se calcula
                sobre el saldo de capital y puedes sobrescribirlo al registrar cada abono.
              </span>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              El préstamo no mueve el banco automáticamente: registra la salida y los abonos en
              Banco para conciliar el dinero real.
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
            <Button type="submit" disabled={enviando}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              {prestamo ? "Guardar cambios" : "Registrar préstamo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
