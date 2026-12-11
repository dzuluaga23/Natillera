import { expect, type Locator, type Page, test } from "@playwright/test";
import { limpiarSorteoE2E } from "./db";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** Cada proyecto usa un mes distinto para no pisarse al guardar un sorteo. */
function mesDePrueba(proyecto: string): { mes: number; nombre: string } {
  return proyecto === "movil" ? { mes: 10, nombre: "Octubre" } : { mes: 11, nombre: "Noviembre" };
}

/**
 * La tabla de sorteos tiene scroll horizontal y el encabezado es fijo, así que
 * el clic por puntero puede quedar tapado. Activamos el botón con el teclado,
 * que además comprueba que la fila se pueda usar sin ratón.
 *
 * Reintenta hasta que el diálogo aparezca: en la suite completa el `Enter`
 * puede llegar antes de que React hidrate la tabla y el botón no responda.
 */
async function abrirDialogo(boton: Locator, dialogo: Locator) {
  await expect(async () => {
    await boton.press("Enter");
    await expect(dialogo).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * En móvil el diálogo es más alto que la pantalla y el pie puede quedar por
 * debajo del overlay. Activamos con teclado: enfoca el botón y lo pulsa, sin
 * depender de coordenadas de puntero.
 */
async function clicEnDialogo(boton: Locator) {
  await boton.press("Enter");
}

test("el admin ve el padrón, el sorteo demo y el premio de diciembre", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/polla");

  await expect(
    page.getByRole("heading", { name: "Números, sorteos y premios", level: 2 }),
  ).toBeVisible();
  await expect(page.getByText("25 de 100")).toBeVisible();
  await expect(page.getByText("75 libres para elegir")).toBeVisible();
  await expect(page.getByText("Padrón 00–99")).toBeVisible();
  await expect(page.getByText("Sorteos del periodo")).toBeVisible();
  await expect(page.getByText("1 de 12 jugados")).toBeVisible();

  const filaDiciembre = page.getByRole("row", { name: /Diciembre/ });
  await expect(filaDiciembre).toContainText("03");
  await expect(filaDiciembre).toContainText("Ana María Restrepo");
  await expect(filaDiciembre).toContainText("Sí");
  await expect(filaDiciembre).toContainText(/125\.000/);
});

test("el admin registra un sorteo, detecta al ganador y lo borra", async ({ page }, testInfo) => {
  const { mes, nombre } = mesDePrueba(testInfo.project.name);

  await limpiarSorteoE2E(mes);

  try {
    const fila = page.getByRole("row", { name: new RegExp(nombre) });
    const dialogo = page.getByRole("dialog");

    await test.step("abre el periodo de polla", async () => {
      await iniciarSesion(page, "admin", "Admin123!");
      await expect(page).toHaveURL(/\/admin$/);
      await page.goto("/admin/polla");
      await expect(fila).toContainText("Pendiente");
    });

    await test.step("registra el sorteo de octubre", async () => {
      await abrirDialogo(fila.getByRole("button", { name: "Registrar" }), dialogo);
      await expect(
        dialogo.getByRole("heading", { name: new RegExp(`${nombre} 2027`) }),
      ).toBeVisible();

      await dialogo.getByLabel("Últimas dos cifras").fill("03");

      await expect(dialogo.getByText("Ana María Restrepo · número 03")).toBeVisible();
      // Ana solo pagó la polla del primer mes en la semilla: este mes no está al día.
      await expect(dialogo.getByText("No al día", { exact: true })).toBeVisible();
      await expect(dialogo.getByText(/^Sugerido:/)).toContainText(/250\.000/);
      await expect(dialogo.getByLabel("Premio (COP)")).toHaveValue("0");

      await clicEnDialogo(dialogo.getByRole("button", { name: "Guardar sorteo" }));

      await expect(
        page.getByText(new RegExp(`Sorteo de ${nombre.toLowerCase()} guardado`)),
      ).toBeVisible();
      await expect(fila).toContainText("03");
      await expect(fila).toContainText("Ana María Restrepo");
      await expect(fila.getByRole("button", { name: "Editar" })).toBeVisible();
    });

    await test.step("borra el resultado", async () => {
      await abrirDialogo(fila.getByRole("button", { name: "Editar" }), dialogo);
      await clicEnDialogo(dialogo.getByRole("button", { name: "Borrar resultado" }));
      await clicEnDialogo(dialogo.getByRole("button", { name: "Sí, borrar" }));

      await expect(page.getByText("Resultado borrado; el mes queda pendiente")).toBeVisible();
      await expect(fila).toContainText("Pendiente");
    });
  } finally {
    await limpiarSorteoE2E(mes);
  }
});

test("el socio ve su número y los sorteos en solo lectura", async ({ page }) => {
  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/polla");

  await expect(page.getByRole("heading", { name: "Los 100 números", level: 2 })).toBeVisible();
  await expect(page.getByText("Tu número", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("03", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("25 de 100")).toBeVisible();
  await expect(page.getByText("Sorteos del periodo")).toBeVisible();
  await expect(page.getByRole("row", { name: /Diciembre/ })).toContainText("Ana María Restrepo");
  await expect(page.getByRole("button", { name: "Registrar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
});
