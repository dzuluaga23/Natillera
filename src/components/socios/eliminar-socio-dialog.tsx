"use client";

import { Loader2, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { eliminarSocioGlobal } from "@/app/(app)/admin/socios/actions";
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

type EliminarSocioDialogProps = {
  socioId: string;
  nombre: string;
};

export function EliminarSocioDialog({ socioId, nombre }: EliminarSocioDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function eliminar() {
    setEnviando(true);
    setError(null);

    const resultado = await eliminarSocioGlobal(socioId);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Socio eliminado a la papelera");
    setAbierto(false);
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
      <DialogTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={`Eliminar a ${nombre} del registro`} />
        }
      >
        <UserX className="size-4 text-destructive" />
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar a {nombre} del registro</DialogTitle>
          <DialogDescription>
            El socio saldrá de todos los periodos donde esté activo y su registro quedará en la
            papelera. No se borra físicamente: puedes restaurarlo más adelante con su historial.
          </DialogDescription>
        </DialogHeader>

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
          <Button variant="destructive" onClick={eliminar} disabled={enviando}>
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Eliminar socio
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
