"use client";

import { CheckCircle2, Dice5, Loader2, Pencil, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { guardarBoleta, reasignarBoletas } from "@/app/(app)/admin/rifas/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatCOP } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BoletaVista, RifaVista, SocioRifaVista } from "@/modules/rifas/queries";

type FiltroBoletas = "todas" | "pagadas" | "pendientes";

type RifaDetalleDialogProps = {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  rifa: RifaVista;
  socios: SocioRifaVista[];
  editable: boolean;
  filtroInicial?: FiltroBoletas;
  onEditar: () => void;
};

function primerNombre(nombre: string | null): string {
  return nombre?.split(" ")[0] ?? "Libre";
}

export function RifaDetalleDialog({
  abierto,
  onOpenChange,
  rifa,
  socios,
  editable,
  filtroInicial = "todas",
  onEditar,
}: RifaDetalleDialogProps) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<FiltroBoletas>(filtroInicial);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [socioId, setSocioId] = useState("");
  const [pagada, setPagada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [reconfirmar, setReconfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boleta: BoletaVista | null =
    rifa.boletas.find((item) => item.numero === seleccionada) ?? null;

  const numerosPagados = rifa.boletas.filter((item) => item.pagada);
  const numerosPendientes = rifa.boletas.filter((item) => !item.pagada);
  const boletasFiltradas =
    filtro === "pagadas"
      ? numerosPagados
      : filtro === "pendientes"
        ? numerosPendientes
        : rifa.boletas;
  const porcentajePagado =
    rifa.totalBoletas > 0 ? Math.round((rifa.boletasPagadas / rifa.totalBoletas) * 100) : 0;

  const filtros: { valor: FiltroBoletas; etiqueta: string; total: number }[] = [
    { valor: "todas", etiqueta: "Todas", total: rifa.totalBoletas },
    { valor: "pagadas", etiqueta: "Pagadas", total: numerosPagados.length },
    { valor: "pendientes", etiqueta: "Pendientes", total: numerosPendientes.length },
  ];

  function seleccionar(item: BoletaVista) {
    setSeleccionada(item.numero);
    setSocioId(item.socioId ?? "");
    setPagada(item.pagada);
    setError(null);
  }

  async function guardar() {
    if (!boleta) return;

    setEnviando(true);
    setError(null);

    const resultado = await guardarBoleta(rifa.id, {
      numero: boleta.numero,
      socioId,
      pagada,
    });

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success(`Boleta ${boleta.numero} actualizada`);
    router.refresh();
  }

  async function reasignar() {
    setEnviando(true);
    setError(null);

    const resultado = await reasignarBoletas(rifa.id);

    setEnviando(false);

    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    toast.success("Boletas repartidas al azar");
    setSeleccionada(null);
    setReconfirmar(false);
    router.refresh();
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader className="shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{rifa.nombre}</DialogTitle>
            <Badge variant={rifa.estado === "abierta" ? "secondary" : "outline"}>
              {rifa.estado === "abierta" ? "Abierta" : "Cerrada"}
            </Badge>
          </div>
          <DialogDescription>
            {rifa.totalBoletas} boletas de {formatCOP(rifa.valorBoleta)}. Toca un número para
            cambiar su dueño o marcarlo como pagado.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-background/60 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Recaudado</p>
              <p className="money mt-0.5 font-semibold">{formatCOP(rifa.recaudoPagado)}</p>
              <p className="text-xs text-muted-foreground">
                {rifa.boletasPagadas} de {rifa.totalBoletas} pagadas
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Pendiente</p>
              <p className="money mt-0.5 font-semibold">{formatCOP(rifa.recaudoPendiente)}</p>
              <p className="text-xs text-muted-foreground">{rifa.boletasPendientes} por cobrar</p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Ganancia</p>
              <p className="money mt-0.5 font-semibold">{formatCOP(rifa.ganancia)}</p>
              <p className="text-xs text-muted-foreground">
                {formatCOP(rifa.gananciaPorSocio)} por socio
              </p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium">Avance de pagos</span>
              <span className="money text-muted-foreground">{porcentajePagado}% completado</span>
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

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
            <span className="flex items-center gap-1.5">
              <Trophy className="size-4 text-secondary" />
              {rifa.numeroGanador ? (
                <>
                  Número ganador <strong className="money">{rifa.numeroGanador}</strong>
                  {rifa.socioGanador ? ` · ${rifa.socioGanador}` : " · sin socio asignado"}
                </>
              ) : (
                "Sin número ganador"
              )}
            </span>
            <span className="text-xs text-muted-foreground">Premio {formatCOP(rifa.premio)}</span>
          </div>

          <fieldset
            className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 border-0 p-0"
            aria-label="Filtrar boletas"
          >
            {filtros.map((opcion) => (
              <Button
                key={opcion.valor}
                type="button"
                size="sm"
                variant={filtro === opcion.valor ? "default" : "outline"}
                aria-pressed={filtro === opcion.valor}
                onClick={() => setFiltro(opcion.valor)}
              >
                {opcion.etiqueta} ({opcion.total})
              </Button>
            ))}
          </fieldset>

          {boletasFiltradas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-background/40 px-3 py-4 text-center text-xs text-muted-foreground">
              {filtro === "pagadas"
                ? "Todavía no hay boletas pagadas."
                : "No hay boletas pendientes por pagar."}
            </p>
          ) : (
            <div className="grid grid-cols-10 gap-1">
              {boletasFiltradas.map((item) => {
                const esGanadora = rifa.numeroGanador === item.numero;
                const activa = seleccionada === item.numero;

                return (
                  <button
                    key={item.numero}
                    type="button"
                    onClick={() => seleccionar(item)}
                    title={`${item.numero} · ${item.socio ?? "libre"}${item.pagada ? " · pagada" : ""}`}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center rounded-md border px-0.5 text-center transition-colors",
                      item.pagada
                        ? "border-primary/40 bg-primary/10"
                        : "border-dashed border-border bg-background/40",
                      esGanadora && "ring-2 ring-secondary",
                      activa && "ring-2 ring-foreground",
                    )}
                  >
                    <span className="money text-xs font-semibold leading-none">{item.numero}</span>
                    <span className="mt-0.5 w-full truncate text-[8px] leading-tight text-muted-foreground">
                      {primerNombre(item.socio)}
                    </span>
                    {item.pagada && <CheckCircle2 className="mt-0.5 size-2.5 text-primary" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border border-primary/40 bg-primary/10" />
              Pagada
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border border-dashed border-border" />
              Pendiente
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-secondary" />
              Ganadora
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <section
              aria-label="Números pagados"
              className="rounded-lg border border-border bg-background/60 p-3"
            >
              <p className="text-xs font-medium">Números pagados ({numerosPagados.length})</p>
              {numerosPagados.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground">Ninguno todavía.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1">
                  {numerosPagados.map((item) => (
                    <button
                      key={item.numero}
                      type="button"
                      onClick={() => seleccionar(item)}
                      aria-label={`Seleccionar boleta pagada ${item.numero}`}
                      className="money rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-xs font-semibold"
                    >
                      {item.numero}
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section
              aria-label="Números pendientes por pagar"
              className="rounded-lg border border-border bg-background/60 p-3"
            >
              <p className="text-xs font-medium">
                Números pendientes por pagar ({numerosPendientes.length})
              </p>
              {numerosPendientes.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground">Ninguno. Todo está pagado.</p>
              ) : (
                <div className="mt-2 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                  {numerosPendientes.map((item) => (
                    <button
                      key={item.numero}
                      type="button"
                      onClick={() => seleccionar(item)}
                      aria-label={`Seleccionar boleta pendiente ${item.numero}`}
                      className="money rounded-md border border-dashed border-border px-1.5 py-0.5 text-xs"
                    >
                      {item.numero}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {boleta && (
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  Boleta <span className="money font-semibold">{boleta.numero}</span>
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={pagada}
                    disabled={!editable}
                    onChange={(evento) => setPagada(evento.target.checked)}
                  />
                  Pagada
                </label>
              </div>

              <div className="mt-2 grid gap-1.5">
                <Label htmlFor={`boleta-socio-${boleta.numero}`}>Socio dueño</Label>
                <select
                  id={`boleta-socio-${boleta.numero}`}
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                  value={socioId}
                  disabled={!editable}
                  onChange={(evento) => setSocioId(evento.target.value)}
                >
                  <option value="">Sin asignar</option>
                  {socios.map((socio) => (
                    <option key={socio.socioId} value={socio.socioId}>
                      {socio.numeroPolla} · {socio.nombre}
                      {socio.estado === "retirado" ? " (retirado)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {pagada
                    ? "Boleta pagada"
                    : `Debe ${formatCOP(rifa.valorBoleta)} si está asignada`}
                </p>
                {editable && (
                  <Button type="button" size="sm" onClick={guardar} disabled={enviando}>
                    {enviando && <Loader2 className="size-3.5 animate-spin" />}
                    Guardar boleta
                  </Button>
                )}
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="shrink-0">
          {editable && (
            <div className="mr-auto flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onEditar}>
                <Pencil className="size-3.5" />
                Editar rifa
              </Button>
              {reconfirmar ? (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={reasignar}
                    disabled={enviando}
                  >
                    {enviando && <Loader2 className="size-3.5 animate-spin" />}
                    Sí, repartir
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setReconfirmar(false)}
                    disabled={enviando}
                  >
                    No
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setReconfirmar(true)}
                >
                  <Dice5 className="size-3.5" />
                  Repartir al azar
                </Button>
              )}
            </div>
          )}
          <DialogClose render={<Button variant="outline" type="button" />}>Cerrar</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
