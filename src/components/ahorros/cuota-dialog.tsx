"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarCheck, CircleDollarSign, Info, Loader2, Lock, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { guardarCuota } from "@/app/(app)/admin/ahorros/actions";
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
import { calcularEstadoCuota, ETIQUETA_ESTADO } from "@/modules/ahorros/domain/estado-cuota";
import { sugerirMora } from "@/modules/ahorros/domain/mora";
import type { ConfiguracionAhorro, CuotaVista, SocioAhorro } from "@/modules/ahorros/queries";
import { type CuotaInput, cuotaSchema } from "@/modules/ahorros/schema";

type CuotaDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  socio: SocioAhorro;
  cuota: CuotaVista;
  configuracion: ConfiguracionAhorro;
  hoy: string;
  editable: boolean;
};

function valoresIniciales(cuota: CuotaVista): CuotaInput {
  return {
    valorAhorro: cuota.valorAhorro,
    fechaLimite: cuota.fechaLimite,
    fechaPago: cuota.fechaPago ?? "",
    valorPagado: cuota.fechaPago ? cuota.valorPagado || cuota.valorAhorro : 0,
    pollaPagada: cuota.pollaPagada,
    pollaValorPagado: cuota.pollaPagada ? cuota.pollaValorPagado : cuota.valorPolla,
    pollaFechaPago: cuota.pollaFechaPago ?? "",
    moraFinal: cuota.moraFinal || cuota.moraSugerida,
    moraPagada: cuota.moraId ? cuota.moraPagada : cuota.moraSugerida > 0,
    nota: cuota.nota ?? "",
  };
}

export function CuotaDialog({
  abierto,
  onOpenChange,
  periodoId,
  socio,
  cuota,
  configuracion,
  hoy,
  editable,
}: CuotaDialogProps) {
  const router = useRouter();
  const [pagado, setPagado] = useState(Boolean(cuota.fechaPago));
  const [pollaPagada, setPollaPagada] = useState(cuota.pollaPagada);
  const [moraManual, setMoraManual] = useState(
    cuota.moraId !== null && cuota.moraFinal !== cuota.moraSugerida,
  );
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CuotaInput>({
    resolver: zodResolver(cuotaSchema),
    defaultValues: valoresIniciales(cuota),
  });

  const fechaLimite = form.watch("fechaLimite");
  const fechaPago = form.watch("fechaPago");
  const valorAhorro = form.watch("valorAhorro");
  const valorPagado = form.watch("valorPagado");

  const calculoMora =
    pagado && fechaPago
      ? sugerirMora(fechaLimite, fechaPago, configuracion)
      : { diasAtraso: 0, monto: 0 };

  useEffect(() => {
    if (!pagado || moraManual) return;

    form.setValue("moraFinal", calculoMora.monto, { shouldValidate: true });
    form.setValue("moraPagada", calculoMora.monto > 0);
  }, [pagado, moraManual, calculoMora.monto, form]);

  const estadoPrevisto = calcularEstadoCuota({
    valorAhorro: valorAhorro ?? 0,
    valorPagado: pagado ? (valorPagado ?? 0) : 0,
    fechaPago: pagado ? fechaPago || null : null,
    fechaLimite,
    hoy,
    retirado: socio.estado === "retirado",
  });

  function alternarPagado(activo: boolean) {
    setPagado(activo);
    setError(null);

    if (activo) {
      if (!form.getValues("fechaPago")) {
        form.setValue("fechaPago", hoy);
      }
      if (!form.getValues("valorPagado")) {
        form.setValue("valorPagado", form.getValues("valorAhorro"));
      }
      return;
    }

    form.setValue("fechaPago", "");
    form.setValue("valorPagado", 0);
    form.setValue("moraFinal", 0);
    form.setValue("moraPagada", false);
    setMoraManual(false);
  }

  function usarMoraSugerida() {
    setMoraManual(false);
    form.setValue("moraFinal", calculoMora.monto, { shouldValidate: true });
    form.setValue("moraPagada", calculoMora.monto > 0);
  }

  function alternarPolla(activo: boolean) {
    setPollaPagada(activo);
    setError(null);

    if (activo) {
      if (!form.getValues("pollaFechaPago")) {
        form.setValue("pollaFechaPago", hoy);
      }
      if (!form.getValues("pollaValorPagado")) {
        form.setValue("pollaValorPagado", cuota.valorPolla);
      }
      return;
    }

    form.setValue("pollaFechaPago", "");
    form.setValue("pollaValorPagado", 0);
  }

  async function enviar(values: CuotaInput) {
    if (!editable) return;

    setEnviando(true);
    setError(null);

    const payload: CuotaInput = pagado
      ? {
          ...values,
          pollaPagada,
          pollaValorPagado: pollaPagada ? values.pollaValorPagado : 0,
          pollaFechaPago: pollaPagada ? values.pollaFechaPago : "",
        }
      : {
          ...values,
          fechaPago: "",
          valorPagado: 0,
          moraFinal: 0,
          moraPagada: false,
          pollaPagada,
          pollaValorPagado: pollaPagada ? values.pollaValorPagado : 0,
          pollaFechaPago: pollaPagada ? values.pollaFechaPago : "",
        };

    const resultado = await guardarCuota(periodoId, socio.socioId, cuota.mes, payload);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`Cuota de ${cuota.nombreMes.toLowerCase()} guardada`);
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {cuota.nombreMes} · {socio.nombre}
            </DialogTitle>
            <Badge
              variant="outline"
              className={
                estadoPrevisto === "a_tiempo"
                  ? "border-state-ontime bg-state-ontime text-state-ontime-foreground"
                  : estadoPrevisto === "con_mora"
                    ? "border-state-late bg-state-late text-state-late-foreground"
                    : estadoPrevisto === "parcial"
                      ? "border-state-partial bg-state-partial text-state-partial-foreground"
                      : estadoPrevisto === "pendiente"
                        ? "border-state-unpaid bg-state-unpaid text-state-unpaid-foreground"
                        : undefined
              }
            >
              {ETIQUETA_ESTADO[estadoPrevisto]}
            </Badge>
          </div>
          <DialogDescription>
            Número {socio.numeroPolla} · cuota y mora de {cuota.nombreMes.toLowerCase()}. La fecha
            límite la calcula el día de pago del periodo, pero puedes ajustarla.
          </DialogDescription>
        </DialogHeader>

        {!editable && (
          <p className="flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            Este periodo no está activo. La información es de solo lectura; reábrelo en
            Configuración para editarla.
          </p>
        )}

        <form onSubmit={form.handleSubmit(enviar)} className="grid gap-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`valorAhorro-${cuota.mes}`}>Cuota de ahorro (COP)</Label>
              <Input
                id={`valorAhorro-${cuota.mes}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                className="money"
                disabled={!editable}
                {...form.register("valorAhorro", { valueAsNumber: true })}
              />
              {form.formState.errors.valorAhorro && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.valorAhorro.message}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`fechaLimite-${cuota.mes}`}>Fecha límite de pago</Label>
              <Input
                id={`fechaLimite-${cuota.mes}`}
                type="date"
                disabled={!editable}
                {...form.register("fechaLimite")}
              />
              {form.formState.errors.fechaLimite && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.fechaLimite.message}
                </p>
              )}
            </div>
          </div>

          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
              pagado ? "border-primary/40 bg-primary/5" : "border-border bg-background/60"
            } ${editable ? "" : "cursor-not-allowed opacity-70"}`}
          >
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={pagado}
              disabled={!editable}
              onChange={(evento) => alternarPagado(evento.target.checked)}
            />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <CalendarCheck className="size-4 text-primary" />
                Ya pagó este mes
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {pagado
                  ? "Registra la fecha y el valor recibido. Desmarca para dejar la cuota pendiente."
                  : "Sin pago registrado. Marca para registrar el pago y calcular la mora."}
              </span>
            </span>
          </label>

          {pagado && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={`fechaPago-${cuota.mes}`}>Fecha de pago</Label>
                  <Input
                    id={`fechaPago-${cuota.mes}`}
                    type="date"
                    disabled={!editable}
                    {...form.register("fechaPago")}
                  />
                  {form.formState.errors.fechaPago && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.fechaPago.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor={`valorPagado-${cuota.mes}`}>Valor pagado (COP)</Label>
                  <Input
                    id={`valorPagado-${cuota.mes}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1000}
                    className="money"
                    disabled={!editable}
                    {...form.register("valorPagado", { valueAsNumber: true })}
                  />
                  {form.formState.errors.valorPagado && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.valorPagado.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">
                      Mora sugerida
                    </p>
                    <p className="money mt-0.5 text-lg font-semibold">
                      {formatCOP(calculoMora.monto)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {calculoMora.diasAtraso > 0
                        ? `${calculoMora.diasAtraso} día(s) de atraso`
                        : "Pago dentro de la fecha límite"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={usarMoraSugerida}
                    disabled={!editable}
                  >
                    <RotateCcw className="size-3.5" />
                    Usar sugerida
                  </Button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`moraFinal-${cuota.mes}`}>Mora final (COP)</Label>
                    <Input
                      id={`moraFinal-${cuota.mes}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1000}
                      className="money"
                      disabled={!editable}
                      {...form.register("moraFinal", {
                        valueAsNumber: true,
                        onChange: () => setMoraManual(true),
                      })}
                    />
                    {form.formState.errors.moraFinal && (
                      <p className="text-xs text-destructive">
                        {form.formState.errors.moraFinal.message}
                      </p>
                    )}
                  </div>

                  <label className="flex h-9 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      disabled={!editable}
                      {...form.register("moraPagada")}
                    />
                    Mora pagada
                  </label>
                </div>
              </div>
            </>
          )}

          <div
            className={`rounded-xl border p-3 transition-colors ${
              pollaPagada ? "border-primary/40 bg-primary/5" : "border-border bg-background/60"
            } ${editable ? "" : "opacity-70"}`}
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={pollaPagada}
                disabled={!editable}
                onChange={(evento) => alternarPolla(evento.target.checked)}
              />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <CircleDollarSign className="size-4 text-primary" />
                  Polla del mes ({formatCOP(cuota.valorPolla)})
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {pollaPagada
                    ? "Registra la fecha y el monto recibido por la polla de este mes."
                    : "Sin polla registrada. Si el número del socio cae en el sorteo, solo gana si está al día."}
                </span>
              </span>
            </label>

            {pollaPagada && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={`pollaFechaPago-${cuota.mes}`}>Fecha de pago de la polla</Label>
                  <Input
                    id={`pollaFechaPago-${cuota.mes}`}
                    type="date"
                    disabled={!editable}
                    {...form.register("pollaFechaPago")}
                  />
                  {form.formState.errors.pollaFechaPago && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.pollaFechaPago.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor={`pollaValorPagado-${cuota.mes}`}>Valor de la polla (COP)</Label>
                  <Input
                    id={`pollaValorPagado-${cuota.mes}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1000}
                    className="money"
                    disabled={!editable}
                    {...form.register("pollaValorPagado", { valueAsNumber: true })}
                  />
                  {form.formState.errors.pollaValorPagado && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.pollaValorPagado.message}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={`nota-${cuota.mes}`}>Observaciones (opcional)</Label>
            <Input
              id={`nota-${cuota.mes}`}
              placeholder="Ej.: pagó junto con la cuota de enero"
              disabled={!editable}
              {...form.register("nota")}
            />
            {form.formState.errors.nota && (
              <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            La mora solo aplica al ahorro. Se sugiere según la fecha de pago y siempre puedes
            sobrescribirla; cada cambio queda en auditoría.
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
              {editable ? "Cancelar" : "Cerrar"}
            </DialogClose>
            {editable && (
              <Button type="submit" disabled={enviando}>
                {enviando && <Loader2 className="size-4 animate-spin" />}
                Guardar cuota
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
