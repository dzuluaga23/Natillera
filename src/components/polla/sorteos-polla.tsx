"use client";

import { CircleDollarSign, Pencil } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCOP } from "@/lib/money";
import { formatFechaCorta } from "@/lib/periods";
import type { SocioPolla, SorteoVista } from "@/modules/polla/queries";
import { SorteoDialog } from "./sorteo-dialog";

type SorteosPollaProps = {
  periodoId: string;
  sorteos: SorteoVista[];
  socios: SocioPolla[];
  editable: boolean;
  valorPolla: number;
};

export function SorteosPolla({
  periodoId,
  sorteos,
  socios,
  editable,
  valorPolla,
}: SorteosPollaProps) {
  const [seleccionado, setSeleccionado] = useState<SorteoVista | null>(null);

  const totales = sorteos.reduce(
    (acumulado, sorteo) => {
      if (!sorteo.guardado) return acumulado;

      return {
        recaudo: acumulado.recaudo + sorteo.recaudo,
        premio: acumulado.premio + sorteo.premio,
        ganancia: acumulado.ganancia + sorteo.ganancia,
      };
    },
    { recaudo: 0, premio: 0, ganancia: 0 },
  );

  return (
    <section className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-heading text-lg font-semibold">Sorteos del periodo</h3>
          <p className="text-xs text-muted-foreground">
            Un resultado por mes. El ganador sale de las dos últimas cifras de la Lotería de
            Medellín.
          </p>
        </div>
        <Badge variant="outline">
          {sorteos.filter((sorteo) => sorteo.jugado).length} de 12 jugados
        </Badge>
      </div>

      <div className="relative mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">
                Mes
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Fecha
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Número
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Ganador
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Al día
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Recaudo
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Premio
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Ganancia
              </th>
              {editable && (
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  <span className="sr-only">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {sorteos.map((sorteo) => (
              <tr key={sorteo.mes} className="border-t border-border/60">
                <td className="px-3 py-2 font-medium">{sorteo.nombreMes}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {formatFechaCorta(sorteo.fechaJuego)}
                </td>
                <td className="money px-3 py-2">
                  {sorteo.numeroLoteria ? (
                    <span className="font-semibold">{sorteo.numeroLoteria}</span>
                  ) : (
                    <Badge variant="outline">Pendiente</Badge>
                  )}
                </td>
                <td className="px-3 py-2">
                  {sorteo.socioGanador ? (
                    <span>
                      {sorteo.socioGanador}
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({sorteo.numeroGanador})
                      </span>
                    </span>
                  ) : sorteo.jugado ? (
                    <span className="text-muted-foreground">Nadie</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {sorteo.socioGanador ? (
                    <Badge variant={sorteo.estabaAlDia ? "secondary" : "outline"}>
                      {sorteo.estabaAlDia ? "Sí" : "No"}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="money px-3 py-2 text-right">
                  {sorteo.guardado ? formatCOP(sorteo.recaudo) : "—"}
                </td>
                <td className="money px-3 py-2 text-right">
                  {sorteo.guardado ? formatCOP(sorteo.premio) : "—"}
                </td>
                <td className="money px-3 py-2 text-right">
                  {sorteo.guardado ? formatCOP(sorteo.ganancia) : "—"}
                </td>
                {editable && (
                  <td className="px-3 py-2 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSeleccionado(sorteo)}
                    >
                      <Pencil className="size-3.5" />
                      {sorteo.guardado ? "Editar" : "Registrar"}
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-muted/40 text-xs">
            <tr className="border-t border-border">
              <td className="px-3 py-2 font-semibold" colSpan={5}>
                Totales de sorteos guardados
              </td>
              <td className="money px-3 py-2 text-right font-semibold">
                {formatCOP(totales.recaudo)}
              </td>
              <td className="money px-3 py-2 text-right font-semibold">
                {formatCOP(totales.premio)}
              </td>
              <td className="money px-3 py-2 text-right font-semibold">
                {formatCOP(totales.ganancia)}
              </td>
              {editable && <td />}
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
        <CircleDollarSign className="mt-0.5 size-3.5 shrink-0" />
        Valor de la polla: {formatCOP(valorPolla)} por socio al mes. La ganancia se reparte por
        igual entre los socios activos.
      </p>

      {seleccionado && (
        <SorteoDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setSeleccionado(null);
          }}
          periodoId={periodoId}
          sorteo={seleccionado}
          socios={socios}
          editable={editable}
        />
      )}
    </section>
  );
}
