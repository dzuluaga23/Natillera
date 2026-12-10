"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, format, parseISO } from "date-fns";
import { Loader2, Save, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { guardarConfiguracion } from "@/app/(app)/admin/configuracion/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCOP } from "@/lib/money";
import { sugerirMora } from "@/modules/ahorros/domain/mora";
import { type ConfiguracionInput, configuracionSchema } from "@/modules/periodos/schema";

type ConfiguracionFormProps = {
  periodoId: string;
  configuracion: ConfiguracionInput;
  editable: boolean;
};

export function ConfiguracionForm({ periodoId, configuracion, editable }: ConfiguracionFormProps) {
  const router = useRouter();

  const form = useForm<ConfiguracionInput>({
    resolver: zodResolver(configuracionSchema),
    defaultValues: configuracion,
  });

  const valores = form.watch();

  const limite = format(new Date(2027, 0, valores.diaPago || 20), "yyyy-MM-dd");
  const ejemplos = [
    { etiqueta: "Paga el día límite", dias: 0 },
    { etiqueta: "Paga al día siguiente", dias: 1 },
    {
      etiqueta: `Paga ${valores.moraDiasBase || 0} día(s) después`,
      dias: valores.moraDiasBase || 0,
    },
    {
      etiqueta: `Paga ${(valores.moraDiasBase || 0) + 1} día(s) después`,
      dias: (valores.moraDiasBase || 0) + 1,
    },
    { etiqueta: "Paga 10 días después", dias: 10 },
  ];

  async function enviar(datos: ConfiguracionInput) {
    const resultado = await guardarConfiguracion(periodoId, datos);

    if (!resultado.ok) {
      toast.error("No pudimos guardar la configuración", {
        description: resultado.error,
      });
      return;
    }

    toast.success("Configuración guardada");
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="diaPago">Día de pago de cada mes</Label>
          <Input
            id="diaPago"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            disabled={!editable}
            {...form.register("diaPago", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Si el mes es más corto, se usa su último día. Afecta las cuotas nuevas; las ya guardadas
            conservan su fecha.
          </p>
          {form.formState.errors.diaPago && (
            <p className="text-xs text-destructive">{form.formState.errors.diaPago.message}</p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="valorPolla">Valor mensual de la polla (COP)</Label>
          <Input
            id="valorPolla"
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            className="money"
            disabled={!editable}
            {...form.register("valorPolla", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Aporte de cada número. El sorteo y los premios se configuran en su módulo.
          </p>
          {form.formState.errors.valorPolla && (
            <p className="text-xs text-destructive">{form.formState.errors.valorPolla.message}</p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="moraBase">Mora base (COP)</Label>
          <Input
            id="moraBase"
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            className="money"
            disabled={!editable}
            {...form.register("moraBase", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Se cobra cuando el socio paga después de la fecha límite.
          </p>
          {form.formState.errors.moraBase && (
            <p className="text-xs text-destructive">{form.formState.errors.moraBase.message}</p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="moraDiasBase">Días de gracia para la mora base</Label>
          <Input
            id="moraDiasBase"
            type="number"
            inputMode="numeric"
            min={0}
            max={31}
            disabled={!editable}
            {...form.register("moraDiasBase", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Con 3 días, pagar del 21 al 23 genera solo la mora base.
          </p>
          {form.formState.errors.moraDiasBase && (
            <p className="text-xs text-destructive">{form.formState.errors.moraDiasBase.message}</p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="moraPorDia">Mora adicional por día (COP)</Label>
          <Input
            id="moraPorDia"
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            className="money"
            disabled={!editable}
            {...form.register("moraPorDia", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Se suma por cada día después de los días de gracia.
          </p>
          {form.formState.errors.moraPorDia && (
            <p className="text-xs text-destructive">{form.formState.errors.moraPorDia.message}</p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="interesPrestamo">Interés mensual de préstamos (%)</Label>
          <Input
            id="interesPrestamo"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            disabled={!editable}
            {...form.register("interesPrestamo", { valueAsNumber: true })}
          />
          <p className="text-xs text-muted-foreground">
            Solo es el valor sugerido; el admin puede cambiarlo en cada préstamo.
          </p>
          {form.formState.errors.interesPrestamo && (
            <p className="text-xs text-destructive">
              {form.formState.errors.interesPrestamo.message}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/60 p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">
          <Settings2 className="size-3.5" />
          Ejemplo de mora con estos valores
        </p>
        <div className="mt-2 grid gap-1.5 text-xs sm:grid-cols-2">
          {ejemplos.map((ejemplo) => {
            const fechaPago = format(addDays(parseISO(limite), ejemplo.dias), "yyyy-MM-dd");
            const monto = sugerirMora(limite, fechaPago, {
              moraBase: valores.moraBase || 0,
              moraDiasBase: valores.moraDiasBase || 0,
              moraPorDia: valores.moraPorDia || 0,
            }).monto;

            return (
              <div
                key={ejemplo.etiqueta}
                className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2 ring-1 ring-border"
              >
                <span className="text-muted-foreground">{ejemplo.etiqueta}</span>
                <span className="money font-semibold">{formatCOP(monto)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {editable && (
        <div className="flex justify-end">
          <Button type="submit" size="lg" className="h-10" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Guardar configuración
          </Button>
        </div>
      )}
    </form>
  );
}
