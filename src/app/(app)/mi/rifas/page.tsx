import { CalendarDays, Info, Ticket, Trophy, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { formatFechaCorta } from "@/lib/periods";
import { requireSocio } from "@/lib/session";
import { cargarRifas, rifasDelSocio } from "@/modules/rifas/queries";

export const metadata: Metadata = {
  title: "Mis boletas",
};

type MiRifasPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function MiRifasPage({ searchParams }: MiRifasPageProps) {
  const session = await requireSocio();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarRifas(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Mis boletas"
          icon={Ticket}
          title="Tus boletas de rifa"
          description="Números asignados, estado de pago y resultados."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Todavía no hay un periodo activo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando el administrador cree una rifa verás aquí tus boletas.
          </p>
        </div>
      </div>
    );
  }

  const socioId = session.user.socioId;
  const rifas = socioId ? rifasDelSocio(vista, socioId) : [];
  const propias = rifas.flatMap((rifa) =>
    rifa.boletas
      .filter((boleta) => boleta.socioId === socioId)
      .map((boleta) => ({ ...boleta, rifa })),
  );
  const pagadas = propias.filter((boleta) => boleta.pagada).length;
  const pendientes = propias.length - pagadas;
  const debe = propias
    .filter((boleta) => !boleta.pagada)
    .reduce((total, boleta) => total + boleta.rifa.valorBoleta, 0);
  const ganancia = rifas.reduce((total, rifa) => total + rifa.gananciaPorSocio, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Mis boletas"
        icon={Ticket}
        title="Tus boletas de rifa"
        description="Cada rifa reparte los 100 números entre los socios. Aquí ves tus boletas, lo que debes y los resultados."
        actions={
          <Badge variant="outline" className="h-8 px-2.5">
            {vista.periodo.nombre}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tus boletas"
          value={formatNumber(propias.length)}
          hint={`En ${formatNumber(rifas.length)} rifa(s)`}
          icon={Ticket}
          tone="olive"
        />
        <StatCard
          label="Boletas pagadas"
          value={formatNumber(pagadas)}
          hint={`${formatNumber(pendientes)} pendiente(s)`}
          icon={Wallet}
          tone="brown"
        />
        <StatCard
          label="Saldo por pagar"
          value={formatCOP(debe)}
          hint="Boletas aún sin pagar"
          icon={Wallet}
        />
        <StatCard
          label="Ganancia que te corresponde"
          value={formatCOP(ganancia)}
          hint="Reparto igual entre socios activos"
          icon={Trophy}
        />
      </div>

      {rifas.length === 0 ? (
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">No tienes boletas en este periodo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando el administrador cree una rifa, tus números aparecerán aquí.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {rifas.map((rifa) => {
            const mias = rifa.boletas.filter((boleta) => boleta.socioId === socioId);
            const miasPagadas = mias.filter((boleta) => boleta.pagada).length;
            const miDebe = (mias.length - miasPagadas) * rifa.valorBoleta;
            const ganadora = mias.some((boleta) => boleta.numero === rifa.numeroGanador);

            return (
              <article key={rifa.id} className="rounded-xl bg-card p-4 ring-1 ring-border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-semibold">{rifa.nombre}</h3>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="size-3.5" />
                      {formatFechaCorta(rifa.fecha)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={rifa.estado === "abierta" ? "secondary" : "outline"}>
                      {rifa.estado === "abierta" ? "Abierta" : "Cerrada"}
                    </Badge>
                    {ganadora && (
                      <Badge variant="secondary" className="gap-1">
                        <Trophy className="size-3" />
                        ¡Ganaste!
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {mias.map((boleta) => (
                    <span
                      key={boleta.numero}
                      className={`money inline-flex items-center gap-1 rounded-md border px-2 py-1 text-sm font-semibold ${
                        boleta.pagada
                          ? "border-primary/40 bg-primary/10"
                          : "border-dashed border-border bg-background/40 text-muted-foreground"
                      } ${boleta.numero === rifa.numeroGanador ? "ring-2 ring-secondary" : ""}`}
                    >
                      {boleta.numero}
                      <span className="text-[10px] font-normal">
                        {boleta.pagada ? "pagada" : "pendiente"}
                      </span>
                    </span>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Premio
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.premio)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Debes
                    </p>
                    <p className="money font-semibold">{formatCOP(miDebe)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Te corresponde
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.gananciaPorSocio)}</p>
                  </div>
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  {rifa.numeroGanador
                    ? `Número ganador: ${rifa.numeroGanador}${rifa.socioGanador ? ` · ${rifa.socioGanador}` : ""}`
                    : "El número ganador se registra al cerrar la rifa."}
                </p>
              </article>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Cada socio responde por sus boletas, las venda o no. La ganancia de la rifa se reparte por
        igual entre los socios activos al final del periodo.
      </div>
    </div>
  );
}
