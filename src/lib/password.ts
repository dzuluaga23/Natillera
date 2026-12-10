const MAYUSCULAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const MINUSCULAS = "abcdefghijkmnopqrstuvwxyz";
const NUMEROS = "23456789";
const SIMBOLOS = "!@#$%&*";
const TODOS = MAYUSCULAS + MINUSCULAS + NUMEROS + SIMBOLOS;

function aleatorio(max: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

/** Genera una contraseña temporal legible y con todos los tipos de carácter. */
export function generarPasswordTemporal(largo = 12): string {
  const caracteres = [
    MAYUSCULAS[aleatorio(MAYUSCULAS.length)],
    MINUSCULAS[aleatorio(MINUSCULAS.length)],
    NUMEROS[aleatorio(NUMEROS.length)],
    SIMBOLOS[aleatorio(SIMBOLOS.length)],
  ];

  while (caracteres.length < Math.max(largo, 8)) {
    caracteres.push(TODOS[aleatorio(TODOS.length)]);
  }

  for (let i = caracteres.length - 1; i > 0; i -= 1) {
    const j = aleatorio(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }

  return caracteres.join("");
}
