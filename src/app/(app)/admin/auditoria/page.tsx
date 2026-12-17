import { ArchiveRestore, Eraser, Filter, History, Info, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PapeleraGeneral } from "@/components/auditoria/papelera-general";
import { PageHeader } from "@/components/layout/page-header";
import { PapeleraSocios } from "@/components/socios/papelera-socios";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import {
  cargarAuditoria,
  cargarPapeleraGeneral,
  type VistaAuditoria,
} from "@/modules/auditoria/queries";
import { cargarPapeleraSocios } from "@/modules/socios/queries";

export const metadata: Metadata = {
  title: "Auditoría y papelera",
};

type AuditoriaPageProps = {
  searchParams: Promise<{
    periodo?: string;
    seccion?: string;
    tabla?: string;
    accion?: string;
    desde?: string;
    hasta?: string;
  }>;
};

const CLASE_SELECT =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const ETIQUETA_TABLA: Record<string, string> = {
  bolsillos: "Bolsillos",
  configuracion_periodo: "Configuración del periodo",
  cuotas: "Cuotas y pagos",
  movimientos: "Movimientos de banco",
  pagos: "Pagos",
  periodo_socios: "Socios del periodo",
  periodos: "Periodos",
  polla_sorteos: "Sorteos de polla",
  prestamo_pagos: "Abonos de préstamo",
  prestamos: "Préstamos",
  rifa_boletas: "Boletas de rifa",
  rifas: "Rifas",
  socios: "Socios",
  user: "Usuarios",
};

const ETIQUETA_ACCION: Record<string, string> = {
  crear: "Crear",
  actualizar: "Actualizar",
  eliminar: "Eliminar",
  restaurar: "Restaurar",
  reasignar: "Reasignar",
  ajustar_saldo: "Ajustar saldo",
  registrar_pago: "Registrar pago",
  eliminar_pago: "Eliminar pago",
};

function urlAuditoria(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();

  for (const [clave, valor] of Object.entries(params)) {
    if (valor) search.set(clave, valor);
  }

  const query = search.toString();
  return query ? `/admin/auditoria?${query}` : "/admin/auditoria";
}

function BloqueJson({ titulo, valor }: { titulo: string; valor: unknown }) {
  if (valor === null || valor === undefined) {
    return (
      <p className="text-[11px] text-muted-foreground">
        <span className="font-semibold uppercase tracking-wide">{titulo}:</span> —
      </p>
    );
  }

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">{titulo}</p>
      <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted/60 p-2 text-[11px] leading-snug">
        {JSON.stringify(valor, null, 2)}
      </pre>
    </div>
  );
}

function DetalleCambio({ fila }: { fila: VistaAuditoria["filas"][number] }) {
  const tieneDatos = fila.antes !== null || fila.despues !== null;

  if (!tieneDatos) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <details className="min-w-[170px]">
      <summary className="cursor-pointer text-xs font-medium text-secondary underline-offset-2 hover:underline">
        Ver cambio
      </summary>
      <div className="mt-2 space-y-2">
        <BloqueJson titulo="Antes" valor={fila.antes} />
        <BloqueJson titulo="Después" valor={fila.despues} />
      </div>
    </details>
  );
}

export default async function AuditoriaPage({ searchParams }: AuditoriaPageProps) {
  await requireAdmin();
  const params = await searchParams;
  const { periodo } = await cargarPeriodoSeleccionado(params.periodo);

  if (!periodo) {
    return (
      <div>
        <PageHeader
          eyebrow="Auditoría"
          icon={History}
          title="Auditoría y papelera"
          description="Consulta quién cambió qué y cuándo, y recupera registros eliminados de forma lógica."
        />
        <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <History className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Aún no hay periodos configurados</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Crea un periodo en Configuración para revisar su historial y su papelera.
          </p>
        </div>
      </div>
    );
  }

  const seccion = params.seccion === "papelera" ? "papelera" : "historial";
  const tabla = params.tabla?.trim() || undefined;
  const accion = params.accion?.trim() || undefined;
  const desde = params.desde?.trim() || undefined;
  const hasta = params.hasta?.trim() || undefined;

  let historial: VistaAuditoria | null = null;
  let papeleraSocios: Awaited<ReturnType<typeof cargarPapeleraSocios>> | null = null;
  let papeleraGeneral: Awaited<ReturnType<typeof cargarPapeleraGeneral>> | null = null;

  if (seccion === "papelera") {
    [papeleraSocios, papeleraGeneral] = await Promise.all([
      cargarPapeleraSocios(periodo.id),
      cargarPapeleraGeneral(periodo.id),
    ]);
  } else {
    historial = await cargarAuditoria({ tabla, accion, desde, hasta });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Auditoría"
        icon={History}
        title="Auditoría y papelera"
        description="Historial de cambios con usuario, fecha y valores anteriores, y restauración de registros eliminados lógicamente."
        actions={
          <Badge variant="outline" className="h-8 px-2.5">
            {periodo.nombre}
          </Badge>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href={urlAuditoria({ periodo: periodo.id, seccion: "historial" })}
          className={cn(
            buttonVariants({
              variant: seccion === "historial" ? "default" : "outline",
              size: "lg",
            }),
            "h-9",
          )}
        >
          <History className="size-4" />
          Historial de cambios
        </Link>
        <Link
          href={urlAuditoria({ periodo: periodo.id, seccion: "papelera" })}
          className={cn(
            buttonVariants({
              variant: seccion === "papelera" ? "default" : "outline",
              size: "lg",
            }),
            "h-9",
          )}
        >
          <ArchiveRestore className="size-4" />
          Papelera
        </Link>
      </div>

      {seccion === "historial" && historial && (
        <>
          <form
            action="/admin/auditoria"
            className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-border sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
          >
            <input type="hidden" name="periodo" value={periodo.id} />
            <input type="hidden" name="seccion" value="historial" />

            <div className="grid gap-1.5">
              <Label htmlFor="tabla">Tabla</Label>
              <select id="tabla" name="tabla" defaultValue={tabla ?? ""} className={CLASE_SELECT}>
                <option value="">Todas</option>
                {historial.tablas.map((nombre) => (
                  <option key={nombre} value={nombre}>
                    {ETIQUETA_TABLA[nombre] ?? nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="accion">Acción</Label>
              <select
                id="accion"
                name="accion"
                defaultValue={accion ?? ""}
                className={CLASE_SELECT}
              >
                <option value="">Todas</option>
                {historial.acciones.map((nombre) => (
                  <option key={nombre} value={nombre}>
                    {ETIQUETA_ACCION[nombre] ?? nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="desde">Desde</Label>
              <Input
                id="desde"
                name="desde"
                type="date"
                defaultValue={desde ?? ""}
                className="h-9"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="hasta">Hasta</Label>
              <Input
                id="hasta"
                name="hasta"
                type="date"
                defaultValue={hasta ?? ""}
                className="h-9"
              />
            </div>

            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-2">
              <Button type="submit" size="lg" className="h-9">
                <Filter className="size-4" />
                Filtrar
              </Button>
              <Link
                href={urlAuditoria({ periodo: periodo.id })}
                className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-9")}
              >
                <Eraser className="size-4" />
                Limpiar
              </Link>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {historial.filas.length === 0
                ? "No hay cambios con esos filtros."
                : `Mostrando ${historial.filas.length} cambio(s) más reciente(s). El máximo es ${historial.limite}.`}
            </p>
            {(tabla || accion || desde || hasta) && (
              <p className="text-xs text-muted-foreground">
                Filtros activos:{" "}
                {[
                  tabla ? `tabla ${ETIQUETA_TABLA[tabla] ?? tabla}` : null,
                  accion ? `acción ${ETIQUETA_ACCION[accion] ?? accion}` : null,
                  desde ? `desde ${desde}` : null,
                  hasta ? `hasta ${hasta}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {historial.filas.length === 0 ? (
            <div className="mt-3 rounded-xl bg-card p-6 text-center ring-1 ring-border">
              <Search className="mx-auto size-6 text-secondary" />
              <p className="mt-2 font-medium">Sin cambios para mostrar</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Ajusta los filtros o revisa la papelera para recuperar registros eliminados.
              </p>
            </div>
          ) : (
            <div className="relative mt-3 overflow-x-auto rounded-xl bg-card ring-1 ring-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Acción</TableHead>
                    <TableHead>Tabla</TableHead>
                    <TableHead>Registro</TableHead>
                    <TableHead>Cambio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historial.filas.map((fila) => (
                    <TableRow key={fila.id}>
                      <TableCell className="whitespace-nowrap text-xs">{fila.fecha}</TableCell>
                      <TableCell className="min-w-[160px] text-sm">{fila.usuario}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {ETIQUETA_ACCION[fila.accion] ?? fila.accion}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {ETIQUETA_TABLA[fila.tabla] ?? fila.tabla}
                      </TableCell>
                      <TableCell>
                        <span
                          className="font-mono text-[11px] text-muted-foreground"
                          title={fila.registroId ?? undefined}
                        >
                          {fila.registroId ? fila.registroId.slice(0, 8) : "—"}
                        </span>
                      </TableCell>
                      <TableCell className="align-top">
                        <DetalleCambio fila={fila} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}

      {seccion === "papelera" && papeleraSocios && papeleraGeneral && (
        <>
          {periodo.estado !== "activo" && (
            <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>
                El periodo <strong className="text-foreground">{periodo.nombre}</strong> está en
                solo lectura. Para restaurar registros desde la papelera, reábrelo desde{" "}
                <Link
                  href={`/admin/configuracion?periodo=${periodo.id}`}
                  className="font-medium text-primary underline underline-offset-2"
                >
                  Configuración
                </Link>
                .
              </p>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <p>
              Papelera de <strong className="text-foreground">{periodo.nombre}</strong>: nada se
              borra físicamente. Los socios eliminados globalmente aparecen siempre; los demás
              registros se filtran por el periodo seleccionado.
            </p>
          </div>

          <PapeleraSocios
            periodoId={periodo.id}
            periodoNombre={periodo.nombre}
            sociosEliminados={papeleraSocios.sociosEliminados}
            asignacionesEliminadas={papeleraSocios.asignacionesEliminadas}
          />

          <PapeleraGeneral {...papeleraGeneral} />
        </>
      )}
    </div>
  );
}
