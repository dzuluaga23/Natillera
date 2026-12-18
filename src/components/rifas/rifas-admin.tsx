"use client";

import { CalendarDays, Dice5, Loader2, Pencil, Plus, Ticket, Trash2, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { eliminarRifa } from "@/app/(app)/admin/rifas/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCOP } from "@/lib/money";
import { formatFechaCorta } from "@/lib/periods";
import type { RifasVista } from "@/modules/rifas/queries";
import { RifaDetalleDialog } from "./rifa-detalle-dialog";
import { RifaDialog } from "./rifa-dialog";

type RifasAdminProps = {
  vista: RifasVista;
  editable: boolean;
};

export function RifasAdmin({ vista, editable }: RifasAdminProps) {
  const router = useRouter();
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [filtroDetalle, setFiltroDetalle] = useState<"todas" | "pagadas" | "pendientes">("todas");
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function abrirDetalle(rifaId: string, filtro: "todas" | "pagadas" | "pendientes" = "todas") {
    setDetalleId(rifaId);
    setFiltroDetalle(filtro);
  }

  const rifaEditando = editandoId ? vista.rifas.find((rifa) => rifa.id === editandoId) : null;
  const rifaDetalle = detalleId ? vista.rifas.find((rifa) => rifa.id === detalleId) : null;
  const sociosActivos = vista.socios.filter((socio) => socio.estado === "activo").length;

  async function borrar(rifaId: string) {
    setEnviando(true);
    const resultado = await eliminarRifa(rifaId);
    setEnviando(false);

    if (!resultado.ok) {
      toast.error(resultado.error);
      return;
    }

    toast.success("Rifa eliminada");
    setEliminandoId(null);
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">Rifas del periodo</h2>
          <p className="text-xs text-muted-foreground">
            Cada rifa usa los 100 números del 00 al 99. Al crearla se reparten entre los socios
            activos.
          </p>
        </div>
        {editable && (
          <Button type="button" onClick={() => setCreando(true)} className="h-9">
            <Plus className="size-4" />
            Nueva rifa
          </Button>
        )}
      </div>

      {vista.rifas.length === 0 ? (
        <div className="mt-4 rounded-xl bg-card p-6 text-center ring-1 ring-border">
          <Ticket className="mx-auto size-6 text-secondary" />
          <p className="mt-2 font-medium">Todavía no hay rifas</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {editable
              ? "Crea la primera rifa: el sistema reparte las 100 boletas entre los socios."
              : "Cuando el administrador cree una rifa verás aquí tus boletas."}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {vista.rifas.map((rifa) => {
            const porcentajePagado =
              rifa.totalBoletas > 0
                ? Math.round((rifa.boletasPagadas / rifa.totalBoletas) * 100)
                : 0;

            return (
              <article key={rifa.id} className="rounded-xl bg-card p-4 ring-1 ring-border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-semibold">{rifa.nombre}</h3>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="size-3.5" />
                      {formatFechaCorta(rifa.fecha)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={rifa.estado === "abierta" ? "secondary" : "outline"}>
                      {rifa.estado === "abierta" ? "Abierta" : "Cerrada"}
                    </Badge>
                    <Badge variant="outline">{rifa.totalBoletas} boletas</Badge>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Premio
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.premio)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Boleta
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.valorBoleta)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Recaudado
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.recaudoPagado)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Pendiente
                    </p>
                    <p className="money font-semibold">{formatCOP(rifa.recaudoPendiente)}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium">Avance de pagos</span>
                    <span className="money text-muted-foreground">
                      {rifa.boletasPagadas} de {rifa.totalBoletas} boletas pagadas ·{" "}
                      {porcentajePagado}%
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label={`Avance de pagos de ${rifa.nombre}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={porcentajePagado}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${porcentajePagado}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {rifa.boletasPendientes === 0
                      ? "Todas las boletas están pagadas."
                      : `Faltan ${rifa.boletasPendientes} número(s) por pagar.`}
                  </p>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Trophy className="size-3.5" />
                    Ganancia {formatCOP(rifa.ganancia)} · {formatCOP(rifa.gananciaPorSocio)} por
                    socio
                  </span>
                  {rifa.numeroGanador && (
                    <Badge variant="outline">
                      Ganador {rifa.numeroGanador}
                      {rifa.socioGanador ? ` · ${rifa.socioGanador}` : ""}
                    </Badge>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => abrirDetalle(rifa.id)}
                  >
                    <Ticket className="size-3.5" />
                    Ver boletas
                  </Button>
                  {rifa.boletasPendientes > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => abrirDetalle(rifa.id, "pendientes")}
                    >
                      <Ticket className="size-3.5" />
                      Ver pendientes ({rifa.boletasPendientes})
                    </Button>
                  )}
                  {editable && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditandoId(rifa.id)}
                      >
                        <Pencil className="size-3.5" />
                        Editar
                      </Button>
                      {eliminandoId === rifa.id ? (
                        <span className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => borrar(rifa.id)}
                            disabled={enviando}
                          >
                            {enviando && <Loader2 className="size-3.5 animate-spin" />}
                            Sí, eliminar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setEliminandoId(null)}
                            disabled={enviando}
                          >
                            No
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEliminandoId(rifa.id)}
                        >
                          <Trash2 className="size-3.5" />
                          Eliminar
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <Dice5 className="mt-0.5 size-3.5 shrink-0" />
        Con {sociosActivos} socios activos, cada uno recibe{" "}
        {Math.floor(100 / Math.max(1, sociosActivos))} boleta(s). El sobrante se reparte entre los
        primeros y puedes ajustarlo a mano en cada número.
      </p>

      {creando && (
        <RifaDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setCreando(false);
          }}
          periodoId={vista.periodo.id}
          sociosActivos={sociosActivos}
        />
      )}

      {rifaEditando && (
        <RifaDialog
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) setEditandoId(null);
          }}
          periodoId={vista.periodo.id}
          rifa={rifaEditando}
          sociosActivos={sociosActivos}
        />
      )}

      {rifaDetalle && (
        <RifaDetalleDialog
          key={`${rifaDetalle.id}-${filtroDetalle}`}
          abierto
          onOpenChange={(abierto) => {
            if (!abierto) {
              setDetalleId(null);
              setFiltroDetalle("todas");
            }
          }}
          rifa={rifaDetalle}
          socios={vista.socios}
          editable={editable}
          filtroInicial={filtroDetalle}
          onEditar={() => {
            setDetalleId(null);
            setFiltroDetalle("todas");
            setEditandoId(rifaDetalle.id);
          }}
        />
      )}
    </div>
  );
}
