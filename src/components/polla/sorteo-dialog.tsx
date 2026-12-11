"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleDollarSign, Info, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { eliminarSorteo, guardarSorteo } from "@/app/(app)/admin/polla/actions";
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
import { formatCOP } from "@/lib/money";
import { normalizarNumeroPolla } from "@/modules/polla/domain/numero-polla";
import { calcularResultadoPolla } from "@/modules/polla/domain/sorteo";
import type { SocioPolla, SorteoVista } from "@/modules/polla/queries";
import { type SorteoInput, sorteoSchema } from "@/modules/polla/schema";

type SorteoDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  sorteo: SorteoVista;
  socios: SocioPolla[];
  editable: boolean;
};

function valoresIniciales(sorteo: SorteoVista): SorteoInput {
  return {
    fechaJuego: sorteo.fechaJuego,
    numeroLoteria: sorteo.numeroLoteria ?? "",
    socioGanadorId:
      sorteo.socioGanadorId && sorteo.socioGanadorId !== sorteo.ganadorAutomaticoId
        ? sorteo.socioGanadorId
        : "",
    recaudo: sorteo.guardado ? sorteo.recaudo : sorteo.recaudoEsperado,
    premio: sorteo.guardado ? sorteo.premio : sorteo.premioSugerido,
    ganancia: sorteo.guardado ? sorteo.ganancia : sorteo.gananciaSugerida,
    nota: sorteo.nota ?? "",
  };
}

export function SorteoDialog({
  abierto,
  onOpenChange,
  periodoId,
  sorteo,
  socios,
  editable,
}: SorteoDialogProps) {
  const router = useRouter();
  const [premioManual, setPremioManual] = useState(
    sorteo.guardado &&
      (sorteo.premio !== sorteo.premioSugerido || sorteo.ganancia !== sorteo.gananciaSugerida),
  );
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);

  const form = useForm<SorteoInput>({
    resolver: zodResolver(sorteoSchema),
    defaultValues: valoresIniciales(sorteo),
  });

  const numeroLoteria = form.watch("numeroLoteria");
  const socioManualId = form.watch("socioGanadorId");
  const recaudo = form.watch("recaudo");

  const activos = socios.filter((socio) => socio.estado === "activo");
  const numeroDetectado = normalizarNumeroPolla(numeroLoteria);
  const automatico = numeroDetectado
    ? activos.find((socio) => socio.numeroPolla === numeroDetectado)
    : undefined;
  const ganadorId = socioManualId || automatico?.socioId || null;
  const ganador = ganadorId ? socios.find((socio) => socio.socioId === ganadorId) : undefined;
  const estabaAlDia = ganador ? (ganador.pollaPorMes[sorteo.mes - 1] ?? false) : false;
  const sugerido = calcularResultadoPolla({
    recaudo: recaudo ?? 0,
    hayGanador: Boolean(ganador),
    estabaAlDia,
  });

  useEffect(() => {
    if (premioManual) return;

    form.setValue("premio", sugerido.premio, { shouldValidate: true });
    form.setValue("ganancia", sugerido.ganancia, { shouldValidate: true });
  }, [premioManual, sugerido.premio, sugerido.ganancia, form]);

  function usarSugerido() {
    setPremioManual(false);
    form.setValue("premio", sugerido.premio, { shouldValidate: true });
    form.setValue("ganancia", sugerido.ganancia, { shouldValidate: true });
  }

  async function enviar(values: SorteoInput) {
    setEnviando(true);
    setError(null);

    const resultado = await guardarSorteo(periodoId, sorteo.mes, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`Sorteo de ${sorteo.nombreMes.toLowerCase()} guardado`);
    onOpenChange(false);
    router.refresh();
  }

  async function borrar() {
    setEnviando(true);
    setError(null);

    const resultado = await eliminarSorteo(periodoId, sorteo.mes);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Resultado borrado; el mes queda pendiente");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {sorteo.nombreMes} {sorteo.anio}
            </DialogTitle>
            <Badge variant={sorteo.jugado ? "secondary" : "outline"}>
              {sorteo.jugado ? "Jugado" : "Pendiente"}
            </Badge>
          </div>
          <DialogDescription>
            Último viernes del mes con las dos últimas cifras de la Lotería de Medellín. El premio y
            la ganancia se sugieren, pero puedes sobrescribirlos.
          </DialogDescription>
        </DialogHeader>

        {!editable && (
          <p className="flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            Este periodo no está activo. El sorteo es de solo lectura.
          </p>
        )}

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={`fechaJuego-${sorteo.mes}`}>Fecha del sorteo</Label>
                <Input
                  id={`fechaJuego-${sorteo.mes}`}
                  type="date"
                  disabled={!editable}
                  {...form.register("fechaJuego")}
                />
                {form.formState.errors.fechaJuego && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.fechaJuego.message}
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`numeroLoteria-${sorteo.mes}`}>Últimas dos cifras</Label>
                <Input
                  id={`numeroLoteria-${sorteo.mes}`}
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="Ej.: 45"
                  className="money"
                  disabled={!editable}
                  {...form.register("numeroLoteria")}
                />
                {form.formState.errors.numeroLoteria && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.numeroLoteria.message}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/60 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">
                Ganador detectado
              </p>
              {ganador ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {ganador.nombre} · número {ganador.numeroPolla}
                  </span>
                  <Badge variant={estabaAlDia ? "secondary" : "outline"}>
                    {estabaAlDia ? "Al día" : "No al día"}
                  </Badge>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {numeroLoteria
                    ? "El número no pertenece a ningún socio activo: no hay ganador."
                    : "Escribe las dos cifras para detectar al ganador."}
                </p>
              )}
              {!estabaAlDia && ganador && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Si el ganador no pagó la polla del mes, pierde el premio y todo el recaudo pasa a
                  ganancia. Igual debe pagar sus{" "}
                  {formatCOP(sorteo.recaudoEsperado / Math.max(1, activos.length))}.
                </p>
              )}

              <div className="mt-3 grid gap-1.5">
                <Label htmlFor={`socioGanador-${sorteo.mes}`}>Forzar ganador (opcional)</Label>
                <select
                  id={`socioGanador-${sorteo.mes}`}
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!editable}
                  {...form.register("socioGanadorId")}
                >
                  <option value="">Automático según el número</option>
                  {activos.map((socio) => (
                    <option key={socio.socioId} value={socio.socioId}>
                      {socio.numeroPolla} · {socio.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor={`recaudo-${sorteo.mes}`}>Recaudo (COP)</Label>
                <Input
                  id={`recaudo-${sorteo.mes}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  disabled={!editable}
                  {...form.register("recaudo", { valueAsNumber: true })}
                />
                {form.formState.errors.recaudo && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.recaudo.message}
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`premio-${sorteo.mes}`}>Premio (COP)</Label>
                <Input
                  id={`premio-${sorteo.mes}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  disabled={!editable}
                  {...form.register("premio", {
                    valueAsNumber: true,
                    onChange: () => setPremioManual(true),
                  })}
                />
                {form.formState.errors.premio && (
                  <p className="text-xs text-destructive">{form.formState.errors.premio.message}</p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`ganancia-${sorteo.mes}`}>Ganancia (COP)</Label>
                <Input
                  id={`ganancia-${sorteo.mes}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  className="money"
                  disabled={!editable}
                  {...form.register("ganancia", {
                    valueAsNumber: true,
                    onChange: () => setPremioManual(true),
                  })}
                />
                {form.formState.errors.ganancia && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.ganancia.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              <span>
                Esperado: {formatCOP(sorteo.recaudoEsperado)} · Recibido:{" "}
                {formatCOP(sorteo.recaudoReal)}
              </span>
              <span className="flex items-center gap-1.5">
                <CircleDollarSign className="size-3.5" />
                Sugerido: premio {formatCOP(sugerido.premio)} · ganancia{" "}
                {formatCOP(sugerido.ganancia)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={usarSugerido}
                disabled={!editable}
              >
                <RotateCcw className="size-3.5" />
                Usar sugerido
              </Button>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`notaPolla-${sorteo.mes}`}>Observaciones (opcional)</Label>
              <Input
                id={`notaPolla-${sorteo.mes}`}
                placeholder="Ej.: sorteo especial de diciembre"
                disabled={!editable}
                {...form.register("nota")}
              />
              {form.formState.errors.nota && (
                <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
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
            {editable && sorteo.guardado && (
              <div className="mr-auto flex items-center gap-2">
                {confirmandoBorrado ? (
                  <>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={borrar}
                      disabled={enviando}
                    >
                      {enviando && <Loader2 className="size-3.5 animate-spin" />}
                      Sí, borrar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmandoBorrado(false)}
                      disabled={enviando}
                    >
                      No
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmandoBorrado(true)}
                  >
                    <Trash2 className="size-3.5" />
                    Borrar resultado
                  </Button>
                )}
              </div>
            )}
            <DialogClose render={<Button variant="outline" type="button" />}>
              {editable ? "Cancelar" : "Cerrar"}
            </DialogClose>
            {editable && (
              <Button type="submit" disabled={enviando}>
                {enviando && <Loader2 className="size-4 animate-spin" />}
                Guardar sorteo
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
