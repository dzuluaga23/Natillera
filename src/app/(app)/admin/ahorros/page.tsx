import { CalendarRange, FileSpreadsheet, Info, Lock, Settings, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { MatrizAhorros } from "@/components/ahorros/matriz-ahorros";
import { LinkButton } from "@/components/common/link-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { cargarMatrizAhorros } from "@/modules/ahorros/queries";

export const metadata: Metadata = {
  title: "Ahorros y mora",
};

type AhorrosPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

export default async function AhorrosPage({ searchParams }: AhorrosPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);

  if (!periodo) {
    return (
      <div>
        <PageHeader
          eyebrow="Ahorros"
          icon={Wallet}
          title="Ahorros y mora"
          description="La matriz mensual de pagos del periodo."
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Wallet className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Crea un periodo y configura el día de pago para empezar a registrar ahorros.
          </p>
          <LinkButton href="/admin/configuracion" className="mt-4">
            <Settings className="size-4" />
            Ir a Configuración
          </LinkButton>
        </div>
      </div>
    );
  }

  const matriz = await cargarMatrizAhorros(periodo.id);

  if (!matriz) {
    return (
      <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
        <Info className="mx-auto size-6 text-secondary" />
        <p className="mt-2 font-medium">No pudimos cargar el periodo</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Recarga la página o elige otro periodo.
        </p>
      </div>
    );
  }

  const editable = periodo.estado === "activo";

  return (
    <div>
      <PageHeader
        eyebrow="Ahorros"
        icon={Wallet}
        title="Ahorros y mora"
        description="Socios en filas y los 12 meses en columnas. Toca una celda para registrar el pago, ajustar la cuota del mes o cambiar la mora sugerida."
        actions={
          <>
            <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 sm:inline-flex">
              <CalendarRange className="size-3.5" />
              {periodo.nombre}
            </Badge>
            <LinkButton href="/admin/configuracion" variant="outline" className="h-8">
              <Settings className="size-4" />
              Parámetros
            </LinkButton>
            <a
              href={`/api/exportar/ahorros?periodo=${periodo.id}`}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-8")}
            >
              <FileSpreadsheet className="size-4" />
              Exportar CSV
            </a>
          </>
        }
      />

      {!editable && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            El periodo <strong className="text-foreground">{periodo.nombre}</strong> está{" "}
            {periodo.estado === "en_liquidacion" ? "en liquidación" : "cerrado"}. La matriz es de
            solo lectura; reábrelo desde Configuración si necesitas corregir algo.
          </p>
        </div>
      )}

      {matriz.socios.length === 0 ? (
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Users className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Este periodo no tiene socios</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Agrega socios y elige su número de polla para empezar a llenar la matriz.
          </p>
          <LinkButton
            href={`/admin/socios?periodo=${periodo.id}`}
            variant="outline"
            className="mt-4"
          >
            <Users className="size-4" />
            Ir a Socios
          </LinkButton>
        </div>
      ) : (
        <MatrizAhorros
          periodoId={periodo.id}
          socios={matriz.socios}
          meses={matriz.meses}
          totalesPorMes={matriz.totalesPorMes}
          resumen={matriz.resumen}
          configuracion={matriz.configuracion}
          hoy={matriz.hoy}
          editable={editable}
        />
      )}
    </div>
  );
}
