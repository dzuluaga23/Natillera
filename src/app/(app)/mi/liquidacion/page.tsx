import { AlertTriangle, FileDown, Info, Percent, Scale, Ticket, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { LinkButton } from "@/components/common/link-button";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatCOP } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireSocio } from "@/lib/session";
import { cn } from "@/lib/utils";
import { cargarMiLiquidacion } from "@/modules/liquidacion/queries";

export const metadata: Metadata = {
  title: "Mi liquidación",
};

type MiLiquidacionPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

const ETIQUETA_ESTADO: Record<string, string> = {
  activo: "Activo",
  en_liquidacion: "En liquidación",
  cerrado: "Cerrado",
};

export default async function MiLiquidacionPage({ searchParams }: MiLiquidacionPageProps) {
  const session = await requireSocio();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);

  if (!periodo || !session.user.socioId) {
    return (
      <div>
        <PageHeader
          eyebrow="Mi liquidación"
          icon={Scale}
          title="Mi liquidación"
          description="La proyección de tu cierre de periodo."
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">
            {periodo ? "Tu cuenta no está vinculada a un socio" : "Todavía no hay periodos"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {periodo
              ? "Pídele al administrador que asocie tu usuario con tu registro de socio."
              : "Cuando el administrador cree el periodo podrás ver aquí tu liquidación."}
          </p>
        </div>
      </div>
    );
  }

  const vista = await cargarMiLiquidacion(periodo.id, session.user.socioId);

  if (!vista?.socio) {
    return (
      <div>
        <PageHeader
          eyebrow="Mi liquidación"
          icon={Scale}
          title="Mi liquidación"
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

  const socio = vista.socio;
  const total = socio.total;
  const retirado = socio.estado === "retirado";

  return (
    <div>
      <PageHeader
        eyebrow="Mi liquidación"
        icon={Scale}
        title="Mi liquidación"
        description={`Periodo ${vista.periodo.nombre} · número de polla ${socio.numeroPolla}. Tus ahorros más tu parte de las ganancias, menos tus deudas pendientes.`}
        actions={
          <>
            <Badge variant="outline" className="h-8 px-2.5">
              {ETIQUETA_ESTADO[vista.periodo.estado] ?? vista.periodo.estado}
            </Badge>
            <a
              href={`/api/pdf/estado-cuenta/${session.user.socioId}?periodo=${periodo.id}`}
              className={cn(buttonVariants({ variant: "default", size: "lg" }), "h-9")}
            >
              <FileDown className="size-4" />
              Descargar PDF
            </a>
          </>
        }
      />

      {vista.esProyeccion && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Proyección con las cuotas vencidas al {vista.hoy}. El valor final se calcula al cerrar el
          periodo, cuando todas las cuotas del año estén vencidas.
        </p>
      )}

      {retirado && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Estás retirado(a) de este periodo: conservas tus ahorros y tus deudas, pero no participas
          del reparto de ganancias comunes.
        </p>
      )}

      <section
        className={cn(
          "rounded-xl p-5 ring-1",
          total < 0 ? "bg-destructive/10 ring-destructive/30" : "bg-card ring-border",
        )}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {total < 0 ? "Saldo en contra" : "Total a recibir"}
        </p>
        <p
          className={cn(
            "money mt-1 font-heading text-3xl font-semibold",
            total < 0 && "text-destructive",
          )}
        >
          {formatCOP(total)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatCOP(socio.ahorros)} de ahorros + {formatCOP(socio.parteGanancias)} de ganancias −{" "}
          {formatCOP(socio.deudas)} de deudas.
        </p>
      </section>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Ahorros acumulados"
          value={formatCOP(socio.ahorros)}
          hint="Tus pagos de ahorro registrados"
          icon={Wallet}
          tone="olive"
        />
        <StatCard
          label="Parte de ganancias"
          value={formatCOP(socio.parteGanancias)}
          hint={retirado ? "No aplica a socios retirados" : "Reparto igual entre socios activos"}
          icon={Percent}
          tone="brown"
        />
        <StatCard
          label="Deudas pendientes"
          value={formatCOP(socio.deudas)}
          hint="Se descuentan de tu liquidación"
          icon={AlertTriangle}
          tone={socio.deudas > 0 ? "clay" : "default"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl bg-card p-4 ring-1 ring-border">
          <div className="flex items-center gap-2">
            <Ticket className="size-4 text-secondary" />
            <h3 className="font-heading text-base font-semibold">Detalle de tus deudas</h3>
          </div>

          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Ahorro sin pagar</dt>
              <dd className="money font-medium">{formatCOP(socio.deudaAhorro)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Polla sin pagar</dt>
              <dd className="money font-medium">{formatCOP(socio.deudaPolla)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mora pendiente</dt>
              <dd className="money font-medium">{formatCOP(socio.deudaMora)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Saldo de préstamos</dt>
              <dd className="money font-medium">{formatCOP(socio.deudaPrestamos)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Boletas de rifa sin pagar</dt>
              <dd className="money font-medium">{formatCOP(socio.deudaRifas)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5">
              <dt className="font-semibold">Total</dt>
              <dd className="money font-semibold">{formatCOP(socio.deudas)}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl bg-card p-4 ring-1 ring-border">
          <div className="flex items-center gap-2">
            <Scale className="size-4 text-secondary" />
            <h3 className="font-heading text-base font-semibold">Cómo se calcula</h3>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Ahorros:</span> todo lo que pagaste
              durante el periodo.
            </li>
            <li>
              <span className="font-medium text-foreground">Ganancias comunes:</span> mora, ganancia
              de polla y rifas e intereses de préstamos, repartidos por igual entre los socios
              activos.
            </li>
            <li>
              <span className="font-medium text-foreground">Deudas:</span> ahorro, polla, mora,
              préstamos y boletas de rifa pendientes.
            </li>
            <li>Los premios de polla no se suman aquí: ya se pagaron en su mes.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href="/mi/ahorros" variant="outline" size="sm">
              Ver mis ahorros
            </LinkButton>
            <LinkButton href="/mi/prestamos" variant="outline" size="sm">
              Ver mis préstamos
            </LinkButton>
          </div>
        </section>
      </div>

      <p className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Esta vista es informativa y de solo lectura. Si ves un valor distinto al que esperabas,
        escríbele al administrador; todos los cambios quedan en auditoría.
      </p>
    </div>
  );
}
