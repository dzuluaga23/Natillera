import { z } from "zod";

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida en formato AAAA-MM-DD.");

const dosCifras = z.string().regex(/^\d{2}$/, "Usa las dos últimas cifras, de 00 a 99.");

const monto = z
  .number({ error: "Escribe un monto entero en pesos." })
  .int("El monto debe ser un número entero.")
  .min(0, "El monto no puede ser negativo.")
  .max(100_000_000, "El monto es demasiado alto.");

export const sorteoSchema = z.object({
  fechaJuego: fechaIso,
  numeroLoteria: z.union([z.literal(""), dosCifras]),
  /** Vacío = detección automática por el número de lotería. */
  socioGanadorId: z.union([z.literal(""), z.string().uuid("Selecciona un socio válido.")]),
  recaudo: monto,
  premio: monto,
  ganancia: monto,
  nota: z.string().trim().max(300, "La nota es demasiado larga."),
});

export type SorteoInput = z.infer<typeof sorteoSchema>;
