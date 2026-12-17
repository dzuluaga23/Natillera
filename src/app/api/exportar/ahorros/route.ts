import type { NextRequest } from "next/server";
import { cabeceraCsv, construirCsv, slugArchivo } from "@/lib/csv";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { sesionActiva } from "@/lib/route-auth";
import { cargarMatrizAhorros } from "@/modules/ahorros/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await sesionActiva();

  if (!session) {
    return new Response("No autorizado", { status: 401 });
  }

  if (session.user.role !== "admin") {
    return new Response("No autorizado", { status: 403 });
  }

  const periodoId = request.nextUrl.searchParams.get("periodo") ?? undefined;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);
  const vista = periodo ? await cargarMatrizAhorros(periodo.id) : null;

  if (!vista) {
    return new Response("No hay periodos disponibles", { status: 404 });
  }

  const encabezado = [
    "Número",
    "Socio",
    "Estado",
    ...vista.meses.map((mes) => mes.nombre),
    "Total ahorrado",
    "Saldo pendiente",
    "Polla pagada",
    "Mora pagada",
    "Mora pendiente",
  ];

  const filas = vista.socios.map((socio) => [
    socio.numeroPolla,
    socio.nombre,
    socio.estado === "activo" ? "Activo" : "Retirado",
    ...socio.cuotas.map((cuota) => cuota.valorPagado),
    socio.totalAhorrado,
    socio.saldoPendiente,
    socio.totalPollaPagado,
    socio.totalMoraPagada,
    socio.totalMoraPendiente,
  ]);

  const csv = construirCsv([encabezado, ...filas]);
  const nombreArchivo = `matriz-ahorros-${slugArchivo(vista.periodo.nombre)}.csv`;

  return new Response(csv, { headers: cabeceraCsv(nombreArchivo) });
}
