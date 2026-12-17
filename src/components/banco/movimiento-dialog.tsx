"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { crearMovimiento } from "@/app/(app)/admin/banco/actions";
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
import type { BolsilloVista } from "@/modules/banco/queries";
import {
  CONCEPTOS_MOVIMIENTO,
  type ConceptoMovimiento,
  type MovimientoInput,
  movimientoSchema,
  TIPOS_MOVIMIENTO,
  type TipoMovimiento,
} from "@/modules/banco/schema";

type MovimientoDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  bolsillos: BolsilloVista[];
  bolsilloInicial?: string | null;
};

const ETIQUETA_TIPO: Record<TipoMovimiento, string> = {
  ingreso: "Ingreso",
  egreso: "Egreso",
  transferencia: "Transferencia",
};

const ETIQUETA_CONCEPTO: Record<ConceptoMovimiento, string> = {
  ahorro: "Ahorro",
  polla: "Polla",
  rifa: "Rifa",
  mora: "Mora",
  prestamo: "Préstamo",
  premio: "Premio",
  gasto: "Gasto",
  ajuste: "Ajuste",
  otro: "Otro",
};

function valoresIniciales(bolsilloInicial?: string | null): MovimientoInput {
  return {
    bolsilloId: bolsilloInicial ?? "",
    tipo: "ingreso",
    monto: 0,
    bolsilloDestinoId: "",
    concepto: "otro",
    referencia: "",
    motivo: "",
    fecha: fechaHoyBogota(),
  };
}

export function MovimientoDialog({
  abierto,
  onOpenChange,
  periodoId,
  bolsillos,
  bolsilloInicial,
}: MovimientoDialogProps) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activos = bolsillos.filter((bolsillo) => bolsillo.activo);

  const form = useForm<MovimientoInput>({
    resolver: zodResolver(movimientoSchema),
    defaultValues: valoresIniciales(bolsilloInicial),
  });

  const tipo = form.watch("tipo");
  const bolsilloId = form.watch("bolsilloId");
  const monto = form.watch("monto");

  useEffect(() => {
    if (!abierto) return;
    const primero = bolsillos.find((bolsillo) => bolsillo.activo);
    form.reset(valoresIniciales(bolsilloInicial ?? primero?.id));
    setError(null);
  }, [abierto, bolsilloInicial, bolsillos, form]);

  useEffect(() => {
    if (tipo === "transferencia") return;
    form.setValue("bolsilloDestinoId", "");
  }, [tipo, form]);

  async function enviar(values: MovimientoInput) {
    setEnviando(true);
    setError(null);

    const resultado = await crearMovimiento(periodoId, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Movimiento registrado");
    onOpenChange(false);
    router.refresh();
  }

  const origen = bolsillos.find((bolsillo) => bolsillo.id === bolsilloId);
  const requiereSaldo = tipo === "egreso" || tipo === "transferencia";
  const saldoInsuficiente =
    Boolean(origen) && requiereSaldo && Number.isFinite(monto) && monto > (origen?.saldo ?? 0);

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle>Nuevo movimiento</DialogTitle>
          <DialogDescription>
            Registra entradas, salidas o transferencias entre bolsillos. Los saldos se actualizan al
            instante.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="movimiento-tipo">Tipo de movimiento</Label>
              <select
                id="movimiento-tipo"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                {...form.register("tipo")}
              >
                {TIPOS_MOVIMIENTO.map((valor) => (
                  <option key={valor} value={valor}>
                    {ETIQUETA_TIPO[valor]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="movimiento-origen">
                  {tipo === "transferencia" ? "Bolsillo de origen" : "Bolsillo"}
                </Label>
                <select
                  id="movimiento-origen"
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  {...form.register("bolsilloId")}
                >
                  <option value="">Selecciona un bolsillo</option>
                  {activos.map((bolsillo) => (
                    <option key={bolsillo.id} value={bolsillo.id}>
                      {bolsillo.nombre} · {formatCOP(bolsillo.saldo)}
                    </option>
                  ))}
                </select>
                {form.formState.errors.bolsilloId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.bolsilloId.message}
                  </p>
                )}
              </div>

              {tipo === "transferencia" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="movimiento-destino">Bolsillo destino</Label>
                  <select
                    id="movimiento-destino"
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    {...form.register("bolsilloDestinoId")}
                  >
                    <option value="">Selecciona el destino</option>
                    {activos
                      .filter((bolsillo) => bolsillo.id !== bolsilloId)
                      .map((bolsillo) => (
                        <option key={bolsillo.id} value={bolsillo.id}>
                          {bolsillo.nombre} · {formatCOP(bolsillo.saldo)}
                        </option>
                      ))}
                  </select>
                  {form.formState.errors.bolsilloDestinoId && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.bolsilloDestinoId.message}
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid gap-1.5">
                  <Label htmlFor="movimiento-monto">Monto (COP)</Label>
                  <Input
                    id="movimiento-monto"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1000}
                    className="money"
                    {...form.register("monto", { valueAsNumber: true })}
                  />
                  {form.formState.errors.monto && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.monto.message}
                    </p>
                  )}
                </div>
              )}
            </div>

            {tipo === "transferencia" && (
              <div className="grid gap-1.5">
                <Label htmlFor="movimiento-monto-transf">Monto (COP)</Label>
                <Input
                  id="movimiento-monto-transf"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  {...form.register("monto", { valueAsNumber: true })}
                />
                {form.formState.errors.monto && (
                  <p className="text-xs text-destructive">{form.formState.errors.monto.message}</p>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="movimiento-concepto">Concepto</Label>
                <select
                  id="movimiento-concepto"
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  {...form.register("concepto")}
                >
                  {CONCEPTOS_MOVIMIENTO.map((concepto) => (
                    <option key={concepto} value={concepto}>
                      {ETIQUETA_CONCEPTO[concepto]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="movimiento-fecha">Fecha</Label>
                <Input id="movimiento-fecha" type="date" {...form.register("fecha")} />
                {form.formState.errors.fecha && (
                  <p className="text-xs text-destructive">{form.formState.errors.fecha.message}</p>
                )}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="movimiento-referencia">Referencia (opcional)</Label>
              <Input
                id="movimiento-referencia"
                placeholder="Ej.: comprobante 4521"
                {...form.register("referencia")}
              />
              {form.formState.errors.referencia && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.referencia.message}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="movimiento-motivo">Motivo (opcional)</Label>
              <Input
                id="movimiento-motivo"
                placeholder="Ej.: pago de servicios"
                {...form.register("motivo")}
              />
              {form.formState.errors.motivo && (
                <p className="text-xs text-destructive">{form.formState.errors.motivo.message}</p>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <ArrowRightLeft className="mt-0.5 size-3.5 shrink-0" />
              Una transferencia mueve el dinero entre dos bolsillos y no cambia el total. No
              necesitas registrarla dos veces.
            </div>

            {saldoInsuficiente && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                El bolsillo solo tiene {formatCOP(origen?.saldo ?? 0)} disponible.
              </p>
            )}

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
            <Button type="submit" disabled={enviando || activos.length === 0 || saldoInsuficiente}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              Registrar movimiento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
