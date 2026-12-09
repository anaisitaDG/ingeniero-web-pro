# Tablero de marketing (app.lovicgym.com/tablero/index.html)

Tablero de Instagram de Lovic: objetivo y semáforo, tareas (diarias, semanales, quincenales, mensuales), contenido del mes con resultados, historias visuales y la guía con guiones.

## Partes

- **Página:** `frontend/public/tablero/index.html`. Es un solo archivo. El build de React lo copia tal cual, y nginx lo sirve en `/tablero/`.
- **API:** `backend/src/routes/marketing.js`, montada en `/api/marketing`.
  - `GET /api/marketing/state` devuelve todo el estado.
  - `PUT /api/marketing/state/:ns/:k` con `{ "value": ... }` guarda un valor.
- **Base de datos:** tabla `mkt_state (ns, k, v, updated_by, updated_at)`. Se crea sola al arrancar. La primera vez carga `backend/src/data/marketing-seed.json` (los videos ya grabados).
- **Acceso:** usa el mismo login de la app.
  - Entran las cuentas con `role = trainer` (Lorena).
  - También entran los correos que estén en `MARKETING_EMAILS` en `backend/.env`, separados por coma. Ejemplo: `MARKETING_EMAILS=anais@correo.com`.

## Cómo se actualiza el contenido

El contenido (calendario, historias, guiones, tareas) está dentro de `index.html`, en los arreglos `CAL`, `SW`, `TASKS`, `R`, `FOOD`, `C`, `H` y `P`. Para actualizar:

1. Editar `frontend/public/tablero/index.html`, commit y push a la rama de trabajo.
2. En el servidor: `bash scripts/deploy.sh`.

Los checks y los números no se pierden al actualizar, porque viven en la base de datos.

## Leer los datos desde el servidor

```sql
SELECT ns, k, v, updated_by, updated_at FROM mkt_state ORDER BY updated_at DESC;
```
