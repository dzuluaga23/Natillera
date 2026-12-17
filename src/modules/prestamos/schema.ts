import { z } from "zod";

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida en formato AAAA-MM-DD.");

const monto = z
  .number({ error: "Escribe un monto entero en pesos." })
  .int("El monto debe ser un número entero.")
  .min(0, "El monto no puede ser negativo.")
  .max(100_000_000, "El monto es demasiado alto.");

export const prestamoSchema = z.object({
  socioId: z.string().uuid("Selecciona un socio válido."),
  monto: monto.min(1, "El préstamo debe ser mayor que cero."),
  tasaMensual: z
    .number({ error: "Escribe la tasa mensual." })
    .int("La tasa debe ser un porcentaje entero.")
    .min(0, "La tasa no puede ser negativa.")
    .max(100, "La tasa no puede superar el 100%."),
  fechaDesembolso: fechaIso,
  nota: z.string().trim().max(300, "La nota es demasiado larga."),
});

export type PrestamoInput = z.infer<typeof prestamoSchema>;

export const pagoPrestamoSchema = z
  .object({
    fecha: fechaIso,
    interes: monto,
    capital: monto,
    nota: z.string().trim().max(300, "La nota es demasiado larga."),
  })
  .refine((datos) => datos.interes + datos.capital > 0, {
    message: "Registra al menos interés o abono a capital.",
    path: ["capital"],
  });

export type PagoPrestamoInput = z.infer<typeof pagoPrestamoSchema>;
