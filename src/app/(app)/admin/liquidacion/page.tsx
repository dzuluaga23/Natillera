import {
  AlertTriangle,
  FileDown,
  FileSpreadsheet,
  FileText,
  Info,
  Percent,
  Scale,
  Ticket,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/common/stat-card";
import { EstadoPeriodo } from "@/components/configuracion/estado-periodo";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { cargarLiquidacion } from "@/modules/liquidacion/queries";

export const metadata: Metadata = {
  title: "Liquidación del periodo",
};

type LiquidacionPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

const ETIQUETA_ESTADO: Record<string, string> = {
  activo: "Activo",
  en_liquidacion: "En liquidación",
  cerrado: "Cerrado",
};

export default async function LiquidacionAdminPage({ searchParams }: LiquidacionPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarLiquidacion(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Liquidación"
          icon={Scale}
          title="Cierre del periodo"
          description="Ahorros, ganancias comunes y deudas para saber cuánto recibe cada socio."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea un periodo en Configuración para calcular la liquidación.
          </p>
        </div>
      </div>
    );
  }

  const { resumen, socios } = vista;
  const ganancias = resumen.ganancias;
  const deudas = resumen.deudas;

  return (
    <div>
      <PageHeader
        eyebrow="Liquidación"
        icon={Scale}
        title="Cierre del periodo"
        description="Ahorros acumulados + parte igual de las ganancias comunes − deudas pendientes. Los premios de polla no se suman: ya se pagaron en su mes."
        actions={
          <>
            <Badge variant="outline" className="h-8 px-2.5">
              {vista.periodo.nombre} ·{" "}
              {ETIQUETA_ESTADO[vista.periodo.estado] ?? vista.periodo.estado}
            </Badge>
            <a
              href={`/api/pdf/liquidacion?periodo=${vista.periodo.id}`}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-8")}
            >
              <FileText className="size-4" />
              Resumen PDF
            </a>
            <a
              href={`/api/exportar/liquidacion?periodo=${vista.periodo.id}`}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-8")}
            >
              <FileSpreadsheet className="size-4" />
              Exportar CSV
            </a>
          </>
        }
      />

      {vista.esProyeccion && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          El periodo está activo: esta es una proyección con las cuotas vencidas a hoy ({vista.hoy}
          ). Al pasar el periodo a liquidación se incluirán todas las cuotas pendientes del año.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total a entregar"
          value={formatCOP(resumen.totalAEntregar)}
          hint={`${formatNumber(resumen.sociosActivos)} socio(s) activo(s)`}
          icon={Scale}
          tone={resumen.totalAEntregar < 0 ? "clay" : "olive"}
        />
        <StatCard
          label="Ahorros acumulados"
          value={formatCOP(resumen.totalAhorros)}
          hint="Pagos de ahorro registrados"
          icon={Wallet}
          tone="brown"
        />
        <StatCard
          label="Ganancias a repartir"
          value={formatCOP(resumen.totalGanancias)}
          hint={`${formatCOP(resumen.parteGanancias)} por socio activo`}
          icon={Percent}
        />
        <StatCard
          label="Deudas pendientes"
          value={formatCOP(deudas.total)}
          hint="Se descuentan de la liquidación"
          icon={AlertTriangle}
          tone={deudas.total > 0 ? "clay" : "default"}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl bg-card p-4 ring-1 ring-border">
          <div className="flex items-center gap-2">
            <Percent className="size-4 text-secondary" />
            <h3 className="font-heading text-base font-semibold">Ganancias comunes</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Se reparten por igual solo entre los socios activos al cierre.
          </p>

          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mora recaudada</dt>
              <dd className="money font-medium">{formatCOP(ganancias.mora)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Ganancia de polla</dt>
              <dd className="money font-medium">{formatCOP(ganancias.polla)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Ganancia de rifas</dt>
              <dd className="money font-medium">{formatCOP(ganancias.rifas)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Intereses de préstamos</dt>
              <dd className="money font-medium">{formatCOP(ganancias.intereses)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5">
              <dt className="font-semibold">Total</dt>
              <dd className="money font-semibold">{formatCOP(resumen.totalGanancias)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                Parte por socio ({formatNumber(resumen.sociosActivos)})
              </dt>
              <dd className="money font-medium">{formatCOP(resumen.parteGanancias)}</dd>
            </div>
            {resumen.gananciasSinRepartir > 0 && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Sobrante sin repartir</dt>
                <dd className="money font-medium">{formatCOP(resumen.gananciasSinRepartir)}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-xl bg-card p-4 ring-1 ring-border">
          <div className="flex items-center gap-2">
            <Ticket className="size-4 text-secondary" />
            <h3 className="font-heading text-base font-semibold">Deudas pendientes</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Se descuentan a cada socio. La mora pendiente usa el valor guardado por el
            administrador.
          </p>

          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Ahorro sin pagar</dt>
              <dd className="money font-medium">{formatCOP(deudas.ahorro)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Polla sin pagar</dt>
              <dd className="money font-medium">{formatCOP(deudas.polla)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mora pendiente</dt>
              <dd className="money font-medium">{formatCOP(deudas.mora)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Saldo de préstamos</dt>
              <dd className="money font-medium">{formatCOP(deudas.prestamos)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Boletas de rifa sin pagar</dt>
              <dd className="money font-medium">{formatCOP(deudas.rifas)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5">
              <dt className="font-semibold">Total</dt>
              <dd className="money font-semibold">{formatCOP(deudas.total)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-heading text-base font-semibold">Estado del periodo</h3>
            <p className="mt-1 max-w-xl text-xs text-muted-foreground">
              En liquidación el periodo deja de ser editable. El cierre lo deja de solo lectura y la
              reapertura exige confirmación; cada cambio queda en auditoría.
            </p>
          </div>
          <Badge variant={vista.periodo.estado === "activo" ? "secondary" : "outline"}>
            {ETIQUETA_ESTADO[vista.periodo.estado] ?? vista.periodo.estado}
          </Badge>
        </div>
        <div className="mt-3">
          <EstadoPeriodo
            periodoId={vista.periodo.id}
            nombre={vista.periodo.nombre}
            estado={vista.periodo.estado}
          />
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-heading text-lg font-semibold">Liquidación por socio</h3>
            <p className="text-xs text-muted-foreground">
              {formatNumber(socios.length)} socio(s) en el periodo,{" "}
              {formatNumber(resumen.sociosRetirados)} retirado(s) sin derecho a ganancias.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-card ring-1 ring-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Socio</TableHead>
                <TableHead className="text-right">Ahorros</TableHead>
                <TableHead className="text-right">Ganancias</TableHead>
                <TableHead className="text-right">Deudas</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Estado de cuenta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {socios.map((socio) => (
                <TableRow key={socio.socioId}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                        {socio.numeroPolla}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{socio.nombre}</p>
                        {socio.estado === "retirado" && (
                          <p className="text-[11px] text-muted-foreground">Retirado</p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="money text-right">{formatCOP(socio.ahorros)}</TableCell>
                  <TableCell className="money text-right">
                    {formatCOP(socio.parteGanancias)}
                  </TableCell>
                  <TableCell className="money text-right">
                    <span className={socio.deudas > 0 ? "text-destructive" : undefined}>
                      {formatCOP(socio.deudas)}
                    </span>
                    {socio.deudas > 0 && (
                      <span className="block text-[11px] font-normal text-muted-foreground">
                        {[
                          socio.deudaAhorro > 0 ? `Ahorro ${formatCOP(socio.deudaAhorro)}` : null,
                          socio.deudaPolla > 0 ? `Polla ${formatCOP(socio.deudaPolla)}` : null,
                          socio.deudaMora > 0 ? `Mora ${formatCOP(socio.deudaMora)}` : null,
                          socio.deudaPrestamos > 0
                            ? `Préstamo ${formatCOP(socio.deudaPrestamos)}`
                            : null,
                          socio.deudaRifas > 0 ? `Rifa ${formatCOP(socio.deudaRifas)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "money text-right font-semibold",
                      socio.total < 0 && "text-destructive",
                    )}
                  >
                    {formatCOP(socio.total)}
                  </TableCell>
                  <TableCell className="text-right">
                    <a
                      href={`/api/pdf/estado-cuenta/${socio.socioId}?periodo=${vista.periodo.id}`}
                      aria-label={`Estado de cuenta PDF de ${socio.nombre}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8")}
                    >
                      <FileDown className="size-3.5" />
                      PDF
                    </a>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-semibold">Totales</TableCell>
                <TableCell className="money text-right font-semibold">
                  {formatCOP(resumen.totalAhorros)}
                </TableCell>
                <TableCell className="money text-right font-semibold">
                  {formatCOP(resumen.totalGananciasRepartidas)}
                </TableCell>
                <TableCell className="money text-right font-semibold">
                  {formatCOP(deudas.total)}
                </TableCell>
                <TableCell
                  className={cn(
                    "money text-right font-semibold",
                    resumen.totalAEntregar < 0 && "text-destructive",
                  )}
                >
                  {formatCOP(resumen.totalAEntregar)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </div>

        <p className="mt-3 flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Un total negativo significa que las deudas del socio superan sus ahorros y su parte de
          ganancias. El sobrante del reparto por redondeo queda registrado y no se entrega.
        </p>
      </section>
    </div>
  );
}
