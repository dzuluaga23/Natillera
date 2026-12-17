import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  HandCoins,
  Info,
  Scale,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import { BancoAdmin } from "@/components/banco/banco-admin";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { conciliacionCuadra } from "@/modules/banco/domain/conciliacion";
import { cargarBanco } from "@/modules/banco/queries";

export const metadata: Metadata = {
  title: "Banco y conciliación",
};

type BancoPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function BancoAdminPage({ searchParams }: BancoPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarBanco(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Banco"
          icon={Banknote}
          title="Bolsillos y conciliación"
          description="Organiza el dinero real y compáralo con lo registrado en la natillera."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea un periodo en Configuración para empezar a organizar el dinero.
          </p>
        </div>
      </div>
    );
  }

  const editable = vista.periodo.estado === "activo";
  const cuadra = conciliacionCuadra(vista.conciliacion.diferencia);
  const enBolsillos = vista.bolsillos.reduce((total, bolsillo) => total + bolsillo.saldo, 0);

  const ingresos = [
    { label: "Ahorros", value: vista.componentes.ahorros },
    { label: "Polla", value: vista.componentes.polla },
    { label: "Rifas pagadas", value: vista.componentes.rifas },
    { label: "Mora pagada", value: vista.componentes.mora },
    { label: "Intereses de préstamos", value: vista.componentes.intereses },
    { label: "Capital recuperado", value: vista.componentes.capitalRecuperado },
    { label: "Otros ingresos", value: vista.componentes.otrosIngresos },
  ];

  const egresos = [
    { label: "Premios de polla", value: vista.componentes.premiosPolla },
    { label: "Premios de rifas", value: vista.componentes.premiosRifas },
    { label: "Capital prestado", value: vista.componentes.capitalPrestado },
    { label: "Otros egresos", value: vista.componentes.otrosEgresos },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Banco"
        icon={Banknote}
        title="Bolsillos, movimientos y conciliación"
        description="Lleva el dinero real como en el Excel: bolsillos, movimientos y un cuadre contra lo registrado."
        actions={
          <Badge variant="outline" className="h-8 px-2.5">
            {vista.periodo.nombre}
          </Badge>
        }
      />

      {!editable && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Este periodo está {vista.periodo.estado === "cerrado" ? "cerrado" : "en liquidación"}. El
          banco es de solo lectura; reábrelo en Configuración para editarlo.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Dinero en bolsillos"
          value={formatCOP(enBolsillos)}
          hint={`${formatNumber(vista.resumen.activos)} bolsillo(s) activo(s)`}
          icon={Wallet}
          tone="olive"
        />
        <StatCard
          label="Esperado según registros"
          value={formatCOP(vista.conciliacion.esperado)}
          hint="Ahorros, polla, rifas, mora, intereses y ajustes"
          icon={Scale}
          tone="brown"
        />
        <StatCard
          label="Cartera prestada"
          value={formatCOP(vista.cartera)}
          hint="Capital pendiente de los préstamos"
          icon={HandCoins}
        />
        <StatCard
          label="Diferencia"
          value={formatCOP(vista.conciliacion.diferencia)}
          hint={cuadra ? "El banco cuadra" : "Revisa los movimientos"}
          icon={cuadra ? CheckCircle2 : AlertTriangle}
          tone={cuadra ? "default" : "clay"}
        />
      </div>

      <section className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold">Conciliación</h2>
            <p className="text-xs text-muted-foreground">
              El esperado suma los registros de negocio y los movimientos manuales de gasto, ajuste
              u otro.
            </p>
          </div>
          <Badge variant={cuadra ? "secondary" : "destructive"}>
            {cuadra ? "Cuadra" : "Con diferencia"}
          </Badge>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ArrowDownLeft className="size-3.5 text-state-ontime" />
              Ingresos
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {ingresos.map((fila) => (
                <li key={fila.label} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{fila.label}</span>
                  <span className="money">{formatCOP(fila.value)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 border-t border-border pt-1 font-semibold">
                <span>Total</span>
                <span className="money">{formatCOP(vista.conciliacion.ingresos)}</span>
              </li>
            </ul>
          </div>

          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ArrowUpRight className="size-3.5 text-destructive" />
              Egresos
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {egresos.map((fila) => (
                <li key={fila.label} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{fila.label}</span>
                  <span className="money">{formatCOP(fila.value)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 border-t border-border pt-1 font-semibold">
                <span>Total</span>
                <span className="money">{formatCOP(vista.conciliacion.egresos)}</span>
              </li>
            </ul>
          </div>

          <div className="rounded-lg bg-muted/60 p-3">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Esperado</dt>
                <dd className="money font-medium">{formatCOP(vista.conciliacion.esperado)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">En bolsillos</dt>
                <dd className="money font-medium">{formatCOP(enBolsillos)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-border pt-2">
                <dt className="font-semibold">Diferencia</dt>
                <dd
                  className={
                    cuadra
                      ? "money font-heading text-base font-semibold"
                      : "money font-heading text-base font-semibold text-destructive"
                  }
                >
                  {formatCOP(vista.conciliacion.diferencia)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {cuadra
                ? "Los bolsillos coinciden con lo registrado."
                : "Si falta o sobra dinero, registra un ajuste en el bolsillo correspondiente."}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-6">
        <BancoAdmin vista={vista} editable={editable} />
      </div>
    </div>
  );
}
