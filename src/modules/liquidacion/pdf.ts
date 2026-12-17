import PDFDocument from "pdfkit";
import { formatCOP, formatNumber } from "@/lib/money";
import type { EstadoCuenta } from "./estado-cuenta";
import type { LiquidacionVista } from "./queries";

const MARGEN = 40;

const COLOR = {
  texto: "#3B2F26",
  muted: "#7A6F63",
  primario: "#5F6F3E",
  secundario: "#7A5C43",
  destructivo: "#9C4A3C",
  borde: "#DDCFB8",
  fondo: "#F6F1E7",
  fondoSuave: "#FBF8F1",
};

const ETIQUETA_ESTADO_PERIODO: Record<string, string> = {
  activo: "Activo",
  en_liquidacion: "En liquidación",
  cerrado: "Cerrado",
};

function anchoUtil(doc: PDFKit.PDFDocument): number {
  return doc.page.width - MARGEN * 2;
}

function esperarBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    doc.on("data", (parte: Buffer) => partes.push(parte));
    doc.on("end", () => resolve(Buffer.concat(partes)));
    doc.on("error", reject);
  });
}

function fechaCorta(iso: string | null): string {
  if (!iso) return "-";
  const [anio, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${anio}`;
}

function linea(doc: PDFKit.PDFDocument, y: number, color = COLOR.borde): void {
  doc
    .save()
    .moveTo(MARGEN, y)
    .lineTo(doc.page.width - MARGEN, y)
    .lineWidth(0.8)
    .strokeColor(color)
    .stroke()
    .restore();
}

function asegurarEspacio(doc: PDFKit.PDFDocument, y: number, alto: number): number {
  if (y + alto <= doc.page.height - 86) return y;
  doc.addPage();
  return MARGEN;
}

function encabezado(
  doc: PDFKit.PDFDocument,
  titulo: string,
  subtitulo: string,
  derecha: string,
): number {
  const ancho = anchoUtil(doc);

  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(COLOR.primario)
    .text("Natillera", MARGEN, MARGEN - 8);
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(COLOR.muted)
    .text(subtitulo, MARGEN, MARGEN + 14, { width: ancho * 0.6 });

  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(COLOR.texto)
    .text(titulo, MARGEN, MARGEN - 8, { width: ancho, align: "right" });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(COLOR.muted)
    .text(derecha, MARGEN, MARGEN + 14, { width: ancho, align: "right" });

  linea(doc, MARGEN + 38);
  return MARGEN + 54;
}

function tituloSeccion(doc: PDFKit.PDFDocument, y: number, texto: string): number {
  doc.font("Helvetica-Bold").fontSize(11).fillColor(COLOR.secundario).text(texto, MARGEN, y);
  return y + 17;
}

type OpcionesFila = {
  negrita?: boolean;
  color?: string;
  fontSize?: number;
};

function filaValor(
  doc: PDFKit.PDFDocument,
  y: number,
  etiqueta: string,
  valor: string,
  opciones: OpcionesFila = {},
): number {
  const fuente = opciones.negrita ? "Helvetica-Bold" : "Helvetica";
  const tamano = opciones.fontSize ?? 10;
  const ancho = anchoUtil(doc);

  doc
    .font(fuente)
    .fontSize(tamano)
    .fillColor(COLOR.texto)
    .text(etiqueta, MARGEN, y, { width: ancho * 0.65 });
  doc
    .font(fuente)
    .fontSize(tamano)
    .fillColor(opciones.color ?? COLOR.texto)
    .text(valor, MARGEN, y, { width: ancho, align: "right" });

  return y + tamano + 6;
}

function celda(
  doc: PDFKit.PDFDocument,
  texto: string,
  x: number,
  y: number,
  ancho: number,
  align: "left" | "right" = "left",
): void {
  doc.text(texto, x, y, { width: ancho, align, height: 12, ellipsis: true });
}

function pies(doc: PDFKit.PDFDocument, textoIzquierdo: string): void {
  const rango = doc.bufferedPageRange();

  for (let i = rango.start; i < rango.start + rango.count; i += 1) {
    doc.switchToPage(i);
    const y = doc.page.height - 62;
    const ancho = anchoUtil(doc);

    doc
      .save()
      .moveTo(MARGEN, y - 8)
      .lineTo(doc.page.width - MARGEN, y - 8)
      .lineWidth(0.5)
      .strokeColor(COLOR.borde)
      .stroke()
      .restore();
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR.muted)
      .text(textoIzquierdo, MARGEN, y, { width: ancho * 0.75, lineBreak: false });
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR.muted)
      .text(`Página ${i - rango.start + 1} de ${rango.count}`, MARGEN, y, {
        width: ancho,
        align: "right",
        lineBreak: false,
      });
  }
}

/**
 * Estado de cuenta de un socio en PDF: resumen de liquidación, ahorro mes a
 * mes y préstamos del periodo.
 */
export async function generarEstadoCuentaPdf(
  estado: EstadoCuenta,
  generadoEl: string,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGEN,
    bufferPages: true,
    info: { Title: `Estado de cuenta - ${estado.socio.nombre}`, Author: "NatilleraApp" },
  });
  const terminado = esperarBuffer(doc);
  const ancho = anchoUtil(doc);
  const { socio, periodo } = estado;

  let y = encabezado(
    doc,
    "Estado de cuenta",
    `Generado el ${generadoEl}`,
    `${periodo.nombre} · ${ETIQUETA_ESTADO_PERIODO[periodo.estado] ?? periodo.estado}`,
  );

  // Tarjeta del socio
  doc.save().roundedRect(MARGEN, y, ancho, 52, 6).fill(COLOR.fondo).restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(COLOR.texto)
    .text(socio.nombre, MARGEN + 12, y + 10, { width: ancho * 0.6 });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(COLOR.muted)
    .text(
      `Número de polla ${socio.numeroPolla} · ${socio.estado === "retirado" ? "Retirado" : "Activo"}`,
      MARGEN + 12,
      y + 29,
      { width: ancho * 0.6 },
    );
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(COLOR.muted)
    .text(`Periodo ${periodo.nombre}`, MARGEN + 12, y + 10, {
      width: ancho - 24,
      align: "right",
    })
    .text(
      `${fechaCorta(periodo.fechaInicio)} al ${fechaCorta(periodo.fechaFin)}`,
      MARGEN + 12,
      y + 29,
      { width: ancho - 24, align: "right" },
    );
  y += 68;

  // Resumen de liquidación
  y = tituloSeccion(doc, y, "Resumen de liquidación");
  y = filaValor(doc, y, "Ahorros acumulados", formatCOP(socio.ahorros));
  y = filaValor(doc, y, "Parte de ganancias comunes", formatCOP(socio.parteGanancias));

  y += 2;
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(COLOR.secundario)
    .text("Deudas pendientes", MARGEN, y);
  y += 14;
  y = filaValor(doc, y, "Ahorro sin pagar", formatCOP(socio.deudaAhorro));
  y = filaValor(doc, y, "Polla sin pagar", formatCOP(socio.deudaPolla));
  y = filaValor(doc, y, "Mora pendiente", formatCOP(socio.deudaMora));
  y = filaValor(doc, y, "Saldo de préstamos", formatCOP(socio.deudaPrestamos));
  y = filaValor(doc, y, "Boletas de rifa sin pagar", formatCOP(socio.deudaRifas));
  y = filaValor(doc, y, "Total deudas", formatCOP(socio.deudas), { negrita: true });

  y += 4;
  linea(doc, y, COLOR.secundario);
  y += 8;
  y = filaValor(
    doc,
    y,
    socio.total < 0 ? "Saldo en contra" : "Total a entregar",
    formatCOP(socio.total),
    {
      negrita: true,
      fontSize: 13,
      color: socio.total < 0 ? COLOR.destructivo : COLOR.primario,
    },
  );

  if (estado.esProyeccion) {
    doc
      .font("Helvetica-Oblique")
      .fontSize(8.5)
      .fillColor(COLOR.muted)
      .text(
        `Proyección con las cuotas vencidas al ${fechaCorta(estado.hoy)}. El valor final se calcula al cerrar el periodo. Los premios de polla no se suman porque ya se pagaron en su mes.`,
        MARGEN,
        y,
        { width: ancho },
      );
    y += 26;
  }

  // Ahorro mes a mes
  y = asegurarEspacio(doc, y + 6, 240);
  y = tituloSeccion(doc, y, "Ahorro del periodo");

  const colMes = MARGEN;
  const colFecha = MARGEN + 115;
  const colCuota = MARGEN + 215;
  const colPagado = MARGEN + 305;
  const colEstado = MARGEN + 395;
  const anchoCuota = 85;
  const anchoPagado = 85;
  const anchoEstado = ancho - 395;

  // Encabezado de tabla
  doc
    .save()
    .rect(MARGEN, y - 3, ancho, 18)
    .fill(COLOR.fondo)
    .restore();
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLOR.texto);
  celda(doc, "Mes", colMes + 4, y + 1, 100);
  celda(doc, "Fecha límite", colFecha, y + 1, 90);
  celda(doc, "Cuota", colCuota, y + 1, anchoCuota, "right");
  celda(doc, "Pagado", colPagado, y + 1, anchoPagado, "right");
  celda(doc, "Estado", colEstado, y + 1, anchoEstado);
  y += 22;

  for (const cuota of estado.cuotas) {
    y = asegurarEspacio(doc, y, 17);
    doc.font("Helvetica").fontSize(8.5).fillColor(COLOR.texto);
    celda(doc, cuota.nombreMes, colMes + 4, y, 100);
    celda(doc, fechaCorta(cuota.fechaLimite), colFecha, y, 90);
    celda(doc, formatCOP(cuota.valorAhorro), colCuota, y, anchoCuota, "right");
    celda(doc, formatCOP(cuota.valorPagado), colPagado, y, anchoPagado, "right");
    doc
      .fontSize(8)
      .fillColor(
        cuota.estado === "pendiente" || cuota.estado === "parcial"
          ? COLOR.destructivo
          : COLOR.muted,
      );
    celda(doc, cuota.estadoEtiqueta, colEstado, y, anchoEstado);
    y += 16;
  }

  // Préstamos
  y = asegurarEspacio(doc, y + 10, 60);
  y = tituloSeccion(doc, y + 4, "Préstamos del periodo");

  if (estado.prestamos.length === 0) {
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR.muted)
      .text("Sin préstamos registrados en este periodo.", MARGEN, y);
    y += 18;
  } else {
    for (const prestamo of estado.prestamos) {
      y = asegurarEspacio(doc, y, 34);
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR.texto)
        .text(
          `Préstamo de ${formatCOP(prestamo.monto)} al ${prestamo.tasaMensual}% mensual · ${prestamo.estado === "pagado" ? "Pagado" : "Activo"}`,
          MARGEN,
          y,
          { width: ancho },
        );
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(COLOR.muted)
        .text(
          `Desembolso ${fechaCorta(prestamo.fechaDesembolso)} · Saldo ${formatCOP(prestamo.saldoCapital)} · Interés pagado ${formatCOP(prestamo.interesPagado)} · Capital pagado ${formatCOP(prestamo.capitalPagado)}`,
          MARGEN,
          y + 13,
          { width: ancho },
        );
      y += 30;
    }
  }

  pies(
    doc,
    "Documento informativo generado por NatilleraApp · Los valores definitivos son los registrados en el periodo.",
  );
  doc.end();

  return terminado;
}

function columnaValores(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  ancho: number,
  titulo: string,
  filas: { etiqueta: string; valor: string; negrita?: boolean }[],
): number {
  let cursor = y;

  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor(COLOR.secundario)
    .text(titulo, x, cursor, { width: ancho });
  cursor += 17;

  for (const fila of filas) {
    const fuente = fila.negrita ? "Helvetica-Bold" : "Helvetica";
    doc
      .font(fuente)
      .fontSize(9.5)
      .fillColor(COLOR.texto)
      .text(fila.etiqueta, x, cursor, { width: ancho * 0.6 });
    doc
      .font(fuente)
      .fontSize(9.5)
      .fillColor(COLOR.texto)
      .text(fila.valor, x, cursor, { width: ancho, align: "right" });
    cursor += 16;
  }

  return cursor;
}

/**
 * Resumen general de liquidación en PDF con todos los socios del periodo.
 */
export async function generarResumenLiquidacionPdf(
  vista: LiquidacionVista,
  generadoEl: string,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGEN,
    bufferPages: true,
    info: {
      Title: `Resumen de liquidación - ${vista.periodo.nombre}`,
      Author: "NatilleraApp",
    },
  });
  const terminado = esperarBuffer(doc);
  const ancho = anchoUtil(doc);
  const { resumen, socios, periodo } = vista;

  let y = encabezado(
    doc,
    "Resumen de liquidación",
    `${periodo.nombre} · ${ETIQUETA_ESTADO_PERIODO[periodo.estado] ?? periodo.estado} · Generado el ${generadoEl}`,
    vista.esProyeccion ? "Proyección" : "Cierre",
  );

  const mitad = (ancho - 16) / 2;
  const yIzquierda = columnaValores(doc, MARGEN, y, mitad, "Ganancias comunes", [
    { etiqueta: "Mora recaudada", valor: formatCOP(resumen.ganancias.mora) },
    { etiqueta: "Ganancia de polla", valor: formatCOP(resumen.ganancias.polla) },
    { etiqueta: "Ganancia de rifas", valor: formatCOP(resumen.ganancias.rifas) },
    { etiqueta: "Intereses de préstamos", valor: formatCOP(resumen.ganancias.intereses) },
    { etiqueta: "Total", valor: formatCOP(resumen.totalGanancias), negrita: true },
    {
      etiqueta: `Parte por socio (${formatNumber(resumen.sociosActivos)})`,
      valor: formatCOP(resumen.parteGanancias),
      negrita: true,
    },
  ]);

  const yDerecha = columnaValores(doc, MARGEN + mitad + 16, y, mitad, "Deudas pendientes", [
    { etiqueta: "Ahorro sin pagar", valor: formatCOP(resumen.deudas.ahorro) },
    { etiqueta: "Polla sin pagar", valor: formatCOP(resumen.deudas.polla) },
    { etiqueta: "Mora pendiente", valor: formatCOP(resumen.deudas.mora) },
    { etiqueta: "Saldo de préstamos", valor: formatCOP(resumen.deudas.prestamos) },
    { etiqueta: "Boletas de rifa sin pagar", valor: formatCOP(resumen.deudas.rifas) },
    { etiqueta: "Total", valor: formatCOP(resumen.deudas.total), negrita: true },
  ]);

  y = Math.max(yIzquierda, yDerecha) + 6;
  linea(doc, y);
  y += 10;

  y = filaValor(doc, y, "Total ahorros", formatCOP(resumen.totalAhorros));
  y = filaValor(doc, y, "Total ganancias repartidas", formatCOP(resumen.totalGananciasRepartidas));
  if (resumen.gananciasSinRepartir > 0) {
    y = filaValor(doc, y, "Sobrante sin repartir", formatCOP(resumen.gananciasSinRepartir));
  }
  y = filaValor(doc, y, "Total a entregar", formatCOP(resumen.totalAEntregar), {
    negrita: true,
    fontSize: 12,
    color: resumen.totalAEntregar < 0 ? COLOR.destructivo : COLOR.primario,
  });

  if (vista.esProyeccion) {
    doc
      .font("Helvetica-Oblique")
      .fontSize(8.5)
      .fillColor(COLOR.muted)
      .text(
        `Proyección con las cuotas vencidas al ${fechaCorta(vista.hoy)}. Al pasar el periodo a liquidación se incluyen todas las cuotas pendientes.`,
        MARGEN,
        y,
        { width: ancho },
      );
    y += 24;
  }

  // Tabla por socio
  y = asegurarEspacio(doc, y + 6, 80);
  y = tituloSeccion(doc, y + 4, "Liquidación por socio");

  const columnaNumero = MARGEN;
  const columnaNombre = MARGEN + 26;
  const columnaAhorros = MARGEN + 175;
  const columnaGanancias = MARGEN + 260;
  const columnaDeudas = MARGEN + 345;
  const columnaTotal = MARGEN + 430;
  const anchoColumna = 85;

  const encabezadoTabla = () => {
    doc
      .save()
      .rect(MARGEN, y - 3, ancho, 18)
      .fill(COLOR.fondo)
      .restore();
    doc.font("Helvetica-Bold").fontSize(8.2).fillColor(COLOR.texto);
    celda(doc, "#", columnaNumero + 4, y + 1, 22);
    celda(doc, "Socio", columnaNombre, y + 1, 145);
    celda(doc, "Ahorros", columnaAhorros, y + 1, anchoColumna, "right");
    celda(doc, "Ganancias", columnaGanancias, y + 1, anchoColumna, "right");
    celda(doc, "Deudas", columnaDeudas, y + 1, anchoColumna, "right");
    celda(doc, "Total", columnaTotal, y + 1, anchoColumna, "right");
    y += 20;
  };

  encabezadoTabla();

  for (const socio of socios) {
    if (y + 16 > doc.page.height - 86) {
      doc.addPage();
      y = MARGEN + 4;
      encabezadoTabla();
    }

    doc.font("Helvetica").fontSize(8.2).fillColor(COLOR.texto);
    celda(doc, socio.numeroPolla, columnaNumero + 4, y, 22);
    celda(
      doc,
      socio.estado === "retirado" ? `${socio.nombre} (retirado)` : socio.nombre,
      columnaNombre,
      y,
      145,
    );
    celda(doc, formatCOP(socio.ahorros), columnaAhorros, y, anchoColumna, "right");
    celda(doc, formatCOP(socio.parteGanancias), columnaGanancias, y, anchoColumna, "right");
    celda(doc, formatCOP(socio.deudas), columnaDeudas, y, anchoColumna, "right");
    doc.fillColor(socio.total < 0 ? COLOR.destructivo : COLOR.texto);
    celda(doc, formatCOP(socio.total), columnaTotal, y, anchoColumna, "right");
    y += 14;
  }

  y = asegurarEspacio(doc, y + 4, 22);
  linea(doc, y);
  y += 6;
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLOR.texto);
  celda(doc, "Totales", columnaNombre, y, 145);
  celda(doc, formatCOP(resumen.totalAhorros), columnaAhorros, y, anchoColumna, "right");
  celda(
    doc,
    formatCOP(resumen.totalGananciasRepartidas),
    columnaGanancias,
    y,
    anchoColumna,
    "right",
  );
  celda(doc, formatCOP(resumen.deudas.total), columnaDeudas, y, anchoColumna, "right");
  doc.fillColor(resumen.totalAEntregar < 0 ? COLOR.destructivo : COLOR.texto);
  celda(doc, formatCOP(resumen.totalAEntregar), columnaTotal, y, anchoColumna, "right");

  pies(
    doc,
    "Resumen informativo generado por NatilleraApp · Los valores definitivos son los registrados en el periodo.",
  );
  doc.end();

  return terminado;
}
