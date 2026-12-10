"use client";

import { ArrowRightLeft, Loader2, Lock, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { cambiarEstadoPeriodo } from "@/app/(app)/admin/configuracion/actions";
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
import type { EstadoPeriodo as Estado } from "@/modules/periodos/schema";

type Accion = "liquidacion" | "cierre" | "reapertura";

type EstadoPeriodoProps = {
  periodoId: string;
  nombre: string;
  estado: string;
};

const TEXTOS: Record<
  Accion,
  { titulo: string; descripcion: string; boton: string; destino: Estado }
> = {
  liquidacion: {
    titulo: "Pasar el periodo a liquidación",
    descripcion:
      "El periodo dejará de ser editable para registrar pagos. Aún podrás revisarlo y después cerrarlo; reabrirlo exigirá confirmación.",
    boton: "Pasar a liquidación",
    destino: "en_liquidacion",
  },
  cierre: {
    titulo: "Cerrar el periodo",
    descripcion:
      "El periodo quedará cerrado y de solo lectura. Podrás reabrirlo con confirmación y el cambio quedará en auditoría.",
    boton: "Cerrar periodo",
    destino: "cerrado",
  },
  reapertura: {
    titulo: "Reabrir el periodo",
    descripcion:
      "El periodo volverá a estar activo y editable. Si hay otro periodo activo, primero debes cerrarlo. La reapertura queda auditada.",
    boton: "Reabrir periodo",
    destino: "activo",
  },
};

export function EstadoPeriodo({ periodoId, nombre, estado }: EstadoPeriodoProps) {
  const router = useRouter();
  const [accion, setAccion] = useState<Accion | null>(null);
  const [confirmo, setConfirmo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function abrir(nueva: Accion) {
    setAccion(nueva);
    setConfirmo(false);
    setError(null);
  }

  async function ejecutar() {
    if (!accion) return;

    setEnviando(true);
    setError(null);

    const resultado = await cambiarEstadoPeriodo(periodoId, {
      estado: TEXTOS[accion].destino,
      confirmar: accion === "reapertura",
    });

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    const mensajes: Record<Accion, string> = {
      liquidacion: "Periodo en liquidación",
      cierre: "Periodo cerrado",
      reapertura: "Periodo reabierto",
    };

    toast.success(mensajes[accion]);
    setAccion(null);
    router.refresh();
  }

  const texto = accion ? TEXTOS[accion] : null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {estado === "activo" && (
          <Button variant="outline" onClick={() => abrir("liquidacion")}>
            <ArrowRightLeft className="size-4" />
            Pasar a liquidación
          </Button>
        )}

        {estado === "en_liquidacion" && (
          <>
            <Button variant="outline" onClick={() => abrir("cierre")}>
              <Lock className="size-4" />
              Cerrar periodo
            </Button>
            <Button variant="ghost" onClick={() => abrir("reapertura")}>
              Reabrir
            </Button>
          </>
        )}

        {estado === "cerrado" && (
          <Button variant="outline" onClick={() => abrir("reapertura")}>
            <ShieldAlert className="size-4" />
            Reabrir periodo
          </Button>
        )}
      </div>

      <Dialog
        open={accion !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setAccion(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{texto?.titulo}</DialogTitle>
            <DialogDescription>
              {texto?.descripcion} Periodo: <strong>{nombre}</strong>.
            </DialogDescription>
          </DialogHeader>

          {accion === "reapertura" && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background/60 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={confirmo}
                onChange={(evento) => setConfirmo(evento.target.checked)}
              />
              <span>
                Entiendo que el periodo volverá a ser editable y que la acción queda en auditoría.
              </span>
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          )}

          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>Cancelar</DialogClose>
            <Button
              onClick={ejecutar}
              disabled={enviando || (accion === "reapertura" && !confirmo)}
            >
              {enviando && <Loader2 className="size-4 animate-spin" />}
              {texto?.boton}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
