"use client";

import { AlertTriangle, CheckCircle2, Clock, Info, LayoutGrid, List, Wallet } from "lucide-react";
import { useState } from "react";
import { CuotaDialog } from "@/components/ahorros/cuota-dialog";
import { StatCard } from "@/components/common/stat-card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCOP, formatCOPCompacto, formatNumber } from "@/lib/money";
import { formatFechaCorta } from "@/lib/periods";
import { cn } from "@/lib/utils";
import { type EstadoCuota, ETIQUETA_ESTADO } from "@/modules/ahorros/domain/estado-cuota";
import type {
  ConfiguracionAhorro,
  CuotaVista,
  ResumenAhorros,
  SocioAhorro,
  TotalMes,
} from "@/modules/ahorros/queries";

type MatrizAhorrosProps = {
  periodoId: string;
  socios: SocioAhorro[];
  meses: { mes: number; nombre: string; fechaLimite: string }[];
  totalesPorMes: TotalMes[];
  resumen: ResumenAhorros;
  configuracion: ConfiguracionAhorro;
  hoy: string;
  editable: boolean;
};

const ESTILOS_ESTADO: Record<EstadoCuota, string> = {
  a_tiempo: "bg-state-ontime text-state-ontime-foreground hover:brightness-95",
  con_mora: "bg-state-late text-state-late-foreground hover:brightness-95",
  parcial: "bg-state-partial text-state-partial-foreground hover:brightness-95",
  pendiente: "bg-state-unpaid text-state-unpaid-foreground hover:brightness-95",
  programada: "bg-muted/70 text-muted-foreground hover:bg-muted",
  retirado: "bg-state-retired text-state-retired-foreground hover:brightness-95",
};

const ETIQUETA_CORTA: Record<EstadoCuota, string> = {
  a_tiempo: "✓",
  con_mora: "✓",
  parcial: "Parcial",
  pendiente: "Debe",
  programada: "—",
  retirado: "Ret.",
};

const LEYENDA: { estado: EstadoCuota; etiqueta: string }[] = [
  { estado: "a_tiempo", etiqueta: "Pagó a tiempo" },
  { estado: "con_mora", etiqueta: "Pagó con mora" },
  { estado: "parcial", etiqueta: "Pago parcial" },
  { estado: "pendiente", etiqueta: "No ha pagado" },
  { estado: "programada", etiqueta: "Aún no vence" },
  { estado: "retirado", etiqueta: "Retirado" },
];

const PRIORIDAD: Record<EstadoCuota, number> = {
  pendiente: 0,
  parcial: 1,
  con_mora: 2,
  programada: 3,
  a_tiempo: 4,
  retirado: 5,
};

function mesDelPeriodo(meses: MatrizAhorrosProps["meses"], hoy: string): number {
  const indice = meses.findIndex((mes) => mes.fechaLimite >= hoy);
  return indice === -1 ? (meses[meses.length - 1]?.mes ?? 1) : meses[indice].mes;
}

function detalleCuota(cuota: CuotaVista): string {
  const partes = [`${cuota.nombreMes}: ${ETIQUETA_ESTADO[cuota.estado]}`];

  if (cuota.valorPagado > 0) {
    partes.push(`pagó ${formatCOP(cuota.valorPagado)}`);
  }

  if (cuota.fechaPago) {
    partes.push(`el ${formatFechaCorta(cuota.fechaPago)}`);
  }

  if (cuota.moraFinal > 0) {
    partes.push(`mora ${formatCOP(cuota.moraFinal)}`);
  }

  return partes.join(", ");
}

export function MatrizAhorros({
  periodoId,
  socios,
  meses,
  totalesPorMes,
  resumen,
  configuracion,
  hoy,
  editable,
}: MatrizAhorrosProps) {
  const [seleccion, setSeleccion] = useState<{ socio: SocioAhorro; cuota: CuotaVista } | null>(
    null,
  );
  const [mesSeleccionado, setMesSeleccionado] = useState(() => mesDelPeriodo(meses, hoy));

  const totalCuotas = socios.length * meses.length;
  const cuotasPagadasMes = totalesPorMes.find((mes) => mes.mes === mesSeleccionado);
  const sociosDelMes = socios
    .map((socio) => ({ socio, cuota: socio.cuotas[mesSeleccionado - 1] }))
    .sort((a, b) => {
      const diferencia = PRIORIDAD[a.cuota.estado] - PRIORIDAD[b.cuota.estado];
      return diferencia !== 0 ? diferencia : a.socio.numeroPolla.localeCompare(b.socio.numeroPolla);
    });

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Ahorro recaudado"
          value={formatCOP(resumen.totalRecaudado)}
          hint={`de ${formatCOP(resumen.totalEsperado)} esperados`}
          icon={Wallet}
          tone="olive"
        />
        <StatCard
          label="Mora recaudada"
          value={formatCOP(resumen.totalMoraRecaudada)}
          hint={`${formatCOP(resumen.totalMoraPendiente)} por cobrar`}
          icon={AlertTriangle}
          tone="brown"
        />
        <StatCard
          label="Cuotas pagadas"
          value={`${formatNumber(resumen.cuotasPagadas)} de ${formatNumber(totalCuotas)}`}
          hint="A tiempo o con mora"
          icon={CheckCircle2}
        />
        <StatCard
          label="Cuotas vencidas"
          value={formatNumber(resumen.cuotasVencidas)}
          hint={resumen.cuotasVencidas > 0 ? "Requieren seguimiento" : "Todo al día"}
          icon={Clock}
          tone={resumen.cuotasVencidas > 0 ? "clay" : "default"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-card px-4 py-3 text-xs ring-1 ring-border">
        <span className="font-medium text-foreground">Estados:</span>
        {LEYENDA.map(({ estado, etiqueta }) => (
          <span key={estado} className="flex items-center gap-1.5 text-muted-foreground">
            <span className={cn("size-2.5 rounded-full", ESTILOS_ESTADO[estado])} />
            {etiqueta}
          </span>
        ))}
      </div>

      <Tabs defaultValue="matriz">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="grid h-9 w-full grid-cols-2 sm:w-64">
            <TabsTrigger value="matriz">
              <LayoutGrid className="size-3.5" />
              Matriz
            </TabsTrigger>
            <TabsTrigger value="mes">
              <List className="size-3.5" />
              Por mes
            </TabsTrigger>
          </TabsList>
          <p className="text-xs text-muted-foreground">
            {editable
              ? "Toca una celda para registrar o corregir el pago."
              : "Periodo de solo lectura: puedes consultar, no editar."}
          </p>
        </div>

        <TabsContent value="matriz" className="mt-3">
          <div className="relative overflow-x-auto rounded-xl bg-card ring-1 ring-border">
            <table className="w-full min-w-[980px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs">
                  <th className="sticky left-0 z-20 min-w-44 bg-muted/50 px-3 py-2 text-left font-semibold">
                    Socio
                  </th>
                  {meses.map((mes) => (
                    <th key={mes.mes} className="px-1 py-2 text-center font-semibold">
                      <span className="block">{mes.nombre.slice(0, 3)}</span>
                      <span className="money block text-[10px] font-normal text-muted-foreground">
                        {Number(mes.fechaLimite.slice(8, 10))}
                      </span>
                    </th>
                  ))}
                  <th className="min-w-24 px-2 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {socios.map((socio) => (
                  <tr key={socio.socioId} className="border-b border-border/60 last:border-0">
                    <td className="sticky left-0 z-10 bg-card px-3 py-1.5">
                      <span className="flex items-center gap-2">
                        <span className="money flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary/10 text-[11px] font-semibold text-secondary">
                          {socio.numeroPolla}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium">{socio.nombre}</span>
                          <span className="block text-[10px] text-muted-foreground">
                            {socio.estado === "retirado" ? "Retirado" : "Activo"}
                          </span>
                        </span>
                      </span>
                    </td>

                    {socio.cuotas.map((cuota) => (
                      <td key={cuota.mes} className="p-0.5">
                        <button
                          type="button"
                          onClick={() => setSeleccion({ socio, cuota })}
                          aria-label={`${socio.nombre}, ${detalleCuota(cuota)}. Abrir cuota.`}
                          title={detalleCuota(cuota)}
                          className={cn(
                            "flex h-10 w-full flex-col items-center justify-center rounded-md px-1 transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                            ESTILOS_ESTADO[cuota.estado],
                          )}
                        >
                          <span className="text-[11px] font-semibold leading-none">
                            {ETIQUETA_CORTA[cuota.estado]}
                          </span>
                          {cuota.valorPagado > 0 && (
                            <span className="money mt-0.5 text-[9px] leading-none opacity-80">
                              {formatCOPCompacto(cuota.valorPagado)}
                            </span>
                          )}
                        </button>
                      </td>
                    ))}

                    <td className="money px-2 py-1.5 text-right text-xs font-semibold">
                      {formatCOP(socio.totalAhorrado)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/40 text-xs">
                  <td className="sticky left-0 z-10 bg-muted/40 px-3 py-2 font-semibold">
                    Recaudado del mes
                  </td>
                  {totalesPorMes.map((mes) => (
                    <td
                      key={mes.mes}
                      className="money px-1 py-2 text-center font-medium"
                      title={`${mes.nombreMes}: ${formatCOP(mes.recaudado)} de ${formatCOP(mes.esperado)}`}
                    >
                      {formatCOPCompacto(mes.recaudado)}
                    </td>
                  ))}
                  <td className="money px-2 py-2 text-right font-semibold">
                    {formatCOPCompacto(resumen.totalRecaudado)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="mes" className="mt-3">
          <div className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="font-heading text-lg font-semibold">
                  {meses[mesSeleccionado - 1]?.nombre}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Vence el {formatFechaCorta(meses[mesSeleccionado - 1]?.fechaLimite ?? hoy)} ·
                  pagaron {cuotasPagadasMes?.cuotasPagadas ?? 0} de {socios.length}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-1 sm:grid-cols-6">
                {meses.map((mes) => (
                  <button
                    key={mes.mes}
                    type="button"
                    onClick={() => setMesSeleccionado(mes.mes)}
                    aria-pressed={mesSeleccionado === mes.mes}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                      mesSeleccionado === mes.mes
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-muted",
                    )}
                  >
                    {mes.nombre.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {sociosDelMes.map(({ socio, cuota }) => (
                <div
                  key={socio.socioId}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/60 p-3"
                >
                  <span className="money flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-xs font-semibold text-secondary">
                    {socio.numeroPolla}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">{socio.nombre}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          ESTILOS_ESTADO[cuota.estado],
                        )}
                      >
                        {ETIQUETA_ESTADO[cuota.estado]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {cuota.valorPagado > 0
                        ? `${formatCOP(cuota.valorPagado)} pagados${
                            cuota.fechaPago ? ` el ${formatFechaCorta(cuota.fechaPago)}` : ""
                          }`
                        : "Sin pago registrado"}
                      {cuota.moraFinal > 0
                        ? ` · mora ${formatCOP(cuota.moraFinal)}${
                            cuota.moraPagada ? " (pagada)" : " (pendiente)"
                          }`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSeleccion({ socio, cuota })}
                  >
                    {!editable ? "Ver" : cuota.fechaPago ? "Editar" : "Registrar pago"}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <p className="flex items-start gap-2 rounded-xl border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        La mora se calcula solo sobre el ahorro: con la configuración actual, la base es{" "}
        {formatCOP(configuracion.moraBase)} después de {configuracion.moraDiasBase} día(s) de
        gracia, más {formatCOP(configuracion.moraPorDia)} por cada día adicional. Siempre puedes
        sobrescribir el valor final.
      </p>

      {seleccion && (
        <CuotaDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setSeleccion(null);
          }}
          periodoId={periodoId}
          socio={seleccion.socio}
          cuota={seleccion.cuota}
          configuracion={configuracion}
          hoy={hoy}
          editable={editable}
        />
      )}
    </div>
  );
}
