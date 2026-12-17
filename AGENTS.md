# AGENTS.md

Contexto para agentes y desarrolladores que trabajen en **NatilleraApp**.

## 1. Qué es el producto

Aplicación web **mobile-first**, en **español**, para administrar una natillera colombiana.

- **Moneda:** COP entero (sin centavos). Nunca usar `float` para dinero.
- **Zona horaria:** `America/Bogota`.
- **Periodos:** diciembre (año X) a noviembre (año X+1), 12 cuotas mensuales.
- **Filosofía:** el administrador llena todo a mano como en un Excel. El sistema **sugiere** valores (mora, premios, reparto) pero el admin puede sobrescribirlos. Nada se bloquea por reglas automáticas: se **avisa**, no se impide.
- **Socios:** solo lectura de sus propios datos y de la polla general. Nunca escriben.
- **Requisitos completos:** `C:\Users\Admin\Downloads\natillera-requisitos-v2.md` (fuera del repo).

### Roles

| Rol     | Permisos                                                                                      |
| ------- | --------------------------------------------------------------------------------------------- |
| `admin` | Todo. Máximo **3** admins, mínimo **1**. Gestionan otras cuentas admin.                       |
| `socio` | Solo lectura de su información + polla completa (números, resultados, ganadores) y sus rifas. |

## 2. Estado actual

**Sprints 0, 1, 2, 3 y 4 completados y base de datos en Supabase.** Existe:

- Esquema de base de datos y migraciones aplicadas en **Supabase PostgreSQL**.
- Semilla demo idempotente con 2 periodos, 25 socios, 2 usuarios, ahorros/pagos/moras de ejemplo, préstamos y banco con bolsillos y movimientos.
- Better Auth con usuario/contraseña (sin registro público), cambio obligatorio de contraseña temporal.
- Shell responsive, login, panel admin con métricas/alertas reales y resumen de socio con sus ahorros.
- **Padrón de polla 00–99** con validación de formato y unicidad, semilla con números dispersos y vistas para admin y socio.
- **CRUD de socios del periodo** con selector de número, retiro, baja lógica y auditoría de cada cambio.
- **Papelera de socios** con eliminación global restaurable (registro + asignaciones activas) y restauración de asignaciones quitadas del periodo, validando nombre y número disponibles.
- **Matriz de ahorros y mora** editable por cuota, con pagos, mora sugerida/override, estados y totales.
- **Configuración editable del periodo** (cuota, mora, polla, días de pago) y cambio de estado con confirmación.
- **Gestión de administradores y accesos de socios** (máx. 3 admins, mínimo 1, contraseñas temporales).
- **Sorteos de polla mensuales** con detección del ganador por las dos últimas cifras, premio/ganancia sugeridos y editables, borrado lógico y vista de solo lectura del socio.
- **Rifas** con reparto automático de 100 boletas entre socios activos, edición de dueño/pago, reassignación al azar, ganancia repartida y vista del socio.
- **Préstamos** con interés mensual sugerido (5%) sobre el saldo de capital, abonos de interés/capital, edición, baja lógica, auditoría y vista del socio.
- **Banco y conciliación** con bolsillos por periodo, movimientos de ingreso/egreso/transferencia, ajustes de saldo auditados, reversión al eliminar, cartera prestada y cuadre contra los registros del sistema.
- **Liquidación del periodo** para admin y socio: ahorros + parte igual de ganancias comunes − deudas pendientes, proyección durante el periodo activo y cálculo de cierre al pasar a liquidación/cerrado. El admin ve el detalle por socio y controla el estado; el socio ve su propia proyección en solo lectura.
- **Estados de cuenta en PDF y exportaciones CSV**: PDF por socio y resumen general de liquidación con `pdfkit`; exportación de la matriz de ahorros y de la liquidación a CSV (UTF-8 con BOM, separador `;`). El socio descarga su propio estado de cuenta y los endpoints validan sesión y propiedad.
- **Auditoría y papelera**: historial de cambios con usuario, fecha, filtros por tabla/acción/rango de fechas (Bogotá), detalle antes/después en JSON; papelera de socios, asignaciones, pagos, movimientos, sorteos, préstamos con abonos y rifas con boletas, con restauración validada y auditada.
- Vistas de socio de solo lectura para ahorros, mora, polla, rifas, préstamos y liquidación.
- Página `/design` con paleta, tipografía y componentes.
- Pruebas unitarias de dinero, periodos, mora, números de polla, sorteos, préstamos, conciliación, liquidación, CSV y PDF + E2E de login, permisos, socios, polla, rifas, ahorros, configuración, administradores, préstamos, banco, liquidación, exportaciones y auditoría.
- CI de GitHub Actions y documentación.

Todos los módulos del alcance están implementados; no quedan entradas con `soon: true` en `src/components/layout/nav-items.ts`.

| Sprint | Alcance                                              | Estado |
| ------ | ---------------------------------------------------- | ------ |
| 0      | Fundaciones                                          | ✅     |
| 1      | Socios, configuración, ahorros/mora, administradores | ✅     |
| 2      | Polla (sorteos) y rifas                              | ✅     |
| 3      | Préstamos y banco/conciliación                       | ✅     |
| 4      | Liquidación, PDF, auditoría, exportaciones           | ✅     |

## 3. Stack y decisiones

- **Next.js 15.5** con App Router, React 19, TypeScript estricto, carpeta `src/`.
- **Tailwind CSS v4** con tokens en `src/app/globals.css`.
- **shadcn/ui** con registro `base-nova` y **Base UI** (`@base-ui/react`), **no Radix**.
- **Drizzle ORM** + `pg` (node-postgres) sobre Supabase PostgreSQL. Migraciones en `drizzle/`.
- **Better Auth** con plugin `username`; `emailAndPassword.disableSignUp = true`.
- **TanStack Query** para datos de cliente, **TanStack Table** para grillas, **React Hook Form + Zod** para formularios, **Zustand** reservado para el editor de matrices.
- **Biome** reemplaza a ESLint/Prettier.
- **Vitest** para unitarias y **Playwright** para E2E.

## 4. Comandos

```bash
npm install
npm run dev            # desarrollo en http://localhost:3000
npm run build          # build de producción
npm run lint           # biome check (falla si hay formato o lint)
npm run lint:fix       # corrige formato
npm run typecheck      # tsc --noEmit
npm run test           # vitest run
npm run test:e2e       # playwright (requiere navegadores instalados)
npm run db:generate    # genera migración desde el esquema
npm run db:migrate     # aplica migraciones
npm run db:seed        # datos demo idempotentes
npm run db:studio      # Drizzle Studio
```

Antes de cerrar cualquier tarea: `npm run lint && npm run typecheck && npm run test && npm run build`.

## 5. Entorno y base de datos

- Desarrollo en **Windows**. La base de datos definitiva es **Supabase PostgreSQL** (proyecto `moazteypzheyuvylirbm`, región `us-east-1`).
- `DATABASE_URL` = **transaction pooler** (puerto 6543, usuario `postgres.<ref>`) para la app.
- `DIRECT_URL` = **session pooler** (puerto 5432, mismo host del pooler) para migraciones. Evita la conexión directa `db.<ref>.supabase.co`, que en este equipo es solo IPv6.
- `.env.local` contiene las cadenas completas y también `BETTER_AUTH_SECRET`, URLs y credenciales de la semilla. No se versiona.
- El cliente usa `pg.Pool` (node-postgres). Se cambió desde postgres.js porque el transaction pooler de Supabase (6543) se bloquea cuando postgres.js encola varias consultas concurrentes en una misma conexión; `pg` maneja esa cola correctamente.
- **No hay RLS de Supabase**: la autenticación es Better Auth y el aislamiento por socio se aplica en el servidor.
- Un PostgreSQL local solo se usa como respaldo si Supabase no está disponible; no es la fuente de verdad.
- **Nunca** versionar `.env.local` ni secretos. `.env.example` solo lleva placeholders.

### Semilla demo

Credenciales: `admin` / `Admin123!` y `socio` / `Socio123!`.

La semilla inserta directamente en `user` + `account` usando `hashPassword` de `better-auth/crypto`. Si cambias el esquema de Better Auth, actualiza `src/db/seed.ts`.

La semilla también crea 12 sorteos jugados en el periodo cerrado, un sorteo demo en diciembre del periodo activo, dos rifas (una cerrada y una abierta) con sus 100 boletas repartidas, préstamos demo con abonos en ambos periodos y dos bolsillos por periodo (`Efectivo` y `Cuenta Bancolombia`) con movimientos espejo y base inicial para que la conciliación quede en cero. Es idempotente: se puede correr varias veces.

## 6. Arquitectura

```
src/app
  (auth)/login          → login público (redirige si ya hay sesión)
  (app)/layout.tsx      → requireSession + carga de periodos + AppShell
  (app)/admin/*         → panel y módulos del admin
  (app)/mi/*            → vistas del socio
  (app)/design          → sistema de diseño
  api/auth/[...all]     → handler de Better Auth
  api/pdf/*             → estado de cuenta por socio y resumen de liquidación (PDF)
  api/exportar/*        → exportaciones CSV de ahorros y liquidación
src/components
  ui/                   → shadcn/ui (generados; no editar salvo necesidad)
  layout/               → AppShell, navegación, selector de periodo, PageHeader
  common/               → tarjetas de estadística, placeholders, LinkButton
  auth/                 → formulario de login
  brand/                → logo
  polla/                → padrón 00–99 y diálogo de sorteo
  rifas/                → lista, diálogo de rifa y detalle de boletas
  prestamos/            → lista, préstamo y abonos
  banco/                → bolsillos, movimientos y ajustes
  socios/               → formulario, selector y papelera de socios
  ahorros/              → matriz y diálogo de cuota
  auditoria/            → papelera general del periodo
src/db
  schema.ts             → tablas Drizzle + tablas de Better Auth
  seed.ts               → semilla demo
src/lib
  auth.ts               → configuración de Better Auth (servidor)
  auth-client.ts        → cliente de auth
  session.ts            → requireSession / requireAdmin / requireSocio
  permissions.ts        → helpers de rol y ruta inicial
  money.ts              → formato y parseo COP
  periods.ts            → cálculo de los 12 meses, último viernes, atrasos
  csv.ts                → generación de CSV (BOM UTF-8, separador `;`) y cabeceras
  route-auth.ts         → guard `sesionActiva()` para endpoints PDF/CSV
src/modules/<modulo>/domain → reglas puras y testeables
src/modules/polla        → números 00–99, padrón, sorteos y premios
src/modules/rifas        → reparto de boletas y ganancia
src/modules/ahorros      → matriz, pagos y mora
src/modules/prestamos    → interés, saldo de capital y abonos
src/modules/banco        → bolsillos, movimientos y conciliación
src/modules/liquidacion  → cálculo, consultas, estado de cuenta y PDF (pdfkit)
src/modules/socios       → validaciones y consultas de papelera
src/modules/auditoria    → consultas del historial y de la papelera general
```

### Sesión y autorización

- `requireSession()` redirige a `/login`.
- `requireAdmin()` redirige a `/mi` si el usuario no es admin.
- `requireSocio()` redirige a `/admin` si el usuario es admin.
- **Toda** página de `(app)` debe usar uno de estos guards.
- El aislamiento por socio debe aplicarse en cada consulta filtrando por `session.user.socioId`. No basta con ocultar botones.

### Base de datos

- Columnas físicas en `snake_case`; propiedades TypeScript en `camelCase`.
- Todas las tablas de negocio tienen `createdAt`, `updatedAt`, `deletedAt`, `deletedBy`. **Soft delete siempre**; nunca `DELETE` físico.
- Dinero: `bigint(..., { mode: "number" })`, enteros COP.
- Periodos: `periodos` + `periodoSocios` (número de polla único por periodo, cuota de ahorro por socio) + `configuracionPeriodo`.
- Ahorros: `cuotas`, `pagos` y `moras`. La polla se registra en `pagos` con `concepto = 'polla'`.
- Polla: `pollaSorteos` (un resultado por periodo y mes, cifras, ganador, recaudo, premio y ganancia).
- Rifas: `rifas` + `rifaBoletas` (100 números únicos por rifa, dueño, pagada). El reparto se calcula en el dominio.
- Préstamos: `prestamos` (monto, tasa mensual, fecha de desembolso, `saldoCapital` mantenido) y `prestamoPagos` (interés y capital por abono). El estado se deriva (`saldoCapital <= 0` → pagado).
- Banco: `bolsillos` (saldo por periodo, `CHECK` de saldo no negativo) y `movimientos` (ingreso/egreso/transferencia; una transferencia es una sola fila con bolsillo origen y destino). Eliminar un movimiento revierte los saldos; un bolsillo solo se elimina con saldo cero.
- `auditoria` guarda `antes`/`despues` en `jsonb`.
- Tablas de Better Auth: `user`, `session`, `account`, `verification`. No renombrar sus columnas sin actualizar la configuración.
- Flujo de migraciones: editar `src/db/schema.ts` → `npm run db:generate` → revisar SQL → `npm run db:migrate`. No editar migraciones ya aplicadas.

### Autenticación

- Login con `authClient.signIn.username({ username, password })` (plugin `username`).
- No hay registro público: las cuentas las crea el admin.
- Roles y vínculo con socio viven en `user.role` y `user.socioId`.
- `mustChangePassword` obliga a pasar por `/cambiar-clave` antes de entrar al panel o a las vistas de socio.

## 7. Diseño y UI

Paleta cálida beige / marrón / verde oliva, definida en `src/app/globals.css`:

| Token           | Hex       | Uso                        |
| --------------- | --------- | -------------------------- |
| `--background`  | `#F6F1E7` | Fondo                      |
| `--card`        | `#FBF8F1` | Superficies                |
| `--foreground`  | `#3B2F26` | Texto                      |
| `--primary`     | `#5F6F3E` | Acción principal (oliva)   |
| `--secondary`   | `#7A5C43` | Datos secundarios (marrón) |
| `--accent`      | `#A8B58A` | Énfasis suave (salvia)     |
| `--destructive` | `#9C4A3C` | Errores (arcilla)          |
| `--border`      | `#DDCFB8` | Bordes                     |

Estados de la matriz: `--state-ontime`, `--state-late`, `--state-partial`, `--state-unpaid`, `--state-retired`.

Convenciones:

- Tipografía: **Fraunces** (`font-heading`) para títulos, **Inter** (`font-sans`) para UI.
- Mostrar dinero con `formatCOP()` y la clase `.money` (`tabular-nums`).
- Fechas en español con los helpers de `src/lib/periods.ts`.
- Los `src/components/ui/*` importan `cn` desde el paquete `"cn"`. El código de la app puede usar `@/lib/utils`.
- Los componentes Base UI no son Radix: no copiar ejemplos de shadcn/Radix. `Button`/`Badge` aceptan `render` para renderizar otro elemento. Para enlaces con estilo de botón usar `LinkButton` (`src/components/common/link-button.tsx`).
- Los botones generados son compactos (h-8). En móvil usar `size="lg"` o `className="h-11"` para acciones táctiles.
- `lucide-react` está en v1: verificar que el icono exista antes de usarlo.
- No usar color como único indicador: los estados siempre llevan texto.
- Mobile-first: una columna por defecto, tablas con scroll horizontal, sin layouts que se rompan a 360 px.

## 8. Reglas de negocio (referencia rápida)

Verificar siempre contra el documento de requisitos antes de implementar.

- **Ahorro:** matriz socios × 12 meses. Cuota editable por socio y por mes.
- **Mora:** solo sobre ahorro. Hasta el día 20 → `$0`; 21–23 → `$5.000`; desde el 24 → `$5.000 + $1.000` por cada día después del 23. Editable por el admin.
- **Polla:** cada socio **elige su número del 00 al 99**. No son consecutivos ni dependen de la cantidad de socios: con 25 socios hay 25 ocupados y 75 libres. El número es único por periodo, se guarda con dos cifras (`7` → `07`) y la base lo exige con `CHECK (numero_polla ~ '^[0-9]{2}$')`. Aporte de `$10.000`/mes por socio. Sorteo el último viernes con las 2 últimas cifras de la Lotería de Medellín. Si cae el número de un socio al día: premio = mitad del recaudo; la otra mitad se reparte. Si no cae o el ganador no está al día: todo el recaudo se reparte. El ganador moroso igual debe pagar. En la app: recaudo sugerido = socios activos × valor de la polla; "estaba al día" se deriva del pago de polla del ganador en ese mes (`pagos.concepto = 'polla'`); el admin puede forzar otro ganador activo y sobrescribir premio/ganancia.
- **Rifas:** 100 números (00–99), sin repetir. Con 25 socios son 4 boletas por socio (su número de polla + 3 al azar) y los sobrantes de `100 % socios` se asignan a los primeros. Cada socio responde por sus boletas. Ganancia de la rifa se reparte por igual. El admin puede reasignar al azar, cambiar dueño/pago y dar de baja la rifa (soft delete).
- **Préstamos:** interés sugerido 5% mensual sobre saldo de capital, editable. Abonos libres. Interés cobrado = ganancia común. El capital original solo se cambia si no hay abonos; eliminar un préstamo da de baja también sus abonos.
- **Banco y conciliación:** los movimientos son manuales (no los crea automáticamente cada módulo), como llenar el Excel. El esperado suma ahorros, polla, rifas pagadas, mora pagada, intereses, capital recuperado y movimientos manuales de `gasto|ajuste|otro` (ingresos menos egresos), menos premios de polla/rifas y capital prestado. La diferencia es `suma de saldos de bolsillos − esperado`. Cartera prestada = suma de `saldoCapital`.
- **Ganancias comunes:** mora + mitad/no premiada de polla + ganancia de rifas + intereses. Se dividen por igual entre socios **activos hasta el final**.
- **Retiro:** devuelve solo ahorros (menos deudas), pierde ganancias y su número queda inactivo. No es eliminación.
- **Baja de socio:** "Quitar del periodo" hace soft delete solo de `periodo_socios`; "Eliminar del registro" hace soft delete de `socios` y de sus `periodoSocios` activos en una transacción, con el mismo `deletedAt` para que restaurar no reviva asignaciones quitadas antes por separado. Restaurar valida que el nombre y el número sigan disponibles y todo queda auditado.
- **Liquidación:** ahorros + parte de ganancias − deudas pendientes. Premios de polla no se suman (ya se pagaron). Las ganancias comunes usan los valores registrados: mora recaudada, ganancia de polla guardada, ganancia de rifas e intereses cobrados. Las deudas son ahorro y polla sin pagar, mora pendiente guardada (`moraFinal`), saldo de capital de préstamos y boletas de rifa sin pagar. El reparto usa `Math.floor(totalGanancias / sociosActivos)` y el sobrante se informa sin entregarse. En periodo `activo` es proyección: solo cuentan como deuda las cuotas con `fechaLimite < hoy`; en `en_liquidacion`/`cerrado` cuentan todas las cuotas pendientes. Un socio retirado solo responde por cuotas hasta su `fechaRetiro` y no recibe ganancias. La vista del socio muestra solo su propia fila; el admin ve la composición de ganancias, deudas y el detalle por socio.
- **Periodos:** `activo` → `en_liquidacion` → `cerrado`. Los anteriores son solo lectura; reabrir exige confirmación y queda auditado.
- **Estados de cuenta y exportaciones:** PDF por socio y resumen general generados en servidor con `pdfkit` (`serverExternalPackages: ["pdfkit"]` en `next.config.ts`); rutas `/api/pdf/estado-cuenta/[socioId]`, `/api/pdf/liquidacion`, `/api/exportar/ahorros`, `/api/exportar/liquidacion`. El socio solo puede descargar su propio estado de cuenta (403 si pide otro socioId); los endpoints de admin devuelven 403 a socios y 401 sin sesión. CSV con BOM UTF-8, separador `;`, comillas escapadas, `Cache-Control: no-store`.
- **Auditoría y papelera general:** `/admin/auditoria` tiene pestañas `seccion=historial|papelera`; el historial filtra por `tabla`, `accion`, `desde` y `hasta` (días completos en Bogotá, `hasta` inclusivo), muestra hasta 100 cambios y el JSON antes/después. La papelera general cubre pagos, movimientos, sorteos, préstamos, abonos y rifas del periodo; restaurar exige periodo `activo`, valida conflictos (`pago` duplicado por cuota+concepto, mes de sorteo ocupado, egreso/transferencia con saldo suficiente, abono que supere el monto original, rifa con boletas activas, socio activo en el periodo), reaplica el efecto en saldos/capital, reactiva los hijos con el mismo `deletedAt` (abonos del préstamo, boletas de la rifa), inserta `auditoria` con acción `restaurar` y revalida las rutas de la app.

## 9. Pruebas y calidad

- Reglas de negocio puras → `src/modules/<modulo>/domain/*.test.ts`.
- Helpers → `src/lib/*.test.ts`.
- Pruebas de generación → `src/lib/csv.test.ts` y `src/modules/liquidacion/pdf.test.ts` (smoke de PDF).
- Flujos críticos → `e2e/*.spec.ts` con Playwright (login, permisos, matriz, polla, rifas, préstamos, banco, liquidación, exportaciones y auditoría).
- La suite corre con los proyectos `movil` (Pixel 7) y `escritorio` (Chrome) y dos workers; son 56 pruebas (80 unitarias).
- Para correr la suite contra un build de producción hay que desactivar el rate limiting de Better Auth: `$env:E2E="1"; npm run start`. En desarrollo no hace falta.
- Los datos creados por E2E se limpian dentro del mismo test (`try/finally` con los helpers de `e2e/db.ts`); nunca en un `afterEach` compartido.
- `biome.json` excluye `src/components/ui`, `drizzle/`, `public/` y artefactos. No reformatear componentes generados.
- CI (`.github/workflows/ci.yml`) corre lint, tipos, unitarias, migración, semilla y build con PostgreSQL 18.

## 10. Git

- Remoto: `origin` = <https://github.com/dzuluaga23/Natillera.git>. Se hace push a `main`.
- Commits atómicos en español, convención `tipo(alcance): descripción` (`feat`, `fix`, `chore`, `docs`, `test`, `refactor`).
- Tags por sprint: `sprint-0`, `sprint-1`, …
- No commitear `.env.local`, `node_modules`, `.next`, `playwright-report`, `test-results`.

## 11. Trampas conocidas

- `src/db/index.ts` **no** importa `server-only` porque la semilla se ejecuta con `tsx` y ese paquete lanza error fuera de Next. No volver a agregarlo sin cambiar la estrategia de semilla.
- El login usa `authClient.getSession()` después de iniciar sesión para conocer el rol; no confiar en la respuesta de `signIn` para redirigir.
- Tras iniciar o cerrar sesión se navega con `window.location.assign(...)`, no con `router.push` + `router.refresh`: esa combinación puede abortar la navegación y dejar al usuario en `/login`.
- No usar `searchParams` sincrónicos en Next 15: siempre `await searchParams`.
- El selector de periodo usa el query param `?periodo=<id>`; las páginas deben leerlo y caer al periodo activo.
- Windows: las rutas con paréntesis (`(app)`, `(auth)`) requieren comillas al usar comandos de shell.
- **No ejecutar `npm run build` con el servidor de desarrollo activo**: ambos escriben en `.next` y en Windows se corrompe el manifiesto de desarrollo. Detener `npm run dev`, borrar `.next` y reiniciar.
- Si `npm run test:e2e` falla por navegadores faltantes: `npx playwright install chromium`.
- **No volver a postgres.js** mientras la app use el transaction pooler de Supabase (6543): encola consultas concurrentes en una conexión y el pooler las bloquea hasta ~2 minutos. Usar `pg.Pool` (`src/db/index.ts`), que maneja la cola correctamente.
- **El encabezado de tabla de shadcn incluye un `<span class="sr-only">` absoluto.** Si el contenedor con `overflow-x-auto` no es `position: relative`, ese span escapa del recorte y ensancha el viewport móvil (~852 px), lo que rompe el tamaño del diálogo y los clics. Los wrappers de tablas con scroll deben llevar `relative` (ver `sorteos-polla.tsx`, `matriz-ahorros.tsx`, `mi/ahorros`).
- Los diálogos altos usan `flex max-h-[92dvh] flex-col overflow-hidden` con cuerpo `overflow-y-auto` y `DialogFooter` fijo. Sin eso, los botones del pie quedan fuera de la pantalla en móvil.
- En Playwright, los botones dentro de diálogos altos se activan con `press("Enter")` en vez de `click()`: el overlay de Base UI o el pie fuera de pantalla interceptan el puntero. En páginas largas (p. ej. papelera) el clic puede ocurrir antes de la hidratación; usar reintento con `expect(async () => { ... }).toPass()` y `press("Enter")`.
- Better Auth activa rate limiting en producción. La suite E2E completa lo agota; usar `E2E=1` solo en el servidor de pruebas.

## 12. Estado del proyecto

Sprints 0–4 cerrados: fundaciones, socios/configuración/ahorros/administradores, polla y rifas, préstamos y banco, y liquidación con PDF, exportaciones CSV y auditoría/papelera con restauración. No hay módulos pendientes con `soon` en la navegación.
