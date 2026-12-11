import { AlertTriangle, CheckCircle2, Info, Scale, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { LinkButton } from "@/components/common/link-button";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCOP } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { formatFechaCorta } from "@/lib/periods";
import { requireSocio } from "@/lib/session";
import { cn } from "@/lib/utils";
import { type EstadoCuota, ETIQUETA_ESTADO } from "@/modules/ahorros/domain/estado-cuota";
import { cargarMisAhorros } from "@/modules/ahorros/queries";

export const metadata: Metadata = {
  title: "Mis ahorros",
};

type MisAhorrosPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

const ESTILO_ESTADO: Record<EstadoCuota, string> = {
  a_tiempo: "border-state-ontime bg-state-ontime text-state-ontime-foreground",
  con_mora: "border-state-late bg-state-late text-state-late-foreground",
  parcial: "border-state-partial bg-state-partial text-state-partial-foreground",
  pendiente: "border-state-unpaid bg-state-unpaid text-state-unpaid-foreground",
  programada: "border-border bg-muted text-muted-foreground",
  retirado: "border-state-retired bg-state-retired text-state-retired-foreground",
};

export default async function MisAhorrosPage({ searchParams }: MisAhorrosPageProps) {
  const session = await requireSocio();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);

  if (!periodo || !session.user.socioId) {
    return (
      <div>
        <PageHeader
          eyebrow="Mis ahorros"
          icon={Wallet}
          title="Mis ahorros"
          description="Tus cuotas del periodo, la mora y los totales."
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">
            {periodo ? "Tu cuenta no está vinculada a un socio" : "Todavía no hay periodos"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {periodo
              ? "Pídele al administrador que asocie tu usuario con tu registro de socio."
              : "Cuando el administrador cree el periodo podrás ver aquí tus cuotas."}
          </p>
        </div>
      </div>
    );
  }

  const { socio } = await cargarMisAhorros(periodo.id, session.user.socioId);

  if (!socio) {
    return (
      <div>
        <PageHeader
          eyebrow="Mis ahorros"
          icon={Wallet}
          title="Mis ahorros"
          description={`Periodo ${periodo.nombre}.`}
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">No haces parte de este periodo</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Si crees que es un error, escríbele al administrador. Puedes revisar la polla general
            mientras tanto.
          </p>
          <LinkButton href="/mi/polla" variant="outline" className="mt-4">
            Ver polla general
          </LinkButton>
        </div>
      </div>
    );
  }

  const avance = socio.cuotas.length > 0 ? (socio.cuotasPagadas / socio.cuotas.length) * 100 : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Mis ahorros"
        icon={Wallet}
        title="Mis ahorros"
        description={`Periodo ${periodo.nombre} · número de polla ${socio.numeroPolla}. Los pagos los registra el administrador; esta vista es de solo lectura.`}
        actions={
          <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 sm:inline-flex">
            <Wallet className="size-3.5" />
            {socio.totalAhorrado > 0 ? formatCOP(socio.totalAhorrado) : "Sin pagos"}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Ahorro acumulado"
          value={formatCOP(socio.totalAhorrado)}
          hint={`de ${formatCOP(socio.totalEsperado)} del periodo`}
          icon={Wallet}
          tone="olive"
        />
        <StatCard
          label="Saldo pendiente"
          value={formatCOP(socio.saldoPendiente)}
          hint={
            socio.cuotasVencidas > 0
              ? `${socio.cuotasVencidas} cuota(s) vencida(s)`
              : "Sin cuotas vencidas"
          }
          icon={AlertTriangle}
          tone={socio.cuotasVencidas > 0 ? "clay" : "default"}
        />
        <StatCard
          label="Mora pendiente"
          value={formatCOP(socio.totalMoraPendiente)}
          hint={`${formatCOP(socio.totalMoraPagada)} ya pagada`}
          icon={Scale}
          tone="brown"
        />
        <StatCard
          label="Cuotas pagadas"
          value={`${socio.cuotasPagadas} de ${socio.cuotas.length}`}
          hint="A tiempo o con mora"
          icon={CheckCircle2}
        />
      </div>

      <section className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-heading text-lg font-semibold">Avance del periodo</h3>
            <p className="text-xs text-muted-foreground">12 cuotas de diciembre a noviembre</p>
          </div>
          <span className="money text-sm font-medium">
            {socio.cuotasPagadas} de {socio.cuotas.length} cuotas
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(avance)}
          aria-label="Avance de cuotas pagadas"
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${avance}%` }}
          />
        </div>

        <div className="relative mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mes</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Cuota</TableHead>
                <TableHead className="text-right">Pagado</TableHead>
                <TableHead>Fecha de pago</TableHead>
                <TableHead className="text-right">Mora</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {socio.cuotas.map((cuota) => (
                <TableRow key={cuota.mes}>
                  <TableCell className="font-medium">{cuota.nombreMes}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatFechaCorta(cuota.fechaLimite)}
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        ESTILO_ESTADO[cuota.estado],
                      )}
                    >
                      {ETIQUETA_ESTADO[cuota.estado]}
                    </span>
                  </TableCell>
                  <TableCell className="money text-right">{formatCOP(cuota.valorAhorro)}</TableCell>
                  <TableCell className="money text-right font-medium">
                    {cuota.valorPagado > 0 ? formatCOP(cuota.valorPagado) : "—"}
                  </TableCell>
                  <TableCell className="text-xs">
                    {cuota.fechaPago ? formatFechaCorta(cuota.fechaPago) : "—"}
                  </TableCell>
                  <TableCell className="money text-right">
                    {cuota.moraFinal > 0 ? (
                      <span>
                        {formatCOP(cuota.moraFinal)}
                        <span className="block text-[10px] font-normal text-muted-foreground">
                          {cuota.moraPagada ? "Pagada" : "Pendiente"}
                        </span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          La mora solo aplica al ahorro. Si ves un valor distinto al que pagaste, escríbele al
          administrador para que lo corrija; todos los cambios quedan en auditoría.
        </p>
      </section>

      {socio.cuotas.some((cuota) => cuota.nota) && (
        <section className="mt-4 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
          <h3 className="font-heading text-base font-semibold">Observaciones</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {socio.cuotas
              .filter((cuota) => cuota.nota)
              .map((cuota) => (
                <li key={cuota.mes} className="flex gap-2">
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">
                    {cuota.nombreMes}:
                  </span>
                  <span className="text-foreground/80">{cuota.nota}</span>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}
