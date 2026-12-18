import { expect, type Locator, type Page, test } from "@playwright/test";
import { limpiarRifaE2E } from "./db";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

function nombreRifaDePrueba(proyecto: string) {
  return `Rifa E2E ${proyecto}`;
}

/** Activa con teclado para no depender de coordenadas dentro de diálogos altos. */
async function activar(boton: Locator) {
  await boton.press("Enter");
}

test("el admin ve la rifa abierta y sus 100 boletas", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/rifas");

  await expect(
    page.getByRole("heading", { name: "Boletas, pagos y ganancias", level: 2 }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rifas del periodo" })).toBeVisible();
  await expect(page.getByText("Recaudado en boletas")).toBeVisible();

  const rifa = page.locator("article").filter({ hasText: "Rifa de Navidad" });
  await expect(rifa).toBeVisible();
  await expect(rifa.getByText(/Abierta|Cerrada/)).toBeVisible();
  await expect(rifa.getByText("100 boletas", { exact: true })).toBeVisible();
  await expect(rifa.getByText("Avance de pagos")).toBeVisible();
  await expect(rifa.getByRole("progressbar")).toBeVisible();

  await rifa.getByRole("button", { name: "Ver boletas" }).click();

  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText(/100 boletas de/)).toBeVisible();
  await expect(dialogo.getByText(/\d+ de 100 pagadas/)).toBeVisible();
  await expect(dialogo.locator("button[title]")).toHaveCount(100);
  await expect(dialogo.getByRole("button", { name: "Todas (100)" })).toBeVisible();
  await expect(dialogo.getByRole("button", { name: /^Pagadas \(\d+\)$/ })).toBeVisible();
  await expect(dialogo.getByRole("button", { name: /^Pendientes \(\d+\)$/ })).toBeVisible();
  await expect(dialogo.getByRole("progressbar")).toBeVisible();

  const pagados = dialogo.getByRole("region", { name: "Números pagados" });
  const pendientes = dialogo.getByRole("region", { name: "Números pendientes por pagar" });
  await expect(pagados).toBeVisible();
  await expect(pendientes).toBeVisible();

  await dialogo.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("el admin crea una rifa, marca una boleta pagada y elimina la rifa", async ({
  page,
}, testInfo) => {
  const nombre = nombreRifaDePrueba(testInfo.project.name);

  await limpiarRifaE2E(nombre);

  try {
    await iniciarSesion(page, "admin", "Admin123!");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/admin/rifas");
    await page.getByRole("button", { name: "Nueva rifa" }).click();

    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByRole("heading", { name: "Nueva rifa" })).toBeVisible();

    await dialogo.getByLabel("Nombre de la rifa").fill(nombre);
    await dialogo.getByLabel("Premio (COP)").fill("500000");
    await dialogo.getByLabel("Valor de la boleta (COP)").fill("10000");
    await activar(dialogo.getByRole("button", { name: "Crear rifa" }));

    await expect(page.getByText("Rifa creada con 100 boletas")).toBeVisible();

    const rifa = page.locator("article").filter({ hasText: nombre });
    await expect(rifa).toBeVisible();
    await expect(rifa.getByText("100 boletas", { exact: true })).toBeVisible();
    await expect(rifa.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");

    await rifa.getByRole("button", { name: "Ver boletas" }).click();
    await expect(dialogo.getByRole("heading", { name: nombre })).toBeVisible();
    await expect(dialogo.getByText("0 de 100 pagadas")).toBeVisible();

    await activar(dialogo.locator('button[title^="00 ·"]'));
    await dialogo.getByRole("checkbox", { name: "Pagada" }).check();
    await activar(dialogo.getByRole("button", { name: "Guardar boleta" }));

    await expect(page.getByText("Boleta 00 actualizada")).toBeVisible();
    await expect(dialogo.getByText("1 de 100 pagadas")).toBeVisible();
    await expect(dialogo.getByRole("button", { name: "Pagadas (1)" })).toBeVisible();
    await expect(dialogo.getByRole("button", { name: "Pendientes (99)" })).toBeVisible();
    await expect(dialogo.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await expect(dialogo.getByText("1% completado")).toBeVisible();

    const pagados = dialogo.getByRole("region", { name: "Números pagados" });
    const pendientes = dialogo.getByRole("region", { name: "Números pendientes por pagar" });
    await expect(
      pagados.getByRole("button", { name: "Seleccionar boleta pagada 00" }),
    ).toBeVisible();
    await expect(pendientes.getByRole("button")).toHaveCount(99);
    await expect(
      pendientes.getByRole("button", { name: "Seleccionar boleta pendiente 00" }),
    ).toHaveCount(0);

    await activar(dialogo.getByRole("button", { name: "Pendientes (99)" }));
    await expect(dialogo.locator("button[title]")).toHaveCount(99);
    await expect(dialogo.locator('button[title^="00 ·"]')).toHaveCount(0);

    await activar(dialogo.getByRole("button", { name: "Pagadas (1)" }));
    await expect(dialogo.locator("button[title]")).toHaveCount(1);
    await expect(dialogo.locator('button[title^="00 ·"]')).toHaveCount(1);

    await activar(dialogo.getByRole("button", { name: "Todas (100)" }));
    await expect(dialogo.locator("button[title]")).toHaveCount(100);

    await dialogo.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(rifa.getByText("1 de 100 boletas pagadas · 1%")).toBeVisible();
    await expect(rifa.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await expect(rifa.getByRole("button", { name: "Ver pendientes (99)" })).toBeVisible();

    await rifa.getByRole("button", { name: "Ver pendientes (99)" }).click();
    await expect(dialogo.locator("button[title]")).toHaveCount(99);
    await expect(dialogo.locator('button[title^="00 ·"]')).toHaveCount(0);
    await dialogo.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await rifa.getByRole("button", { name: "Eliminar" }).click();
    await rifa.getByRole("button", { name: "Sí, eliminar" }).click();

    await expect(page.getByText("Rifa eliminada")).toBeVisible();
    await expect(page.locator("article").filter({ hasText: nombre })).toHaveCount(0);
  } finally {
    await limpiarRifaE2E(nombre);
  }
});

test("el socio ve sus boletas, lo que debe y su parte de la ganancia", async ({ page }) => {
  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/rifas");

  await expect(page.getByRole("heading", { name: "Tus boletas de rifa", level: 2 })).toBeVisible();
  await expect(page.getByText("Tus boletas", { exact: true })).toBeVisible();
  await expect(page.getByText("Ganancia que te corresponde")).toBeVisible();
  await expect(page.getByRole("button", { name: "Nueva rifa" })).toHaveCount(0);

  const rifa = page.locator("article").filter({ hasText: "Rifa de Navidad" });
  await expect(rifa).toBeVisible();
  await expect(rifa.getByText("Premio", { exact: true })).toBeVisible();
  await expect(rifa.getByText("Debes", { exact: true })).toBeVisible();
  await expect(rifa.getByText("Te corresponde", { exact: true })).toBeVisible();
  await expect(rifa.locator("span.money")).toHaveCount(4);
  await expect(rifa.locator("span.money").filter({ hasText: "03" })).toHaveCount(1);
});
