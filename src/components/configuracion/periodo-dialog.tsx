"use client";

import { CalendarPlus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { crearPeriodo } from "@/app/(app)/admin/configuracion/actions";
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
import { calcularPeriodo, formatFechaLarga } from "@/lib/periods";

type PeriodoDialogProps = {
  periodosExistentes: string[];
  hayActivo: boolean;
  nombreActivo?: string;
  anioSugerido: number;
};

export function PeriodoDialog({
  periodosExistentes,
  hayActivo,
  nombreActivo,
  anioSugerido,
}: PeriodoDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [anio, setAnio] = useState(anioSugerido);
  const [cerrarActivo, setCerrarActivo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculado = calcularPeriodo(Number.isFinite(anio) ? anio : 2027);
  const yaExiste = periodosExistentes.includes(calculado.nombre);
  const bloqueado = yaExiste || (hayActivo && !cerrarActivo);

  async function crear() {
    setEnviando(true);
    setError(null);

    const resultado = await crearPeriodo({ anioInicio: anio, cerrarActivo });

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`Periodo ${calculado.nombre} creado`);
    setAbierto(false);
    setCerrarActivo(false);

    if (resultado.periodoId) {
      router.push(`/admin/configuracion?periodo=${resultado.periodoId}`);
    }

    router.refresh();
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(nuevo) => {
        setAbierto(nuevo);
        if (nuevo) setError(null);
      }}
    >
      <DialogTrigger render={<Button variant="outline" className="h-8" />}>
        <CalendarPlus className="size-4" />
        Crear periodo
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo periodo</DialogTitle>
          <DialogDescription>
            El periodo va del 1 de diciembre al 30 de noviembre del año siguiente, con 12 cuotas
            mensuales.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="anioInicio">Año en que empieza (diciembre)</Label>
            <Input
              id="anioInicio"
              type="number"
              inputMode="numeric"
              min={2020}
              max={2100}
              value={Number.isFinite(anio) ? anio : ""}
              onChange={(evento) => setAnio(evento.target.valueAsNumber)}
            />
          </div>

          <div className="rounded-xl border border-border bg-background/60 p-3 text-sm">
            <p className="font-medium">{calculado.nombre}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatFechaLarga(calculado.fechaInicio)} – {formatFechaLarga(calculado.fechaFin)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Primer pago: {formatFechaLarga(calculado.meses[0].fechaLimite)} · último pago:{" "}
              {formatFechaLarga(calculado.meses[11].fechaLimite)}
            </p>
          </div>

          {hayActivo && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/60 p-3">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={cerrarActivo}
                onChange={(evento) => setCerrarActivo(evento.target.checked)}
              />
              <span className="text-xs text-muted-foreground">
                Pasar el periodo actual <strong className="text-foreground">{nombreActivo}</strong>{" "}
                a <strong className="text-foreground">en liquidación</strong>. Quedará de solo
                lectura y el nuevo periodo será el activo.
              </span>
            </label>
          )}

          {yaExiste && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              El periodo {calculado.nombre} ya existe. Elige otro año.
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

        <DialogFooter>
          <DialogClose render={<Button variant="outline" type="button" />}>Cancelar</DialogClose>
          <Button onClick={crear} disabled={enviando || bloqueado}>
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Crear periodo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
