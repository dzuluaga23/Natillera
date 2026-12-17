import type { NextRequest } from "next/server";
import { slugArchivo } from "@/lib/csv";
import { formatFechaHoraBogota } from "@/lib/fecha";
import { cargarPeriodoSeleccionado } from "@/lib/periodo-seleccionado";
import { sesionActiva } from "@/lib/route-auth";
import { generarResumenLiquidacionPdf } from "@/modules/liquidacion/pdf";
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

  const pdf = await generarResumenLiquidacionPdf(vista, formatFechaHoraBogota(new Date()));
  const nombreArchivo = `resumen-liquidacion-${slugArchivo(vista.periodo.nombre)}.pdf`;

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
