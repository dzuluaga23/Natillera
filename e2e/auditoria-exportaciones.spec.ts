import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { idSocioPorNombre, limpiarMovimientoE2E } from "./db";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function activar(boton: Locator) {
  await boton.press("Enter");
}

function hoyBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

async function descargar(page: Page, enlace: Locator): Promise<{ nombre: string; bytes: Buffer }> {
  const [descarga] = await Promise.all([page.waitForEvent("download"), enlace.click()]);
  const ruta = await descarga.path();

  expect(ruta).not.toBeNull();

  return {
    nombre: descarga.suggestedFilename(),
    bytes: readFileSync(ruta as string),
  };
}

test("el admin descarga estados de cuenta PDF y exporta ahorros y liquidación a CSV", async ({
  page,
}) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/liquidacion");
  await expect(page.getByRole("heading", { name: "Cierre del periodo", level: 2 })).toBeVisible();

  const resumenPdf = await descargar(
    page,
    page.getByRole("link", { name: "Resumen PDF", exact: true }),
  );
  expect(resumenPdf.nombre).toMatch(/^resumen-liquidacion-.*\.pdf$/);
  expect(resumenPdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");

  const liquidacionCsv = await descargar(
    page,
    page.getByRole("link", { name: "Exportar CSV", exact: true }),
  );
  expect(liquidacionCsv.nombre).toMatch(/^liquidacion-.*\.csv$/);
  const textoLiquidacion = liquidacionCsv.bytes.toString("utf8");
  expect(textoLiquidacion.charCodeAt(0)).toBe(0xfeff);
  expect(textoLiquidacion).toContain("Número;Socio;Estado;Ahorros");
  expect(textoLiquidacion).toContain("Ana María Restrepo");

  const filaAna = page.locator("tr").filter({ hasText: "Ana María Restrepo" });
  const estadoCuentaPdf = await descargar(
    page,
    filaAna.getByRole("link", { name: "Estado de cuenta PDF de Ana María Restrepo" }),
  );
  expect(estadoCuentaPdf.nombre).toMatch(/^estado-cuenta-ana-maria-restrepo-.*\.pdf$/);
  expect(estadoCuentaPdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  expect(estadoCuentaPdf.bytes.length).toBeGreaterThan(1_000);

  await page.goto("/admin/ahorros");
  await expect(page.getByRole("heading", { name: "Ahorros y mora", level: 2 })).toBeVisible();
  const ahorrosCsv = await descargar(
    page,
    page.getByRole("link", { name: "Exportar CSV", exact: true }),
  );
  expect(ahorrosCsv.nombre).toMatch(/^matriz-ahorros-.*\.csv$/);
  const textoAhorros = ahorrosCsv.bytes.toString("utf8");
  expect(textoAhorros.charCodeAt(0)).toBe(0xfeff);
  expect(textoAhorros).toContain("Número;Socio;Estado;Diciembre;Enero");
  expect(textoAhorros).toContain("Ana María Restrepo");
});

test("el socio descarga su estado de cuenta y no puede acceder a datos de otros", async ({
  page,
  request,
}) => {
  expect((await request.get("/api/pdf/liquidacion")).status()).toBe(401);
  expect((await request.get("/api/exportar/liquidacion")).status()).toBe(401);

  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/liquidacion");
  await expect(page.getByRole("heading", { name: "Mi liquidación", level: 2 })).toBeVisible();

  const pdf = await descargar(page, page.getByRole("link", { name: "Descargar PDF", exact: true }));
  expect(pdf.nombre).toMatch(/^estado-cuenta-ana-maria-restrepo-.*\.pdf$/);
  expect(pdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  expect(pdf.bytes.length).toBeGreaterThan(1_000);

  const otroSocioId = await idSocioPorNombre("Carlos Andrés Pérez");
  expect((await page.request.get(`/api/pdf/estado-cuenta/${otroSocioId}`)).status()).toBe(403);
  expect((await page.request.get("/api/pdf/liquidacion")).status()).toBe(403);
  expect((await page.request.get("/api/exportar/ahorros")).status()).toBe(403);
  expect((await page.request.get("/api/exportar/liquidacion")).status()).toBe(403);
});

test("el admin filtra la auditoría y restaura un movimiento desde la papelera", async ({
  page,
}, testInfo) => {
  const marca = `${testInfo.project.name} ${Date.now()}`;
  const referencia = `E2E papelera ${marca}`;
  const motivo = `Motivo papelera ${marca}`;
  const monto = 53_217;

  await limpiarMovimientoE2E(referencia);

  try {
    await iniciarSesion(page, "admin", "Admin123!");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/admin/banco");
    await expect(page.getByText("Cuadra", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByRole("heading", { name: "Nuevo movimiento" })).toBeVisible();
    await dialogo.getByLabel("Monto (COP)").fill(String(monto));
    await dialogo.getByLabel("Referencia (opcional)").fill(referencia);
    await dialogo.getByLabel("Motivo (opcional)").fill(motivo);
    await activar(dialogo.getByRole("button", { name: "Registrar movimiento" }));
    await expect(page.getByText("Movimiento registrado")).toBeVisible();

    const filaBanco = page.locator("tr").filter({ hasText: referencia });
    await expect(filaBanco).toBeVisible();
    await filaBanco.getByRole("button", { name: "Eliminar movimiento" }).click();
    await filaBanco.getByRole("button", { name: "Sí" }).click();
    await expect(page.getByText("Movimiento eliminado y saldos revertidos")).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: referencia })).toHaveCount(0);

    await page.goto("/admin/auditoria");
    await expect(
      page.getByRole("heading", { name: "Auditoría y papelera", level: 2 }),
    ).toBeVisible();
    await expect(page.getByText("Historial de cambios").first()).toBeVisible();

    await page.getByLabel("Tabla").selectOption("movimientos");
    await page.getByLabel("Acción").selectOption("eliminar");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/tabla=movimientos/);
    await expect(page).toHaveURL(/accion=eliminar/);

    const filaAuditoria = page.locator("tbody tr").first();
    await expect(filaAuditoria).toBeVisible();
    await expect(filaAuditoria).toContainText("Movimientos de banco");
    await expect(filaAuditoria).toContainText("Eliminar");
    await filaAuditoria.getByText("Ver cambio").click();
    await expect(filaAuditoria.getByText("Antes", { exact: true })).toBeVisible();

    const hoy = hoyBogota();
    await page.getByLabel("Desde").fill(hoy);
    await page.getByLabel("Hasta").fill(hoy);
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(new RegExp(`desde=${hoy}`));
    await expect(page).toHaveURL(new RegExp(`hasta=${hoy}`));
    await expect(page.locator("tbody tr").first()).toBeVisible();

    await page.getByRole("link", { name: "Limpiar", exact: true }).click();
    await expect(page).not.toHaveURL(/tabla=movimientos/);

    await page.getByRole("link", { name: "Papelera", exact: true }).click();
    await expect(page).toHaveURL(/seccion=papelera/);
    await expect(page.getByText("Papelera de socios")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Papelera general del periodo" })).toBeVisible();

    const itemPapelera = page.locator("#papelera-general li").filter({ hasText: motivo });
    await expect(itemPapelera).toBeVisible();
    // En móvil la página puede tardar en hidratar; reintentamos con teclado hasta ver el toast.
    await expect(async () => {
      const botonRestaurar = itemPapelera.getByRole("button", { name: /Restaurar movimiento/ });

      if ((await botonRestaurar.count()) > 0) {
        await botonRestaurar.press("Enter");
      }

      await expect(page.getByText("Movimiento restaurado", { exact: true })).toBeVisible({
        timeout: 4_000,
      });
    }).toPass({ timeout: 20_000 });
    await expect(page.locator("#papelera-general li").filter({ hasText: motivo })).toHaveCount(0);

    await page.goto("/admin/banco");
    await expect(page.locator("tr").filter({ hasText: referencia })).toBeVisible();
    await expect(page.getByText("Cuadra", { exact: true })).toBeVisible();
  } finally {
    await limpiarMovimientoE2E(referencia);
  }
});
