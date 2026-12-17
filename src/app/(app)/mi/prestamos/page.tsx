import { CalendarDays, HandCoins, Info, Percent, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { LinkButton } from "@/components/common/link-button";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { formatFechaCorta } from "@/lib/periods";
import { requireSocio } from "@/lib/session";
import { cargarPrestamos } from "@/modules/prestamos/queries";

export const metadata: Metadata = {
  title: "Mis préstamos",
};

type MisPrestamosPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function MisPrestamosPage({ searchParams }: MisPrestamosPageProps) {
  const session = await requireSocio();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);

  if (!periodo || !session.user.socioId) {
    return (
      <div>
        <PageHeader
          eyebrow="Mis préstamos"
          icon={HandCoins}
          title="Mis préstamos"
          description="Tu saldo, los intereses y el historial de abonos."
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">
            {periodo ? "Tu cuenta no está vinculada a un socio" : "Todavía no hay periodos"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {periodo
              ? "Pídele al administrador que asocie tu usuario con tu registro de socio."
              : "Cuando el administrador cree el periodo podrás ver aquí tus préstamos."}
          </p>
        </div>
      </div>
    );
  }

  const vista = await cargarPrestamos(periodo.id, { socioId: session.user.socioId });

  if (!vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Mis préstamos"
          icon={HandCoins}
          title="Mis préstamos"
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

  const resumen = vista.resumen;

  return (
    <div>
      <PageHeader
        eyebrow="Mis préstamos"
        icon={HandCoins}
        title="Mis préstamos"
        description={`Periodo ${vista.periodo.nombre}. Los abonos los registra el administrador; esta vista es de solo lectura.`}
        actions={
          <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 sm:inline-flex">
            <HandCoins className="size-3.5" />
            {resumen.activos > 0 ? `${resumen.activos} activo(s)` : "Sin deuda"}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saldo de capital"
          value={formatCOP(resumen.cartera)}
          hint={`${formatNumber(resumen.totalPrestamos)} préstamo(s) en el periodo`}
          icon={HandCoins}
          tone={resumen.cartera > 0 ? "clay" : "olive"}
        />
        <StatCard
          label="Interés sugerido del mes"
          value={formatCOP(resumen.interesSugerido)}
          hint="Sobre el saldo de cada préstamo"
          icon={Percent}
          tone="brown"
        />
        <StatCard
          label="Intereses pagados"
          value={formatCOP(resumen.interesesCobrados)}
          hint={`${formatCOP(resumen.capitalRecuperado)} de capital devuelto`}
          icon={Wallet}
        />
        <StatCard
          label="Préstamos pagados"
          value={`${resumen.pagados} de ${resumen.totalPrestamos}`}
          hint={resumen.activos > 0 ? `${resumen.activos} todavía activo(s)` : "Todo al día"}
          icon={Receipt}
        />
      </div>

      {vista.prestamos.length === 0 ? (
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <HandCoins className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">No tienes préstamos en este periodo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando la natillera te desembolse un préstamo verás aquí el saldo y los abonos.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {vista.prestamos.map((prestamo) => (
            <article key={prestamo.id} className="rounded-xl bg-card p-4 ring-1 ring-border">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-heading text-base font-semibold">
                    {formatCOP(prestamo.monto)} al {prestamo.tasaMensual}% mensual
                  </h3>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    Desembolso {formatFechaCorta(prestamo.fechaDesembolso)}
                  </p>
                </div>
                <Badge variant={prestamo.estado === "activo" ? "secondary" : "outline"}>
                  {prestamo.estado === "activo" ? "Activo" : "Pagado"}
                </Badge>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Saldo</p>
                  <p className="money font-semibold">{formatCOP(prestamo.saldoCapital)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Interés del mes
                  </p>
                  <p className="money font-semibold">{formatCOP(prestamo.interesSugerido)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Interés pagado
                  </p>
                  <p className="money font-semibold">{formatCOP(prestamo.interesPagado)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Capital pagado
                  </p>
                  <p className="money font-semibold">{formatCOP(prestamo.capitalPagado)}</p>
                </div>
              </div>

              {prestamo.nota && (
                <p className="mt-2 text-xs text-muted-foreground">{prestamo.nota}</p>
              )}

              <div className="mt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Abonos
                </p>
                {prestamo.pagos.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Aún no hay abonos registrados.
                  </p>
                ) : (
                  <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
                    {prestamo.pagos.map((pago) => (
                      <li
                        key={pago.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">{formatCOP(pago.total)}</p>
                          <p className="text-[11px] text-muted-foreground">
                            Interés {formatCOP(pago.interes)} · capital {formatCOP(pago.capital)}
                            {pago.nota ? ` · ${pago.nota}` : ""}
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatFechaCorta(pago.fecha)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Si ves un saldo distinto al que esperabas, escríbele al administrador. Todos los cambios
        quedan registrados en auditoría.
      </p>
    </div>
  );
}
