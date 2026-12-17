"use client";

import { ArchiveRestore, Loader2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  type ResultadoRestauracion,
  restaurarMovimiento,
  restaurarPago,
  restaurarPagoPrestamo,
  restaurarPrestamo,
  restaurarRifa,
  restaurarSorteo,
} from "@/app/(app)/admin/auditoria/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCOP } from "@/lib/money";
import { formatFechaCorta, MESES_PERIODO } from "@/lib/periods";
import type { PapeleraGeneral as PapeleraGeneralDatos } from "@/modules/auditoria/queries";

type PapeleraGeneralProps = PapeleraGeneralDatos;

const ETIQUETA_CONCEPTO: Record<string, string> = {
  ahorro: "Ahorro",
  polla: "Polla",
  mora: "Mora",
  rifa: "Rifa",
  prestamo: "Préstamo",
  premio: "Premio",
  gasto: "Gasto",
  ajuste: "Ajuste",
  otro: "Otro",
};

const ETIQUETA_MOVIMIENTO: Record<string, string> = {
  ingreso: "Ingreso",
  egreso: "Egreso",
  transferencia: "Transferencia",
};

export function PapeleraGeneral({
  pagos,
  movimientos,
  sorteos,
  prestamos,
  pagosPrestamo,
  rifas,
}: PapeleraGeneralProps) {
  const router = useRouter();
  const [restaurando, setRestaurando] = useState<string | null>(null);
  const total =
    pagos.length +
    movimientos.length +
    sorteos.length +
    prestamos.length +
    pagosPrestamo.length +
    rifas.length;

  async function ejecutar(
    clave: string,
    accion: () => Promise<ResultadoRestauracion>,
    mensaje: string,
  ) {
    setRestaurando(clave);
    const resultado = await accion();
    setRestaurando(null);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success(mensaje);
    router.refresh();
  }

  function boton(clave: string, etiqueta: string, accion: () => void) {
    const cargando = restaurando === clave;

    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9"
        onClick={accion}
        disabled={restaurando !== null}
        aria-label={etiqueta}
      >
        {cargando ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <RotateCcw className="size-3.5" />
        )}
        Restaurar
      </Button>
    );
  }

  return (
    <section
      id="papelera-general"
      className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-lg font-semibold">
            <ArchiveRestore className="size-4 text-secondary" />
            Papelera general del periodo
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pagos, movimientos, sorteos, préstamos, abonos y rifas eliminados. Al restaurar se
            validan conflictos y se audita el cambio.
          </p>
        </div>
        <Badge variant="outline">{total} en papelera</Badge>
      </div>

      {total === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-border bg-background/60 p-5 text-center">
          <p className="text-sm font-medium">No hay más registros en la papelera</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Cuando elimines pagos, movimientos o rifas del periodo aparecerán aquí para
            recuperarlos.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-5">
          {pagos.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Pagos de ahorro y polla</h4>
                <Badge variant="outline">{pagos.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {pagos.map((pago) => (
                  <li
                    key={pago.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {pago.nombreSocio} · {ETIQUETA_CONCEPTO[pago.concepto] ?? pago.concepto} ·{" "}
                        <span className="money">{formatCOP(pago.monto)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pago.mes ? `${MESES_PERIODO[pago.mes - 1] ?? `Mes ${pago.mes}`} · ` : ""}
                        Pagado el {formatFechaCorta(pago.fechaPago)} · Eliminado el{" "}
                        {pago.eliminadoEl}
                        {pago.nota ? ` · ${pago.nota}` : ""}
                      </p>
                    </div>
                    {boton(`pago:${pago.id}`, `Restaurar pago de ${pago.nombreSocio}`, () =>
                      ejecutar(`pago:${pago.id}`, () => restaurarPago(pago.id), "Pago restaurado"),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {movimientos.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Movimientos de banco</h4>
                <Badge variant="outline">{movimientos.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {movimientos.map((movimiento) => (
                  <li
                    key={movimiento.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {ETIQUETA_MOVIMIENTO[movimiento.tipo] ?? movimiento.tipo} de{" "}
                        <span className="money">{formatCOP(movimiento.monto)}</span> ·{" "}
                        {ETIQUETA_CONCEPTO[movimiento.concepto] ?? movimiento.concepto}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {movimiento.tipo === "transferencia"
                          ? `De ${movimiento.bolsillo} a ${movimiento.bolsilloDestino}`
                          : `En ${movimiento.bolsillo}`}{" "}
                        · {formatFechaCorta(movimiento.fecha)} · Eliminado el{" "}
                        {movimiento.eliminadoEl}
                        {movimiento.motivo ? ` · ${movimiento.motivo}` : ""}
                      </p>
                    </div>
                    {boton(
                      `movimiento:${movimiento.id}`,
                      `Restaurar movimiento de ${formatCOP(movimiento.monto)}`,
                      () =>
                        ejecutar(
                          `movimiento:${movimiento.id}`,
                          () => restaurarMovimiento(movimiento.id),
                          "Movimiento restaurado",
                        ),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sorteos.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Sorteos de polla</h4>
                <Badge variant="outline">{sorteos.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {sorteos.map((sorteo) => (
                  <li
                    key={sorteo.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {sorteo.nombreMes} · Número {sorteo.numeroLoteria ?? "sin registrar"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Recaudo {formatCOP(sorteo.recaudo)} · Premio {formatCOP(sorteo.premio)} ·
                        Ganancia {formatCOP(sorteo.ganancia)} · Eliminado el {sorteo.eliminadoEl}
                      </p>
                    </div>
                    {boton(`sorteo:${sorteo.id}`, `Restaurar sorteo de ${sorteo.nombreMes}`, () =>
                      ejecutar(
                        `sorteo:${sorteo.id}`,
                        () => restaurarSorteo(sorteo.id),
                        "Sorteo restaurado",
                      ),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {prestamos.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Préstamos</h4>
                <Badge variant="outline">{prestamos.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {prestamos.map((prestamo) => (
                  <li
                    key={prestamo.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {prestamo.nombreSocio} · Préstamo de{" "}
                        <span className="money">{formatCOP(prestamo.monto)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Saldo {formatCOP(prestamo.saldoCapital)} · {prestamo.tasaMensual}% mensual ·
                        Desembolso {formatFechaCorta(prestamo.fechaDesembolso)} · Eliminado el{" "}
                        {prestamo.eliminadoEl}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Se restauran también los abonos eliminados junto con el préstamo.
                      </p>
                    </div>
                    {boton(
                      `prestamo:${prestamo.id}`,
                      `Restaurar préstamo de ${prestamo.nombreSocio}`,
                      () =>
                        ejecutar(
                          `prestamo:${prestamo.id}`,
                          () => restaurarPrestamo(prestamo.id),
                          "Préstamo restaurado",
                        ),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pagosPrestamo.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Abonos de préstamo</h4>
                <Badge variant="outline">{pagosPrestamo.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {pagosPrestamo.map((pago) => (
                  <li
                    key={pago.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {pago.nombreSocio} · Préstamo de{" "}
                        <span className="money">{formatCOP(pago.montoPrestamo)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Interés {formatCOP(pago.interes)} · Capital {formatCOP(pago.capital)} ·
                        Fecha {formatFechaCorta(pago.fecha)} · Eliminado el {pago.eliminadoEl}
                      </p>
                    </div>
                    {boton(
                      `pago-prestamo:${pago.id}`,
                      `Restaurar abono de ${pago.nombreSocio}`,
                      () =>
                        ejecutar(
                          `pago-prestamo:${pago.id}`,
                          () => restaurarPagoPrestamo(pago.id),
                          "Abono restaurado",
                        ),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rifas.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Rifas</h4>
                <Badge variant="outline">{rifas.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {rifas.map((rifa) => (
                  <li
                    key={rifa.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {rifa.nombre} · Premio{" "}
                        <span className="money">{formatCOP(rifa.premio)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Ganancia {formatCOP(rifa.ganancia)} · {rifa.boletasRestaurables} boleta(s)
                        por restaurar · Fecha {formatFechaCorta(rifa.fecha)} · Eliminada el{" "}
                        {rifa.eliminadoEl}
                      </p>
                    </div>
                    {boton(`rifa:${rifa.id}`, `Restaurar rifa ${rifa.nombre}`, () =>
                      ejecutar(`rifa:${rifa.id}`, () => restaurarRifa(rifa.id), "Rifa restaurada"),
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
