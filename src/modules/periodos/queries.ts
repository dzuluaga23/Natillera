import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuracionPeriodo } from "@/db/schema";
import { CONFIGURACION_AHORRO_DEFECTO, type ConfiguracionAhorro } from "@/modules/ahorros/queries";

export async function cargarConfiguracionPeriodo(periodoId: string): Promise<ConfiguracionAhorro> {
  const [fila] = await db
    .select()
    .from(configuracionPeriodo)
    .where(eq(configuracionPeriodo.periodoId, periodoId))
    .limit(1);

  return {
    diaPago: fila?.diaPago ?? CONFIGURACION_AHORRO_DEFECTO.diaPago,
    moraBase: fila?.moraBase ?? CONFIGURACION_AHORRO_DEFECTO.moraBase,
    moraDiasBase: fila?.moraDiasBase ?? CONFIGURACION_AHORRO_DEFECTO.moraDiasBase,
    moraPorDia: fila?.moraPorDia ?? CONFIGURACION_AHORRO_DEFECTO.moraPorDia,
    valorPolla: fila?.valorPolla ?? CONFIGURACION_AHORRO_DEFECTO.valorPolla,
    interesPrestamo: fila?.interesPrestamo ?? CONFIGURACION_AHORRO_DEFECTO.interesPrestamo,
  };
}
