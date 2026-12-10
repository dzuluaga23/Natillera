"use client";

import { Loader2, UserMinus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { eliminarAdministrador } from "@/app/(app)/admin/administradores/actions";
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

type RemoveAdminDialogProps = {
  usuarioId: string;
  nombre: string;
  username: string;
  esUnoMismo: boolean;
  ultimoAdmin: boolean;
};

export function RemoveAdminDialog({
  usuarioId,
  nombre,
  username,
  esUnoMismo,
  ultimoAdmin,
}: RemoveAdminDialogProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bloqueado = esUnoMismo || ultimoAdmin;
  const motivo = esUnoMismo
    ? "No puedes quitarte a ti mismo."
    : ultimoAdmin
      ? "Debe quedar al menos un administrador."
      : undefined;

  async function quitar() {
    setEnviando(true);
    setError(null);

    const resultado = await eliminarAdministrador(usuarioId);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`${nombre} ya no es administrador`);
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
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={bloqueado}
            title={motivo}
            aria-label={`Quitar a ${nombre} como administrador`}
          />
        }
      >
        <UserMinus className="size-4 text-destructive" />
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quitar a {nombre} como administrador</DialogTitle>
          <DialogDescription>
            La cuenta <strong className="text-foreground">{username}</strong> se desactiva y sus
            sesiones se cierran. No se borra el historial ni la auditoría, pero ya no podrá entrar
            al panel.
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
          <Button variant="destructive" onClick={quitar} disabled={enviando}>
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Quitar administrador
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
