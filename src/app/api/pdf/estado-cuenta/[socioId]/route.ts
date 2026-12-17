import type { NextRequest } from "next/server";
import { slugArchivo } from "@/lib/csv";
import { formatFechaHoraBogota } from "@/lib/fecha";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { sesionActiva } from "@/lib/route-auth";
import { cargarEstadoCuenta } from "@/modules/liquidacion/estado-cuenta";
import { generarEstadoCuentaPdf } from "@/modules/liquidacion/pdf";

export const dynamic = "force-dynamic";

type ContextoRuta = {
  params: Promise<{ socioId: string }>;
};

export async function GET(request: NextRequest, contexto: ContextoRuta) {
  const session = await sesionActiva();

  if (!session) {
    return new Response("No autorizado", { status: 401 });
  }

  const { socioId } = await contexto.params;
  const esAdmin = session.user.role === "admin";

  // Un socio solo puede descargar su propio estado de cuenta.
  if (!esAdmin && session.user.socioId !== socioId) {
    return new Response("No autorizado", { status: 403 });
  }

  const periodoId = request.nextUrl.searchParams.get("periodo") ?? undefined;
  const { periodo } = await cargarPeriodoSeleccionado(periodoId);

  if (!periodo) {
    return new Response("No hay periodos disponibles", { status: 404 });
  }

  const estado = await cargarEstadoCuenta(periodo.id, socioId);

  if (!estado) {
    return new Response("Estado de cuenta no encontrado", { status: 404 });
  }

  const pdf = await generarEstadoCuentaPdf(estado, formatFechaHoraBogota(new Date()));
  const nombreArchivo = `estado-cuenta-${slugArchivo(estado.socio.nombre)}-${slugArchivo(estado.periodo.nombre)}.pdf`;

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
