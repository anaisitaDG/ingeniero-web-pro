# datos.json — precarga del tablero para el asistente de marketing

Este archivo (`lovic-app/frontend/public/tablero/datos.json`) es **opcional** y
sirve para que el asistente (Duet), que puede escribir en este repo pero **no**
puede entrar al servidor `app.lovicgym.com`, deje precargados en el tablero los
**Números de la semana** y las **marcas de publicado/hecho**.

## Cómo se usa (importante)

- El GitHub Action `publicar-tablero.yml` ya copia `tablero/**` al servidor en
  cada push, sin tocar la app. Así `datos.json` queda servido en
  `app.lovicgym.com/tablero/datos.json`.
- El tablero lo lee al cargar y **SOLO rellena las claves que todavía NO existen
  en la base de datos**. Todo lo que Lorena guarda a mano en el tablero
  **siempre gana y nunca se pisa**.
- Es de **solo lectura**: no escribe en la base de datos, no hay tokens, y si el
  archivo falta o está mal, el tablero sigue funcionando igual.
- Por eso, para "corregir" un valor ya guardado por Lorena, `datos.json` **no**
  sirve (ella manda). Solo precarga lo que esté vacío.

## Formato

JSON con estos espacios (namespaces). Cualquier clave fuera de estos se ignora:

```json
{
  "sem":    { "<claveSemana>": { ...números... } },
  "posts":  { "<idPost>": { ...números por publicación... } },
  "tareas": { "st_<idPost>_<paso>": { "v": 1 } }
}
```

### 1) Números de la semana → `sem`

- **Clave de semana**: `w` + fecha del **lunes** en `AAAAMMDD`.
  Ej.: la semana del lunes 15-dic-2026 → `"w20261215"`.
- **Valor**: objeto con estos campos numéricos (todos opcionales):
  `seg` (seguidores), `alc` (cuentas alcanzadas), `guard` (guardados),
  `dm` (personas nuevas que escribieron), `vis` (visualizaciones),
  `perfil` (visitas al perfil), `link` (toques en el link),
  `comp` (compartidos), `hist` (vistas promedio por historia),
  `ventas` (paquetes vendidos), `ingresos` (plata que entró, COP).

```json
"sem": {
  "w20261215": { "seg": 842, "alc": 5100, "guard": 63, "dm": 11, "vis": 9800, "ventas": 2 }
}
```

### 2) Números por publicación → `posts`

- **Clave**: el `id` del post tal como aparece en `plan.json` (p. ej. `"r1"`,
  `"c2"`, `"h9"`).
- **Valor**: objeto. El número más usado es `vis` (visualizaciones de ese post,
  que alimenta "Lo que mejor funcionó").

```json
"posts": { "r1": { "vis": 12400 } }
```

### 3) Marcas de hecho/publicado → `tareas`

- **Clave**: `st_<idPost>_<paso>`.
- **Valor**: `{ "v": 1 }` para marcarlo hecho.
- **Pasos (`<paso>`)** según el tipo de publicación:
  - Reel (`r…`): `grab`, `vo`, `send`, `edit`, `cap`, `ok`, `prog`, `pub`, `share`, `resp`, `nums`
  - Carrusel (`c…`): `fotos`, `design`, `cap`, `ok`, `prog`, `pub`, `share`, `resp`, `nums`
  - Historia (`h…`): `txt`, `pub`

```json
"tareas": { "st_r1_pub": { "v": 1 }, "st_r1_share": { "v": 1 } }
```

## Regla de oro

Precarga, no sobrescribe. Si Lorena ya tocó esa casilla en el tablero, su valor
manda. `datos.json` solo llena huecos.
