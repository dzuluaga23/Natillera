"use client";

import { ArchiveRestore, Loader2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { restaurarSocioDelPeriodo, restaurarSocioGlobal } from "@/app/(app)/admin/socios/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AsignacionPeriodoEnPapelera, SocioEnPapelera } from "@/modules/socios/queries";

type PapeleraSociosProps = {
  periodoId: string;
  periodoNombre: string;
  sociosEliminados: SocioEnPapelera[];
  asignacionesEliminadas: AsignacionPeriodoEnPapelera[];
};

export function PapeleraSocios({
  periodoId,
  periodoNombre,
  sociosEliminados,
  asignacionesEliminadas,
}: PapeleraSociosProps) {
  const router = useRouter();
  const [restaurando, setRestaurando] = useState<string | null>(null);
  const total = sociosEliminados.length + asignacionesEliminadas.length;

  async function restaurarGlobal(socioId: string) {
    setRestaurando(`socio:${socioId}`);
    const resultado = await restaurarSocioGlobal(socioId);
    setRestaurando(null);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Socio restaurado");
    router.refresh();
  }

  async function restaurarEnPeriodo(asignacionId: string) {
    setRestaurando(`periodo:${asignacionId}`);
    const resultado = await restaurarSocioDelPeriodo(periodoId, asignacionId);
    setRestaurando(null);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Socio restaurado en el periodo");
    router.refresh();
  }

  return (
    <section id="papelera-socios" className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-lg font-semibold">
            <ArchiveRestore className="size-4 text-secondary" />
            Papelera de socios
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Nada se borra físicamente. Restaura un socio o una asignación del periodo cuando lo
            necesites.
          </p>
        </div>
        <Badge variant="outline">{total} en papelera</Badge>
      </div>

      {total === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-border bg-background/60 p-5 text-center">
          <p className="text-sm font-medium">La papelera está vacía</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Cuando quites un socio del periodo o lo elimines del registro, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-5">
          {sociosEliminados.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Socios eliminados del registro</h4>
                <Badge variant="outline">{sociosEliminados.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {sociosEliminados.map((socio) => (
                  <li
                    key={socio.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{socio.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {socio.telefono || "Sin teléfono"} · Eliminado el {socio.eliminadoEl}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {socio.asignaciones.length > 0
                          ? `Se restaurará en: ${socio.asignaciones
                              .map(
                                (asignacion) =>
                                  `${asignacion.periodoNombre} (${asignacion.numeroPolla})`,
                              )
                              .join(", ")}`
                          : "Sin asignaciones activas al momento de eliminar"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9"
                      onClick={() => restaurarGlobal(socio.id)}
                      disabled={restaurando !== null}
                      aria-label={`Restaurar a ${socio.nombre}`}
                    >
                      {restaurando === `socio:${socio.id}` ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="size-3.5" />
                      )}
                      Restaurar socio
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {asignacionesEliminadas.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Quitados de {periodoNombre}</h4>
                <Badge variant="outline">{asignacionesEliminadas.length}</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {asignacionesEliminadas.map((asignacion) => (
                  <li
                    key={asignacion.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {asignacion.nombre}{" "}
                        <span className="money font-semibold text-secondary">
                          · {asignacion.numeroPolla}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {asignacion.telefono || "Sin teléfono"} ·{" "}
                        {asignacion.estado === "activo" ? "Activo" : "Retirado"} · Quitado el{" "}
                        {asignacion.eliminadoEl}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9"
                      onClick={() => restaurarEnPeriodo(asignacion.id)}
                      disabled={restaurando !== null}
                      aria-label={`Restaurar a ${asignacion.nombre} en el periodo`}
                    >
                      {restaurando === `periodo:${asignacion.id}` ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="size-3.5" />
                      )}
                      Restaurar en el periodo
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
