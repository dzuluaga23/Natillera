import { Info, Ticket, Trophy, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { RifasAdmin } from "@/components/rifas/rifas-admin";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { cargarRifas } from "@/modules/rifas/queries";

export const metadata: Metadata = {
  title: "Rifas",
};

type RifasPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function RifasAdminPage({ searchParams }: RifasPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarRifas(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Rifas"
          icon={Ticket}
          title="Boletas y ganancias"
          description="Rifas espontáneas con 100 números, reparto de boletas y control de pagos."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea un periodo en Configuración para empezar a crear rifas.
          </p>
        </div>
      </div>
    );
  }

  const editable = vista.periodo.estado === "activo";

  return (
    <div>
      <PageHeader
        eyebrow="Rifas"
        icon={Ticket}
        title="Boletas, pagos y ganancias"
        description="Crea una rifa al instante: se reparten los 100 números entre los socios y cada uno responde por sus boletas."
        actions={
          <Badge variant="outline" className="h-8 px-2.5">
            {vista.periodo.nombre}
          </Badge>
        }
      />

      {!editable && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Este periodo está {vista.periodo.estado === "cerrado" ? "cerrado" : "en liquidación"}. Las
          rifas son de solo lectura; reábrelo en Configuración para editarlas.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Rifas del periodo"
          value={formatNumber(vista.resumen.totalRifas)}
          hint={`${formatNumber(vista.resumen.abiertas)} abierta(s)`}
          icon={Ticket}
          tone="olive"
        />
        <StatCard
          label="Recaudado en boletas"
          value={formatCOP(vista.resumen.recaudo)}
          hint="Solo boletas marcadas como pagadas"
          icon={Wallet}
          tone="brown"
        />
        <StatCard
          label="Premios de rifas"
          value={formatCOP(vista.resumen.premios)}
          hint="Valor de los premios definidos"
          icon={Trophy}
        />
        <StatCard
          label="Ganancia de rifas"
          value={formatCOP(vista.resumen.ganancia)}
          hint={`${formatCOP(vista.resumen.gananciaPorSocio)} por socio activo`}
          icon={Trophy}
        />
      </div>

      <div className="mt-6">
        <RifasAdmin vista={vista} editable={editable} />
      </div>
    </div>
  );
}
