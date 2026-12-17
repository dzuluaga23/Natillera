"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { actualizarBolsillo, crearBolsillo } from "@/app/(app)/admin/banco/actions";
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
import type { BolsilloVista } from "@/modules/banco/queries";
import { type BolsilloInput, bolsilloSchema, TIPOS_BOLSILLO } from "@/modules/banco/schema";

type BolsilloDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  periodoId: string;
  bolsillo?: BolsilloVista | null;
};

const ETIQUETA_TIPO: Record<(typeof TIPOS_BOLSILLO)[number], string> = {
  efectivo: "Efectivo",
  banco: "Cuenta bancaria",
  billetera: "Billetera digital",
  otro: "Otro",
};

function valoresIniciales(bolsillo: BolsilloVista | null | undefined): BolsilloInput {
  return {
    nombre: bolsillo?.nombre ?? "",
    tipo: bolsillo?.tipo ?? "efectivo",
    activo: bolsillo?.activo ?? true,
    nota: bolsillo?.nota ?? "",
  };
}

export function BolsilloDialog({
  abierto,
  onOpenChange,
  periodoId,
  bolsillo,
}: BolsilloDialogProps) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<BolsilloInput>({
    resolver: zodResolver(bolsilloSchema),
    defaultValues: valoresIniciales(bolsillo),
  });

  async function enviar(values: BolsilloInput) {
    setEnviando(true);
    setError(null);

    const resultado = bolsillo
      ? await actualizarBolsillo(bolsillo.id, values)
      : await crearBolsillo(periodoId, values);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(bolsillo ? "Bolsillo actualizado" : "Bolsillo creado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-md">
        <DialogHeader className="shrink-0">
          <DialogTitle>{bolsillo ? "Editar bolsillo" : "Nuevo bolsillo"}</DialogTitle>
          <DialogDescription>
            Un bolsillo es un lugar donde está el dinero real: efectivo, banco o billetera.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(enviar)}
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="bolsillo-nombre">Nombre</Label>
              <Input
                id="bolsillo-nombre"
                placeholder="Ej.: Cuenta Bancolombia"
                autoFocus
                {...form.register("nombre")}
              />
              {form.formState.errors.nombre && (
                <p className="text-xs text-destructive">{form.formState.errors.nombre.message}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bolsillo-tipo">Tipo</Label>
              <select
                id="bolsillo-tipo"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                {...form.register("tipo")}
              >
                {TIPOS_BOLSILLO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {ETIQUETA_TIPO[tipo]}
                  </option>
                ))}
              </select>
              {form.formState.errors.tipo && (
                <p className="text-xs text-destructive">{form.formState.errors.tipo.message}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bolsillo-nota">Nota (opcional)</Label>
              <Input
                id="bolsillo-nota"
                placeholder="Ej.: cuenta de ahorros 1234"
                {...form.register("nota")}
              />
              {form.formState.errors.nota && (
                <p className="text-xs text-destructive">{form.formState.errors.nota.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                {...form.register("activo")}
              />
              Bolsillo activo (permite movimientos)
            </label>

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
              {bolsillo ? "Guardar cambios" : "Crear bolsillo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
