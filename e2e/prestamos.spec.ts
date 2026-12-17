import { expect, type Locator, type Page, test } from "@playwright/test";
import { limpiarPrestamoE2E } from "./db";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** Activa con teclado para no depender de coordenadas dentro de diálogos altos. */
async function activar(boton: Locator) {
  await boton.press("Enter");
}

test("el admin crea un préstamo, registra un abono y lo elimina", async ({ page }, testInfo) => {
  const esMovil = testInfo.project.name === "movil";
  const socio = esMovil ? "Natalia Herrera" : "Camila Torres";
  const numeroPolla = esMovil ? "47" : "31";
  const nota = `Préstamo E2E ${testInfo.project.name}`;

  await limpiarPrestamoE2E(nota);

  try {
    await iniciarSesion(page, "admin", "Admin123!");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/admin/prestamos");

    await expect(
      page.getByRole("heading", { name: "Capital, intereses y abonos", level: 2 }),
    ).toBeVisible();
    await expect(page.getByText("Cartera prestada")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Préstamos del periodo" })).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: "Ana María Restrepo" })).toBeVisible();

    await page.getByRole("button", { name: "Nuevo préstamo" }).click();

    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByRole("heading", { name: "Nuevo préstamo" })).toBeVisible();

    await dialogo.getByLabel("Socio").selectOption({ label: `${numeroPolla} · ${socio}` });
    await dialogo.getByLabel("Capital prestado (COP)").fill("400000");
    await dialogo.getByLabel("Tasa mensual (%)").fill("5");
    await dialogo.getByLabel("Observaciones (opcional)").fill(nota);
    await activar(dialogo.getByRole("button", { name: "Registrar préstamo" }));

    await expect(page.getByText("Préstamo registrado")).toBeVisible();

    const fila = page.locator("tr").filter({ hasText: socio });
    await expect(fila).toBeVisible();
    await expect(fila.getByText("400.000").first()).toBeVisible();

    await fila.getByRole("button", { name: "Abonos" }).click();

    const dialogAbonos = page.getByRole("dialog");
    await expect(dialogAbonos.getByRole("heading", { name: `Abonos de ${socio}` })).toBeVisible();

    await dialogAbonos.getByLabel("Abono a capital (COP)").fill("100000");
    await activar(dialogAbonos.getByRole("button", { name: "Registrar abono" }));

    await expect(page.getByText("Abono registrado")).toBeVisible();
    await expect(dialogAbonos.getByText("300.000", { exact: false })).toBeVisible();

    await dialogAbonos.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await fila.getByRole("button", { name: `Eliminar préstamo de ${socio}` }).click();
    await fila.getByRole("button", { name: "Sí" }).click();

    await expect(page.getByText("Préstamo eliminado")).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: socio })).toHaveCount(0);
  } finally {
    await limpiarPrestamoE2E(nota);
  }
});

test("el socio ve su préstamo y los abonos en solo lectura", async ({ page }) => {
  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/prestamos");

  await expect(page.getByRole("heading", { name: "Mis préstamos", level: 2 })).toBeVisible();
  await expect(page.getByText("Saldo de capital")).toBeVisible();
  await expect(page.getByText("Interés sugerido del mes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Nuevo préstamo" })).toHaveCount(0);
  await expect(page.getByText("800.000", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Interés de diciembre")).toBeVisible();
});
