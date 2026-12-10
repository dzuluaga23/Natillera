import { CalendarDays, CalendarRange, Info, Settings, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { ConfiguracionForm } from "@/components/configuracion/configuracion-form";
import { EstadoPeriodo } from "@/components/configuracion/estado-periodo";
import { PeriodoDialog } from "@/components/configuracion/periodo-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { calcularPeriodo, formatFechaLarga } from "@/lib/periods";
import { requireAdmin } from "@/lib/session";
import { CONFIGURACION_AHORRO_DEFECTO } from "@/modules/ahorros/queries";
import { cargarConfiguracionPeriodo } from "@/modules/periodos/queries";

export const metadata: Metadata = {
  title: "Configuración",
};

type ConfiguracionPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

const ETIQUETA_ESTADO: Record<string, string> = {
  activo: "Activo",
  en_liquidacion: "En liquidación",
  cerrado: "Cerrado",
};

export default async function ConfiguracionPage({ searchParams }: ConfiguracionPageProps) {
  await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo, periodos } = await cargarPeriodoSeleccionado(periodoId);

  const activo = periodos.find((item) => item.estado === "activo");
  const configuracion = periodo
    ? await cargarConfiguracionPeriodo(periodo.id)
    : CONFIGURACION_AHORRO_DEFECTO;

  const meses = periodo
    ? calcularPeriodo(Number(periodo.fechaInicio.slice(0, 4)), configuracion.diaPago).meses
    : [];

  const anioSugerido = periodo
    ? Number(periodo.fechaInicio.slice(0, 4)) + 1
    : new Date().getFullYear();
  const editable = periodo?.estado === "activo";

  return (
    <div>
      <PageHeader
        eyebrow="Configuración"
        icon={Settings}
        title="Reglas del periodo"
        description="Día de pago, mora, valor de la polla e interés de préstamos. Los cambios aplican al periodo seleccionado y quedan en auditoría."
        actions={
          <>
            {periodo && (
              <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 sm:inline-flex">
                <CalendarRange className="size-3.5" />
                {periodo.nombre}
              </Badge>
            )}
            <PeriodoDialog
              periodosExistentes={periodos.map((item) => item.nombre)}
              hayActivo={Boolean(activo)}
              nombreActivo={activo?.nombre}
              anioSugerido={anioSugerido}
            />
          </>
        }
      />

      {!periodo ? (
        <div className="rounded-xl bg-card p-8 text-center ring-1 ring-border">
          <CalendarDays className="mx-auto size-8 text-secondary" />
          <h3 className="mt-3 font-heading text-xl font-semibold">Aún no hay periodos</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Crea el primer periodo (diciembre a noviembre) para configurar la mora y empezar a
            registrar socios y ahorros.
          </p>
          <div className="mt-4 flex justify-center">
            <PeriodoDialog
              periodosExistentes={[]}
              hayActivo={false}
              anioSugerido={new Date().getFullYear()}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-xl font-semibold">{periodo.nombre}</h3>
                  <Badge variant={editable ? "secondary" : "outline"}>
                    {ETIQUETA_ESTADO[periodo.estado] ?? periodo.estado}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatFechaLarga(periodo.fechaInicio)} – {formatFechaLarga(periodo.fechaFin)} ·
                  12 cuotas mensuales
                </p>
              </div>
              <EstadoPeriodo
                periodoId={periodo.id}
                nombre={periodo.nombre}
                estado={periodo.estado}
              />
            </div>

            {!editable && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Este periodo es de solo lectura. Reábrelo para modificar su configuración o
                registrar pagos.
              </p>
            )}
          </section>

          <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <div className="mb-4">
              <h3 className="font-heading text-lg font-semibold">Parámetros</h3>
              <p className="text-xs text-muted-foreground">
                El sistema sugiere la mora; el administrador siempre decide el valor final de cada
                cuota.
              </p>
            </div>

            <ConfiguracionForm
              periodoId={periodo.id}
              configuracion={configuracion}
              editable={Boolean(editable)}
            />
          </section>

          <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="font-heading text-lg font-semibold">Meses del periodo</h3>
                <p className="text-xs text-muted-foreground">
                  Fechas límite calculadas con el día de pago actual.
                </p>
              </div>
              <Badge variant="outline" className="gap-1">
                <ShieldCheck className="size-3" />
                Diciembre a noviembre
              </Badge>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {meses.map((mes) => (
                <div
                  key={mes.indice}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">{mes.nombre}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatFechaLarga(mes.fechaLimite)}
                    </p>
                  </div>
                  <span className="money flex size-7 items-center justify-center rounded-md bg-secondary/10 text-[11px] font-semibold text-secondary">
                    {mes.indice}
                  </span>
                </div>
              ))}
            </div>

            <p className="mt-3 text-xs text-muted-foreground">
              Si cambias el día de pago, las cuotas que ya tengan una fecha guardada conservan la
              suya. Puedes ajustarla mes a mes desde Ahorros y mora.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
