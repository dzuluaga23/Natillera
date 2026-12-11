"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Loader2, Ticket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { actualizarRifa, crearRifa } from "@/app/(app)/admin/rifas/actions";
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
import { calcularCupo, gananciaRifaPorSocio } from "@/modules/rifas/domain/rifa";
import type { RifaVista } from "@/modules/rifas/queries";
import { ESTADOS_RIFA, type RifaEdicionInput, rifaEdicionSchema } from "@/modules/rifas/schema";

type RifaDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  rifa?: RifaVista | null;
  sociosActivos: number;
};

function valoresIniciales(
  rifa: RifaVista | null | undefined,
  totalBoletas: number,
): RifaEdicionInput {
  const valorBoleta = rifa?.valorBoleta ?? 20_000;
  const premio = rifa?.premio ?? 1_000_000;
  const recaudo = rifa?.recaudo ?? valorBoleta * totalBoletas;

  return {
    nombre: rifa?.nombre ?? "",
    premio,
    valorBoleta,
    fecha: rifa?.fecha ?? fechaHoyBogota(),
    numeroGanador: rifa?.numeroGanador ?? "",
    recaudo,
    ganancia: rifa?.ganancia ?? Math.max(0, recaudo - premio),
    estado: rifa?.estado ?? "abierta",
    nota: rifa?.nota ?? "",
  };
}

export function RifaDialog({
  abierto,
  onOpenChange,
  periodoId,
  rifa,
  sociosActivos,
}: RifaDialogProps) {
  const router = useRouter();
  const esEdicion = Boolean(rifa);
  const cupo = calcularCupo(sociosActivos);
  const totalBoletas = sociosActivos > 0 ? 100 : 0;

  const [gananciaManual, setGananciaManual] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<RifaEdicionInput>({
    resolver: zodResolver(rifaEdicionSchema),
    defaultValues: valoresIniciales(rifa, totalBoletas),
  });

  const valorBoleta = form.watch("valorBoleta");
  const premio = form.watch("premio");
  const recaudo = form.watch("recaudo");

  useEffect(() => {
    if (gananciaManual) return;

    form.setValue("ganancia", Math.max(0, (recaudo ?? 0) - (premio ?? 0)), {
      shouldValidate: true,
    });
  }, [gananciaManual, recaudo, premio, form]);

  async function enviar(values: RifaEdicionInput) {
    setEnviando(true);
    setError(null);

    const resultado = rifa
      ? await actualizarRifa(rifa.id, values)
      : await crearRifa(periodoId, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(rifa ? "Rifa actualizada" : "Rifa creada con 100 boletas");
    onOpenChange(false);
    router.refresh();
  }

  const recaudoSugerido = (valorBoleta ?? 0) * totalBoletas;
  const gananciaSugerida = Math.max(0, recaudoSugerido - (premio ?? 0));

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle>{rifa ? "Editar rifa" : "Nueva rifa"}</DialogTitle>
          <DialogDescription>
            {rifa
              ? "Ajusta premio, valor de boleta, ganador y estado. Los cambios quedan en auditoría."
              : "Al crearla se reparten las 100 boletas entre los socios activos: su número de polla más los números al azar que falten."}
          </DialogDescription>
        </DialogHeader>

        {!rifa && (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <Ticket className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {sociosActivos > 0 ? (
                <>
                  {sociosActivos} socios activos: {cupo.porSocio} boleta(s) por socio
                  {cupo.sobrante > 0 ? ` y ${cupo.sobrante} sobrante(s) para ajustar a mano` : ""}.
                  Recaudo sugerido: {formatCOP(recaudoSugerido)} · ganancia{" "}
                  {formatCOP(gananciaSugerida)} (
                  {formatCOP(gananciaRifaPorSocio(gananciaSugerida, sociosActivos))} por socio).
                </>
              ) : (
                "El periodo no tiene socios activos; no se podrán repartir boletas."
              )}
            </span>
          </div>
        )}

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="rifa-nombre">Nombre de la rifa</Label>
              <Input
                id="rifa-nombre"
                placeholder="Ej.: Rifa de Navidad"
                autoFocus
                {...form.register("nombre")}
              />
              {form.formState.errors.nombre && (
                <p className="text-xs text-destructive">{form.formState.errors.nombre.message}</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="rifa-premio">Premio (COP)</Label>
                <Input
                  id="rifa-premio"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  {...form.register("premio", { valueAsNumber: true })}
                />
                {form.formState.errors.premio && (
                  <p className="text-xs text-destructive">{form.formState.errors.premio.message}</p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="rifa-valor">Valor de la boleta (COP)</Label>
                <Input
                  id="rifa-valor"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  {...form.register("valorBoleta", { valueAsNumber: true })}
                />
                {form.formState.errors.valorBoleta && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.valorBoleta.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="rifa-fecha">Fecha de la rifa</Label>
                <Input id="rifa-fecha" type="date" {...form.register("fecha")} />
                {form.formState.errors.fecha && (
                  <p className="text-xs text-destructive">{form.formState.errors.fecha.message}</p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="rifa-ganador">Número ganador (opcional)</Label>
                <Input
                  id="rifa-ganador"
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="Ej.: 42"
                  className="money"
                  {...form.register("numeroGanador")}
                />
                {form.formState.errors.numeroGanador && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.numeroGanador.message}
                  </p>
                )}
              </div>
            </div>

            {esEdicion && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="rifa-recaudo">Recaudo (COP)</Label>
                    <Input
                      id="rifa-recaudo"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1000}
                      className="money"
                      {...form.register("recaudo", { valueAsNumber: true })}
                    />
                    {form.formState.errors.recaudo && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.recaudo.message}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="rifa-ganancia">Ganancia (COP)</Label>
                    <Input
                      id="rifa-ganancia"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1000}
                      className="money"
                      {...form.register("ganancia", {
                        valueAsNumber: true,
                        onChange: () => setGananciaManual(true),
                      })}
                    />
                    {form.formState.errors.ganancia && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.ganancia.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="rifa-estado">Estado</Label>
                  <select
                    id="rifa-estado"
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    {...form.register("estado")}
                  >
                    {ESTADOS_RIFA.map((estado) => (
                      <option key={estado} value={estado}>
                        {estado === "abierta" ? "Abierta" : "Cerrada"}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="rifa-nota">Observaciones (opcional)</Label>
              <Input
                id="rifa-nota"
                placeholder="Ej.: se juega con la Lotería del Huila"
                {...form.register("nota")}
              />
              {form.formState.errors.nota && (
                <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              La ganancia se reparte por igual entre los socios activos. El recaudo y la ganancia
              son sugeridos y puedes sobrescribirlos.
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
            <Button type="submit" disabled={enviando || sociosActivos === 0}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              {rifa ? "Guardar cambios" : "Crear rifa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
