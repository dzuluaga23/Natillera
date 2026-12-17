"use client";

import { HandCoins, Loader2, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { eliminarPrestamo } from "@/app/(app)/admin/prestamos/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCOP } from "@/lib/money";
import { formatFechaCorta } from "@/lib/periods";
import type { PrestamosVista } from "@/modules/prestamos/queries";
import { PagoPrestamoDialog } from "./pago-prestamo-dialog";
import { PrestamoDialog } from "./prestamo-dialog";

type PrestamosAdminProps = {
  vista: PrestamosVista;
  editable: boolean;
};

export function PrestamosAdmin({ vista, editable }: PrestamosAdminProps) {
  const router = useRouter();
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [abonandoId, setAbonandoId] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const prestamoEditando = editandoId
    ? vista.prestamos.find((prestamo) => prestamo.id === editandoId)
    : null;
  const prestamoAbonando = abonandoId
    ? vista.prestamos.find((prestamo) => prestamo.id === abonandoId)
    : null;

  async function borrar(prestamoId: string) {
    setEnviando(true);
    const resultado = await eliminarPrestamo(prestamoId);
    setEnviando(false);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Préstamo eliminado");
    setEliminandoId(null);
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">Préstamos del periodo</h2>
          <p className="text-xs text-muted-foreground">
            El interés se cobra sobre el saldo de capital y es ganancia de todos los socios.
          </p>
        </div>
        {editable && (
          <Button type="button" onClick={() => setCreando(true)} className="h-9">
            <Plus className="size-4" />
            Nuevo préstamo
          </Button>
        )}
      </div>

      {vista.prestamos.length === 0 ? (
        <div className="mt-4 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <HandCoins className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Todavía no hay préstamos</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {editable
              ? "Registra el primero y lleva el control de intereses y abonos."
              : "Cuando el administrador registre un préstamo verás aquí tu saldo."}
          </p>
        </div>
      ) : (
        <div className="relative mt-4 overflow-x-auto rounded-xl bg-card ring-1 ring-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Socio</TableHead>
                <TableHead>Desembolso</TableHead>
                <TableHead className="text-right">Capital</TableHead>
                <TableHead className="text-right">Tasa</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead className="text-right">Interés del mes</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vista.prestamos.map((prestamo) => (
                <TableRow key={prestamo.id}>
                  <TableCell>
                    <p className="font-medium">{prestamo.socio}</p>
                    <p className="text-xs text-muted-foreground">Número {prestamo.numeroPolla}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatFechaCorta(prestamo.fechaDesembolso)}
                  </TableCell>
                  <TableCell className="money text-right">{formatCOP(prestamo.monto)}</TableCell>
                  <TableCell className="text-right">{prestamo.tasaMensual}%</TableCell>
                  <TableCell className="money text-right font-medium">
                    {formatCOP(prestamo.saldoCapital)}
                  </TableCell>
                  <TableCell className="money text-right">
                    {prestamo.estado === "pagado" ? "—" : formatCOP(prestamo.interesSugerido)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={prestamo.estado === "activo" ? "secondary" : "outline"}>
                      {prestamo.estado === "activo" ? "Activo" : "Pagado"}
                    </Badge>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {prestamo.pagos.length} abono(s)
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAbonandoId(prestamo.id)}
                      >
                        <Receipt className="size-3.5" />
                        Abonos
                      </Button>
                      {editable && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar préstamo de ${prestamo.socio}`}
                            onClick={() => setEditandoId(prestamo.id)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          {eliminandoId === prestamo.id ? (
                            <span className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => borrar(prestamo.id)}
                                disabled={enviando}
                              >
                                {enviando && <Loader2 className="size-3.5 animate-spin" />}
                                Sí
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setEliminandoId(null)}
                                disabled={enviando}
                              >
                                No
                              </Button>
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Eliminar préstamo de ${prestamo.socio}`}
                              onClick={() => setEliminandoId(prestamo.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {creando && (
        <PrestamoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setCreando(false);
          }}
          periodoId={vista.periodo.id}
          socios={vista.socios}
        />
      )}

      {prestamoEditando && (
        <PrestamoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setEditandoId(null);
          }}
          periodoId={vista.periodo.id}
          socios={vista.socios}
          prestamo={prestamoEditando}
        />
      )}

      {prestamoAbonando && (
        <PagoPrestamoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setAbonandoId(null);
          }}
          prestamo={prestamoAbonando}
          editable={editable}
        />
      )}
    </div>
  );
}
