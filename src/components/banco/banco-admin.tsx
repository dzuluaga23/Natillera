"use client";

import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Banknote,
  Loader2,
  Pencil,
  Plus,
  Scale,
  Trash2,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { eliminarBolsillo, eliminarMovimiento } from "@/app/(app)/admin/banco/actions";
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
import type { BancoVista, BolsilloVista, MovimientoVista } from "@/modules/banco/queries";
import { AjusteSaldoDialog } from "./ajuste-saldo-dialog";
import { BolsilloDialog } from "./bolsillo-dialog";
import { MovimientoDialog } from "./movimiento-dialog";

type BancoAdminProps = {
  vista: BancoVista;
  editable: boolean;
};

const ETIQUETA_CONCEPTO: Record<string, string> = {
  ahorro: "Ahorro",
  polla: "Polla",
  rifa: "Rifa",
  mora: "Mora",
  prestamo: "Préstamo",
  premio: "Premio",
  gasto: "Gasto",
  ajuste: "Ajuste",
  otro: "Otro",
};

const ETIQUETA_TIPO_BOLSILLO: Record<BolsilloVista["tipo"], string> = {
  efectivo: "Efectivo",
  banco: "Banco",
  billetera: "Billetera",
  otro: "Otro",
};

function iconoTipo(tipo: MovimientoVista["tipo"]) {
  if (tipo === "ingreso") return <ArrowDownLeft className="size-3.5 text-state-ontime" />;
  if (tipo === "egreso") return <ArrowUpRight className="size-3.5 text-destructive" />;
  return <ArrowRightLeft className="size-3.5 text-secondary" />;
}

export function BancoAdmin({ vista, editable }: BancoAdminProps) {
  const router = useRouter();
  const [creandoBolsillo, setCreandoBolsillo] = useState(false);
  const [editandoBolsilloId, setEditandoBolsilloId] = useState<string | null>(null);
  const [ajustandoBolsilloId, setAjustandoBolsilloId] = useState<string | null>(null);
  const [eliminandoBolsilloId, setEliminandoBolsilloId] = useState<string | null>(null);
  const [creandoMovimiento, setCreandoMovimiento] = useState(false);
  const [eliminandoMovimientoId, setEliminandoMovimientoId] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const bolsilloEditando = editandoBolsilloId
    ? vista.bolsillos.find((bolsillo) => bolsillo.id === editandoBolsilloId)
    : null;
  const bolsilloAjustando = ajustandoBolsilloId
    ? vista.bolsillos.find((bolsillo) => bolsillo.id === ajustandoBolsilloId)
    : null;

  async function borrarBolsillo(bolsilloId: string) {
    setEnviando(true);
    const resultado = await eliminarBolsillo(bolsilloId);
    setEnviando(false);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Bolsillo eliminado");
    setEliminandoBolsilloId(null);
    router.refresh();
  }

  async function borrarMovimiento(movimientoId: string) {
    setEnviando(true);
    const resultado = await eliminarMovimiento(movimientoId);
    setEnviando(false);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Movimiento eliminado y saldos revertidos");
    setEliminandoMovimientoId(null);
    router.refresh();
  }

  const totalBolsillos = vista.bolsillos.reduce((total, bolsillo) => total + bolsillo.saldo, 0);

  return (
    <div className="space-y-6">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold">Bolsillos</h2>
            <p className="text-xs text-muted-foreground">
              Dónde está el dinero real. Total en bolsillos: {formatCOP(totalBolsillos)}.
            </p>
          </div>
          {editable && (
            <Button type="button" onClick={() => setCreandoBolsillo(true)} className="h-9">
              <Plus className="size-4" />
              Nuevo bolsillo
            </Button>
          )}
        </div>

        {vista.bolsillos.length === 0 ? (
          <div className="mt-4 rounded-xl bg-card p-6 text-center ring-1 ring-border">
            <Wallet className="mx-auto size-6 text-secondary" />
            <p className="mt-2 font-medium">Todavía no hay bolsillos</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {editable
                ? "Crea el primero para empezar a registrar el dinero real."
                : "El administrador aún no ha creado bolsillos para este periodo."}
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {vista.bolsillos.map((bolsillo) => (
              <article key={bolsillo.id} className="rounded-xl bg-card p-4 ring-1 ring-border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 font-heading text-base font-semibold">
                      <Banknote className="size-4 text-secondary" />
                      {bolsillo.nombre}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {ETIQUETA_TIPO_BOLSILLO[bolsillo.tipo]}
                    </p>
                  </div>
                  {!bolsillo.activo && <Badge variant="outline">Inactivo</Badge>}
                </div>

                <p className="money mt-3 font-heading text-2xl font-semibold">
                  {formatCOP(bolsillo.saldo)}
                </p>

                {bolsillo.nota && (
                  <p className="mt-1 text-xs text-muted-foreground">{bolsillo.nota}</p>
                )}

                {editable && (
                  <div className="mt-3 flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setAjustandoBolsilloId(bolsillo.id)}
                    >
                      <Scale className="size-3.5" />
                      Ajustar saldo
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Editar ${bolsillo.nombre}`}
                      onClick={() => setEditandoBolsilloId(bolsillo.id)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    {eliminandoBolsilloId === bolsillo.id ? (
                      <span className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => borrarBolsillo(bolsillo.id)}
                          disabled={enviando}
                        >
                          {enviando && <Loader2 className="size-3.5 animate-spin" />}
                          Sí
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEliminandoBolsilloId(null)}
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
                        aria-label={`Eliminar ${bolsillo.nombre}`}
                        onClick={() => setEliminandoBolsilloId(bolsillo.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold">Movimientos</h2>
            <p className="text-xs text-muted-foreground">
              Entradas, salidas y transferencias. Eliminar un movimiento revierte los saldos.
            </p>
          </div>
          {editable && vista.bolsillos.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreandoMovimiento(true)}
              className="h-9"
            >
              <Plus className="size-4" />
              Nuevo movimiento
            </Button>
          )}
        </div>

        {vista.movimientos.length === 0 ? (
          <div className="mt-4 rounded-xl bg-card p-6 text-center ring-1 ring-border">
            <ArrowRightLeft className="mx-auto size-6 text-secondary" />
            <p className="mt-2 font-medium">Sin movimientos todavía</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Registra la primera entrada o salida para conciliar el dinero real.
            </p>
          </div>
        ) : (
          <div className="relative mt-4 overflow-x-auto rounded-xl bg-card ring-1 ring-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Bolsillo</TableHead>
                  <TableHead>Concepto</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead>Detalle</TableHead>
                  {editable && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {vista.movimientos.map((movimiento) => (
                  <TableRow key={movimiento.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatFechaCorta(movimiento.fecha)}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1 text-xs font-medium capitalize">
                        {iconoTipo(movimiento.tipo)}
                        {movimiento.tipo}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{movimiento.bolsillo}</span>
                      {movimiento.bolsilloDestino && (
                        <span className="block text-[11px] text-muted-foreground">
                          → {movimiento.bolsilloDestino}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {ETIQUETA_CONCEPTO[movimiento.concepto] ?? movimiento.concepto}
                    </TableCell>
                    <TableCell
                      className={
                        movimiento.tipo === "egreso"
                          ? "money text-right font-medium text-destructive"
                          : "money text-right font-medium"
                      }
                    >
                      {movimiento.tipo === "egreso" ? "−" : ""}
                      {formatCOP(movimiento.monto)}
                    </TableCell>
                    <TableCell className="max-w-48 text-xs text-muted-foreground">
                      {[movimiento.referencia, movimiento.motivo].filter(Boolean).join(" · ") ||
                        "—"}
                    </TableCell>
                    {editable && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {eliminandoMovimientoId === movimiento.id ? (
                            <span className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => borrarMovimiento(movimiento.id)}
                                disabled={enviando}
                              >
                                {enviando && <Loader2 className="size-3.5 animate-spin" />}
                                Sí
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setEliminandoMovimientoId(null)}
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
                              aria-label="Eliminar movimiento"
                              onClick={() => setEliminandoMovimientoId(movimiento.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {creandoBolsillo && (
        <BolsilloDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setCreandoBolsillo(false);
          }}
          periodoId={vista.periodo.id}
        />
      )}

      {bolsilloEditando && (
        <BolsilloDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setEditandoBolsilloId(null);
          }}
          periodoId={vista.periodo.id}
          bolsillo={bolsilloEditando}
        />
      )}

      {bolsilloAjustando && (
        <AjusteSaldoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setAjustandoBolsilloId(null);
          }}
          bolsillo={bolsilloAjustando}
        />
      )}

      {creandoMovimiento && (
        <MovimientoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setCreandoMovimiento(false);
          }}
          periodoId={vista.periodo.id}
          bolsillos={vista.bolsillos}
        />
      )}
    </div>
  );
}
