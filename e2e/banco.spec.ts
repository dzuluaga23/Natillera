import { expect, type Locator, type Page, test } from "@playwright/test";
import { limpiarMovimientoE2E } from "./db";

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

test("el admin registra y elimina un movimiento, y el banco cuadra", async ({ page }, testInfo) => {
  const referencia = `E2E banco ${testInfo.project.name}`;

  await limpiarMovimientoE2E(referencia);

  try {
    await iniciarSesion(page, "admin", "Admin123!");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/admin/banco");

    await expect(
      page.getByRole("heading", { name: "Bolsillos, movimientos y conciliación", level: 2 }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Conciliación", exact: true })).toBeVisible();
    await expect(page.getByText("Cuadra", { exact: true })).toBeVisible();
    await expect(page.getByText("Dinero en bolsillos")).toBeVisible();

    const efectivo = page.locator("article").filter({ hasText: "Efectivo" });
    const banco = page.locator("article").filter({ hasText: "Cuenta Bancolombia" });
    await expect(efectivo).toBeVisible();
    await expect(banco).toBeVisible();
    await expect(efectivo.getByRole("heading", { name: "Efectivo" })).toBeVisible();

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();

    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByRole("heading", { name: "Nuevo movimiento" })).toBeVisible();

    await dialogo.getByLabel("Monto (COP)").fill("50000");
    await dialogo.getByLabel("Referencia (opcional)").fill(referencia);
    await dialogo.getByLabel("Motivo (opcional)").fill("Ingreso de prueba");
    await activar(dialogo.getByRole("button", { name: "Registrar movimiento" }));

    await expect(page.getByText("Movimiento registrado")).toBeVisible();

    const fila = page.locator("tr").filter({ hasText: referencia });
    await expect(fila).toBeVisible();
    await expect(fila.getByText("50.000", { exact: false })).toBeVisible();

    await fila.getByRole("button", { name: "Eliminar movimiento" }).click();
    await fila.getByRole("button", { name: "Sí" }).click();

    await expect(page.getByText("Movimiento eliminado y saldos revertidos")).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: referencia })).toHaveCount(0);
    await expect(page.getByText("Cuadra", { exact: true })).toBeVisible();
  } finally {
    await limpiarMovimientoE2E(referencia);
  }
});
