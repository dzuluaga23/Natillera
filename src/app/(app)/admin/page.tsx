import { and, count, eq, isNull, sql } from "drizzle-orm";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarRange,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Eye,
  Lock,
  ShieldCheck,
  UserMinus,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatCard } from "@/components/common/stat-card";
import { adminNav } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { configuracionPeriodo, periodoSocios, user } from "@/db/schema";
import { formatCOP, formatNumber } from "@/lib/money";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { formatFechaLarga } from "@/lib/periods";
import { requireAdmin } from "@/lib/session";
import { cargarMatrizAhorros } from "@/modules/ahorros/queries";
import { TOTAL_NUMEROS_POLLA } from "@/modules/polla/domain/numero-polla";

export const metadata: Metadata = {
  title: "Panel administrador",
};

type AdminPageProps = {
  searchParams: Promise<{ periodo?: string }>;
};

type Alerta = {
  clave: string;
  titulo: string;
  detalle: string;
  href: string;
  tono: "clay" | "brown" | "olive";
};

const ICONO_ALERTA = {
  clay: AlertTriangle,
  brown: Clock,
  olive: CheckCircle2,
} as const;

const ESTILO_ALERTA = {
  clay: "border-state-late/40 bg-state-late/10 text-state-late-foreground",
  brown: "border-secondary/30 bg-secondary/10",
  olive: "border-primary/30 bg-primary/5",
} as const;

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const session = await requireAdmin();
  const { periodo: periodoId } = await searchParams;
  const { periodo: periodoActivo } = await cargarPeriodoSeleccionado(periodoId);

  const [config] = periodoActivo
    ? await db
        .select()
        .from(configuracionPeriodo)
        .where(eq(configuracionPeriodo.periodoId, periodoActivo.id))
        .limit(1)
    : [];

  const [resumenUsuarios] = await db
    .select({
      admins: sql<number>`count(*) filter (where ${user.role} = 'admin')`,
      sociosConCuenta: sql<number>`count(*) filter (where ${user.role} = 'socio')`,
    })
    .from(user)
    .where(isNull(user.deletedAt));

  const [resumenPolla] = periodoActivo
    ? await db
        .select({ ocupados: count() })
        .from(periodoSocios)
        .where(and(eq(periodoSocios.periodoId, periodoActivo.id), isNull(periodoSocios.deletedAt)))
    : [{ ocupados: 0 }];

  const matriz = periodoActivo ? await cargarMatrizAhorros(periodoActivo.id) : null;
  const resumen = matriz?.resumen;

  const admins = Number(resumenUsuarios?.admins ?? 0);
  const numerosOcupados = Number(resumenPolla?.ocupados ?? 0);
  const sociosActivos = resumen?.sociosActivos ?? 0;
  const sociosRetirados = resumen?.sociosRetirados ?? 0;

  const alertas: Alerta[] = [];
  const enlaceAhorros = periodoActivo
    ? `/admin/ahorros?periodo=${periodoActivo.id}`
    : "/admin/ahorros";

  if (!periodoActivo) {
    alertas.push({
      clave: "sin-periodo",
      titulo: "Aún no hay un periodo configurado",
      detalle: "Crea el primer periodo (diciembre a noviembre) para cargar socios y ahorros.",
      href: "/admin/configuracion",
      tono: "brown",
    });
  } else {
    if (periodoActivo.estado !== "activo") {
      alertas.push({
        clave: "periodo-cerrado",
        titulo:
          periodoActivo.estado === "en_liquidacion"
            ? "El periodo está en liquidación"
            : "El periodo está cerrado",
        detalle: "Es de solo lectura. Reábrelo desde Configuración si necesitas corregir algo.",
        href: `/admin/configuracion?periodo=${periodoActivo.id}`,
        tono: "brown",
      });
    }

    if (matriz) {
      if (matriz.hoy < periodoActivo.fechaInicio) {
        alertas.push({
          clave: "no-inicia",
          titulo: "El periodo todavía no empieza",
          detalle: `Inicia el ${formatFechaLarga(periodoActivo.fechaInicio)}. Puedes dejar todo listo antes.`,
          href: `/admin/socios?periodo=${periodoActivo.id}`,
          tono: "brown",
        });
      }

      if (matriz.hoy > periodoActivo.fechaFin) {
        alertas.push({
          clave: "termino",
          titulo: "El periodo ya terminó",
          detalle: `Terminó el ${formatFechaLarga(periodoActivo.fechaFin)}. Revisa las cuotas pendientes antes de cerrarlo.`,
          href: enlaceAhorros,
          tono: "brown",
        });
      }

      if (resumen && resumen.cuotasVencidas > 0) {
        const sociosConDeuda = matriz.socios
          .filter((socio) => socio.cuotasVencidas > 0)
          .sort((a, b) => b.saldoPendiente - a.saldoPendiente);
        const nombres = sociosConDeuda
          .slice(0, 3)
          .map((socio) => socio.nombre.split(" ")[0])
          .join(", ");

        alertas.push({
          clave: "cuotas-vencidas",
          titulo: `${formatNumber(resumen.cuotasVencidas)} cuota(s) vencida(s)`,
          detalle: `Saldo pendiente ${formatCOP(resumen.saldoPendiente)}. Revisa a ${nombres}${sociosConDeuda.length > 3 ? " y más" : ""}.`,
          href: enlaceAhorros,
          tono: "clay",
        });
      }

      const cuotasMoraPendiente = matriz.socios
        .flatMap((socio) => socio.cuotas)
        .filter((cuota) => cuota.moraFinal > 0 && !cuota.moraPagada);

      if (resumen && resumen.totalMoraPendiente > 0) {
        alertas.push({
          clave: "mora-pendiente",
          titulo: `${formatCOP(resumen.totalMoraPendiente)} de mora por cobrar`,
          detalle: `Está repartida en ${formatNumber(cuotasMoraPendiente.length)} cuota(s). La mora es ganancia común.`,
          href: enlaceAhorros,
          tono: "clay",
        });
      }

      if (sociosRetirados > 0) {
        alertas.push({
          clave: "retirados",
          titulo: `${formatNumber(sociosRetirados)} socio(s) retirado(s)`,
          detalle: "Conservan su historial y su número, pero no participan en el reparto.",
          href: `/admin/socios?periodo=${periodoActivo.id}`,
          tono: "brown",
        });
      }

      const sinAlertasCriticas = !alertas.some(
        (alerta) => alerta.clave === "cuotas-vencidas" || alerta.clave === "mora-pendiente",
      );

      if (sinAlertasCriticas && periodoActivo.estado === "activo") {
        alertas.push({
          clave: "al-dia",
          titulo: "No hay cuotas vencidas ni mora pendiente",
          detalle: "El periodo está al día según los pagos registrados.",
          href: enlaceAhorros,
          tono: "olive",
        });
      }
    }
  }

  alertas.push({
    clave: "admins",
    titulo:
      admins >= 3
        ? "Límite de administradores alcanzado"
        : `${formatNumber(admins)} de 3 administradores activos`,
    detalle:
      admins < 1
        ? "Debe existir al menos un administrador."
        : "Puedes gestionar cuentas y accesos de socios desde Administradores.",
    href: "/admin/administradores",
    tono: admins < 1 ? "clay" : "brown",
  });

  const modulos = adminNav.filter((item) => item.href !== "/admin");

  return (
    <div>
      <PageHeader
        eyebrow="Panel administrador"
        icon={ShieldCheck}
        title={`Hola, ${session.user.name.split(" ")[0]}`}
        description={
          periodoActivo
            ? `Periodo ${periodoActivo.nombre} · ${periodoActivo.estado === "activo" ? "en curso" : periodoActivo.estado}. Revisa el estado general y entra a cada módulo.`
            : "Aún no hay periodos configurados."
        }
        actions={
          <>
            <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 sm:inline-flex">
              <CalendarRange className="size-3.5" />
              {periodoActivo
                ? `${formatFechaLarga(periodoActivo.fechaInicio)} – ${formatFechaLarga(periodoActivo.fechaFin)}`
                : "Sin periodo"}
            </Badge>
            <Button
              variant="outline"
              size="lg"
              className="h-8"
              disabled
              title="Disponible en el Sprint 4"
            >
              <Eye className="size-3.5" />
              Vista de socio
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Socios activos"
          value={formatNumber(sociosActivos)}
          hint={
            periodoActivo
              ? `${formatNumber(numerosOcupados)} de ${TOTAL_NUMEROS_POLLA} números de polla ocupados`
              : "Sin periodo"
          }
          icon={Users}
          tone="olive"
        />
        <StatCard
          label="Ahorro recaudado"
          value={formatCOP(resumen?.totalRecaudado ?? 0)}
          hint={`de ${formatCOP(resumen?.totalEsperado ?? 0)} esperados`}
          icon={Wallet}
        />
        <StatCard
          label="Mora por cobrar"
          value={formatCOP(resumen?.totalMoraPendiente ?? 0)}
          hint={`${formatCOP(resumen?.totalMoraRecaudada ?? 0)} ya recaudados`}
          icon={CircleDollarSign}
          tone="brown"
        />
        <StatCard
          label="Cuotas vencidas"
          value={formatNumber(resumen?.cuotasVencidas ?? 0)}
          hint={
            (resumen?.saldoPendiente ?? 0) > 0
              ? `Saldo ${formatCOP(resumen?.saldoPendiente ?? 0)}`
              : "Sin saldo pendiente"
          }
          icon={AlertTriangle}
          tone={(resumen?.cuotasVencidas ?? 0) > 0 ? "clay" : "default"}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-heading text-lg font-semibold">Módulos</h3>
              <p className="text-xs text-muted-foreground">
                Cada módulo se habilita en su sprint, con datos reales.
              </p>
            </div>
            <Badge variant="outline">Sprint 1</Badge>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {modulos.map(({ href, label, description, icon: Icon, soon }) => (
              <Link
                key={href}
                href={href}
                className="group flex items-start gap-3 rounded-xl border border-border bg-background/50 p-3 transition-colors hover:border-primary/40 hover:bg-muted/50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{label}</span>
                    {soon && (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Pronto
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </span>
                </span>
                <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="size-4 text-secondary" />
                <h3 className="font-heading text-base font-semibold">Alertas del periodo</h3>
              </div>
              {alertas.length > 0 && <Badge variant="outline">{alertas.length}</Badge>}
            </div>

            <ul className="mt-3 space-y-2">
              {alertas.map((alerta) => {
                const Icono = ICONO_ALERTA[alerta.tono];

                return (
                  <li key={alerta.clave}>
                    <Link
                      href={alerta.href}
                      className={`flex items-start gap-2 rounded-lg border p-3 transition-colors hover:brightness-[0.98] ${ESTILO_ALERTA[alerta.tono]}`}
                    >
                      <Icono className="mt-0.5 size-4 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{alerta.titulo}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {alerta.detalle}
                        </span>
                      </span>
                      <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
            <h3 className="font-heading text-base font-semibold">Resumen del periodo</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Cuotas pagadas</dt>
                <dd className="money font-medium">{formatNumber(resumen?.cuotasPagadas ?? 0)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Socios retirados</dt>
                <dd className="money font-medium">{formatNumber(sociosRetirados)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Accesos de socios</dt>
                <dd className="money font-medium">
                  {formatNumber(Number(resumenUsuarios?.sociosConCuenta ?? 0))}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Día de pago</dt>
                <dd className="money font-medium">{config?.diaPago ?? 20}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Mora base</dt>
                <dd className="money font-medium">{formatCOP(config?.moraBase ?? 0)}</dd>
              </div>
            </dl>

            {periodoActivo && periodoActivo.estado !== "activo" && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <Lock className="mt-0.5 size-3.5 shrink-0" />
                Periodo de solo lectura. Reábrelo desde Configuración para registrar cambios.
              </p>
            )}

            {sociosRetirados > 0 && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <UserMinus className="mt-0.5 size-3.5 shrink-0" />
                Los socios retirados conservan su número y su historial, pero no reciben ganancias.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
