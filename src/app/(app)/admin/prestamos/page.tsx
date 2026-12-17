import { HandCoins, Info, Percent, PiggyBank, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { PrestamosAdmin } from "@/components/prestamos/prestamos-admin";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { cargarPrestamos } from "@/modules/prestamos/queries";

export const metadata: Metadata = {
  title: "Préstamos",
};

type PrestamosPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function PrestamosAdminPage({ searchParams }: PrestamosPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarPrestamos(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Préstamos"
          icon={HandCoins}
          title="Capital, intereses y abonos"
          description="Préstamos de la natillera a sus socios con interés mensual sobre el saldo."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea un periodo en Configuración para empezar a registrar préstamos.
          </p>
        </div>
      </div>
    );
  }

  const editable = vista.periodo.estado === "activo";

  return (
    <div>
      <PageHeader
        eyebrow="Préstamos"
        icon={HandCoins}
        title="Capital, intereses y abonos"
        description="Registra lo que la natillera presta a cada socio y controla el saldo. El interés es ganancia común."
        actions={
          <Badge variant="outline" className="h-8 px-2.5">
            {vista.periodo.nombre}
          </Badge>
        }
      />

      {!editable && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Este periodo está {vista.periodo.estado === "cerrado" ? "cerrado" : "en liquidación"}. Los
          préstamos son de solo lectura; reábrelo en Configuración para editarlos.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Cartera prestada"
          value={formatCOP(vista.resumen.cartera)}
          hint={`${formatNumber(vista.resumen.activos)} préstamo(s) activo(s)`}
          icon={HandCoins}
          tone="olive"
        />
        <StatCard
          label="Capital prestado"
          value={formatCOP(vista.resumen.totalPrestado)}
          hint={`${formatNumber(vista.resumen.totalPrestamos)} préstamo(s) en total`}
          icon={PiggyBank}
          tone="brown"
        />
        <StatCard
          label="Intereses cobrados"
          value={formatCOP(vista.resumen.interesesCobrados)}
          hint={`${formatCOP(vista.resumen.capitalRecuperado)} de capital recuperado`}
          icon={Percent}
        />
        <StatCard
          label="Interés sugerido del mes"
          value={formatCOP(vista.resumen.interesSugerido)}
          hint="Suma del interés sobre cada saldo"
          icon={Wallet}
        />
      </div>

      <div className="mt-6">
        <PrestamosAdmin vista={vista} editable={editable} />
      </div>
    </div>
  );
}
