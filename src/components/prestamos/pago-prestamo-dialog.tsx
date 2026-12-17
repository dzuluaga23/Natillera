"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { eliminarPagoPrestamo, registrarPagoPrestamo } from "@/app/(app)/admin/prestamos/actions";
import { Badge } from "@/components/ui/badge";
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
import { formatFechaCorta } from "@/lib/periods";
import type { PrestamoVista } from "@/modules/prestamos/queries";
import { type PagoPrestamoInput, pagoPrestamoSchema } from "@/modules/prestamos/schema";

type PagoPrestamoDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  prestamo: PrestamoVista;
  editable: boolean;
};

function valoresIniciales(prestamo: PrestamoVista): PagoPrestamoInput {
  return {
    fecha: fechaHoyBogota(),
    interes: prestamo.interesSugerido,
    capital: 0,
    nota: "",
  };
}

export function PagoPrestamoDialog({
  abierto,
  onOpenChange,
  prestamo,
  editable,
}: PagoPrestamoDialogProps) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<PagoPrestamoInput>({
    resolver: zodResolver(pagoPrestamoSchema),
    defaultValues: valoresIniciales(prestamo),
  });

  useEffect(() => {
    if (!abierto) return;
    form.reset(valoresIniciales(prestamo));
    setError(null);
    setEliminandoId(null);
  }, [abierto, prestamo, form]);

  async function enviar(values: PagoPrestamoInput) {
    setEnviando(true);
    setError(null);

    const resultado = await registrarPagoPrestamo(prestamo.id, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Abono registrado");
    form.reset(valoresIniciales(prestamo));
    router.refresh();
  }

  async function borrar(pagoId: string) {
    setEnviando(true);
    setError(null);
    const resultado = await eliminarPagoPrestamo(pagoId);
    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Abono eliminado");
    setEliminandoId(null);
    router.refresh();
  }

  const interes = form.watch("interes");
  const capital = form.watch("capital");
  const total = (Number.isFinite(interes) ? interes : 0) + (Number.isFinite(capital) ? capital : 0);

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Abonos de {prestamo.socio}</DialogTitle>
          <DialogDescription>
            Número {prestamo.numeroPolla} · capital inicial {formatCOP(prestamo.monto)} · tasa{" "}
            {prestamo.tasaMensual}% mensual.
          </DialogDescription>
        </DialogHeader>

        <div className="grid shrink-0 grid-cols-2 gap-2 rounded-lg bg-muted/60 p-3 text-sm sm:grid-cols-4">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo</p>
            <p className="money font-semibold">{formatCOP(prestamo.saldoCapital)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Interés sugerido
            </p>
            <p className="money font-semibold">{formatCOP(prestamo.interesSugerido)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Interés cobrado
            </p>
            <p className="money font-semibold">{formatCOP(prestamo.interesPagado)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Capital pagado
            </p>
            <p className="money font-semibold">{formatCOP(prestamo.capitalPagado)}</p>
          </div>
        </div>

        {editable ? (
          <form
            onSubmit={form.handleSubmit(enviar)}
            className="flex min-h-0 flex-1 flex-col gap-4"
            noValidate
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="pago-fecha">Fecha</Label>
                  <Input id="pago-fecha" type="date" {...form.register("fecha")} />
                  {form.formState.errors.fecha && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.fecha.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="pago-interes">Interés (COP)</Label>
                  <Input
                    id="pago-interes"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1000}
                    className="money"
                    {...form.register("interes", { valueAsNumber: true })}
                  />
                  {form.formState.errors.interes && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.interes.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="pago-capital">Abono a capital (COP)</Label>
                  <Input
                    id="pago-capital"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={prestamo.saldoCapital}
                    step={1000}
                    className="money"
                    {...form.register("capital", { valueAsNumber: true })}
                  />
                  {form.formState.errors.capital && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.capital.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="pago-nota">Nota (opcional)</Label>
                <Input
                  id="pago-nota"
                  placeholder="Ej.: abono de octubre"
                  {...form.register("nota")}
                />
                {form.formState.errors.nota && (
                  <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm">
                <span className="text-muted-foreground">Total del abono</span>
                <span className="money font-heading text-base font-semibold">
                  {formatCOP(total)}
                </span>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {error}
                </p>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-sm font-semibold">Historial de abonos</h3>
                  <Badge variant="outline">{prestamo.pagos.length} abono(s)</Badge>
                </div>

                {prestamo.pagos.length === 0 ? (
                  <p className="mt-2 flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                    <Receipt className="size-4 shrink-0" />
                    Aún no hay abonos registrados para este préstamo.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                    {prestamo.pagos.map((pago) => (
                      <li key={pago.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {formatCOP(pago.total)}
                            <span className="ml-2 text-xs font-normal text-muted-foreground">
                              {formatFechaCorta(pago.fecha)}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Interés {formatCOP(pago.interes)} · capital {formatCOP(pago.capital)}
                            {pago.nota ? ` · ${pago.nota}` : ""}
                          </p>
                        </div>
                        {eliminandoId === pago.id ? (
                          <span className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => borrar(pago.id)}
                              disabled={enviando}
                            >
                              {enviando && <Loader2 className="size-3.5 animate-spin" />}
                              Sí
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEliminandoId(null)}
                              disabled={enviando}
                            >
                              No
                            </Button>
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Eliminar abono"
                            onClick={() => setEliminandoId(pago.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <DialogFooter className="shrink-0">
              <DialogClose render={<Button variant="outline" type="button" />}>Cerrar</DialogClose>
              <Button type="submit" disabled={enviando}>
                {enviando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Registrar abono
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {prestamo.pagos.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                Aún no hay abonos registrados para este préstamo.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {prestamo.pagos.map((pago) => (
                  <li key={pago.id} className="px-3 py-2 text-sm">
                    <p className="font-medium">
                      {formatCOP(pago.total)}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {formatFechaCorta(pago.fecha)}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Interés {formatCOP(pago.interes)} · capital {formatCOP(pago.capital)}
                      {pago.nota ? ` · ${pago.nota}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter className="mt-4 shrink-0">
              <DialogClose render={<Button variant="outline" type="button" />}>Cerrar</DialogClose>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
