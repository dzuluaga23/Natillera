"use client";

import { Loader2, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { desactivarAcceso } from "@/app/(app)/admin/administradores/actions";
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

type DeactivateAccessDialogProps = {
  usuarioId: string;
  nombre: string;
  username: string;
};

export function DeactivateAccessDialog({
  usuarioId,
  nombre,
  username,
}: DeactivateAccessDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function desactivar() {
    setEnviando(true);
    setError(null);

    const resultado = await desactivarAcceso(usuarioId);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`Acceso de ${nombre} desactivado`);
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
          <Button variant="ghost" size="icon-sm" aria-label={`Desactivar acceso de ${nombre}`} />
        }
      >
        <UserX className="size-4 text-destructive" />
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desactivar el acceso de {nombre}</DialogTitle>
          <DialogDescription>
            La cuenta <strong className="text-foreground">{username}</strong> dejará de poder entrar
            y se cerrarán sus sesiones. El socio y sus datos del periodo se conservan; puedes darle
            un acceso nuevo cuando quieras.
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
          <Button variant="destructive" onClick={desactivar} disabled={enviando}>
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Desactivar acceso
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
