import type { NextRequest } from "next/server";
import { cabeceraCsv, construirCsv, slugArchivo } from "@/lib/csv";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { sesionActiva } from "@/lib/route-auth";
import { cargarLiquidacion } from "@/modules/liquidacion/queries";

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
  const vista = periodo ? await cargarLiquidacion(periodo.id) : null;

  if (!vista) {
    return new Response("No hay periodos disponibles", { status: 404 });
  }

  const encabezado = [
    "Número",
    "Socio",
    "Estado",
    "Ahorros",
    "Parte ganancias",
    "Deuda ahorro",
    "Deuda polla",
    "Deuda mora",
    "Deuda préstamos",
    "Deuda rifas",
    "Total deudas",
    "Total a entregar",
  ];

  const filas = vista.socios.map((socio) => [
    socio.numeroPolla,
    socio.nombre,
    socio.estado === "activo" ? "Activo" : "Retirado",
    socio.ahorros,
    socio.parteGanancias,
    socio.deudaAhorro,
    socio.deudaPolla,
    socio.deudaMora,
    socio.deudaPrestamos,
    socio.deudaRifas,
    socio.deudas,
    socio.total,
  ]);

  const csv = construirCsv([encabezado, ...filas]);
  const nombreArchivo = `liquidacion-${slugArchivo(vista.periodo.nombre)}.csv`;

  return new Response(csv, { headers: cabeceraCsv(nombreArchivo) });
}
