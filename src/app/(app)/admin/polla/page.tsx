import { CircleDollarSign, Info, Trophy, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { PadronPolla } from "@/components/polla/padron-polla";
import { SorteosPolla } from "@/components/polla/sorteos-polla";
import { Badge } from "@/components/ui/badge";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { TOTAL_NUMEROS_POLLA } from "@/modules/polla/domain/numero-polla";
import { cargarPolla, contarOcupados } from "@/modules/polla/queries";

export const metadata: Metadata = {
  title: "Polla",
};

type PollaPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function PollaAdminPage({ searchParams }: PollaPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarPolla(periodo.id) : null;

  if (!periodo || !vista) {
    return (
      <div>
        <PageHeader
          eyebrow="Polla"
          icon={CircleDollarSign}
          title="Números y sorteos"
          description="Padrón del 00 al 99, resultados mensuales y reparto de premios."
        />
        <div className="mt-6 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Info className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea un periodo en Configuración para asignar los números de polla.
          </p>
        </div>
      </div>
    );
  }

  const ocupados = contarOcupados(vista.padron);
  const libres = TOTAL_NUMEROS_POLLA - ocupados;
  const editable = vista.periodo.estado === "activo";

  return (
    <div>
      <PageHeader
        eyebrow="Polla"
        icon={CircleDollarSign}
        title="Números, sorteos y premios"
        description="Cada socio elige un número del 00 al 99. Cada mes se juega el último viernes con las dos últimas cifras de la Lotería de Medellín."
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
          sorteos son de solo lectura; reábrelo en Configuración para editarlos.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Números ocupados"
          value={`${formatNumber(ocupados)} de ${TOTAL_NUMEROS_POLLA}`}
          hint={`${formatNumber(libres)} libres para elegir`}
          icon={Users}
          tone="olive"
        />
        <StatCard
          label="Recaudo mensual esperado"
          value={formatCOP(vista.resumen.recaudoMensual)}
          hint={`${formatNumber(vista.resumen.sociosActivos)} socios activos × ${formatCOP(vista.resumen.valorPolla)}`}
          icon={Wallet}
          tone="brown"
        />
        <StatCard
          label="Polla recaudada"
          value={formatCOP(vista.resumen.totalRecaudado)}
          hint={`${vista.resumen.sorteosJugados} sorteo(s) jugado(s)`}
          icon={CircleDollarSign}
        />
        <StatCard
          label="Premios pagados"
          value={formatCOP(vista.resumen.totalPremios)}
          hint={`Ganancia acumulada: ${formatCOP(vista.resumen.totalGanancia)}`}
          icon={Trophy}
        />
      </div>

      <div className="mt-6 grid gap-6">
        <SorteosPolla
          periodoId={vista.periodo.id}
          sorteos={vista.sorteos}
          socios={vista.socios}
          editable={editable}
          valorPolla={vista.resumen.valorPolla}
        />

        <PadronPolla entradas={vista.padron} />

        <div className="flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          El estado &quot;al día&quot; sale del pago de polla registrado en la cuota del mes. Puedes
          registrarlo en{" "}
          <Link href="/admin/ahorros" className="font-medium text-foreground underline">
            Ahorros y mora
          </Link>
          . Si el ganador no está al día, pierde el premio y todo el recaudo pasa a ganancia.
        </div>
      </div>
    </div>
  );
}
