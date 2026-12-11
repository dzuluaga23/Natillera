import { z } from "zod";

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida en formato AAAA-MM-DD.");

const monto = z
  .number({ error: "Escribe un monto entero en pesos." })
  .int("El monto debe ser un número entero.")
  .min(0, "El monto no puede ser negativo.")
  .max(100_000_000, "El monto es demasiado alto.");

export const cuotaSchema = z
  .object({
    valorAhorro: monto,
    fechaLimite: fechaIso,
    fechaPago: z.union([z.literal(""), fechaIso]),
    valorPagado: monto,
    pollaPagada: z.boolean(),
    pollaValorPagado: monto,
    pollaFechaPago: z.union([z.literal(""), fechaIso]),
    moraFinal: monto,
    moraPagada: z.boolean(),
    nota: z.string().trim().max(300, "La nota es demasiado larga."),
  })
  .superRefine((datos, ctx) => {
    if (!datos.fechaPago && datos.valorPagado > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaPago"],
        message: "Indica la fecha en que se recibió el pago.",
      });
    }

    if (datos.fechaPago && datos.valorPagado <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["valorPagado"],
        message: "El valor pagado debe ser mayor a cero.",
      });
    }

    if (datos.pollaPagada && !datos.pollaFechaPago) {
      ctx.addIssue({
        code: "custom",
        path: ["pollaFechaPago"],
        message: "Indica la fecha en que se recibió la polla.",
      });
    }

    if (datos.pollaPagada && datos.pollaValorPagado <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["pollaValorPagado"],
        message: "El valor de la polla debe ser mayor a cero.",
      });
    }
  });

export type CuotaInput = z.infer<typeof cuotaSchema>;
