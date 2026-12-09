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

## Plan y recordatorios push

- `frontend/public/tablero/plan.json` es el plan: publicaciones (fecha, hora, tipo), pasos de cada tipo (quién y cuántos días antes o después) e historias de cada día con su hora. Lo leen la página y el servidor.
- La fecha y la hora de una publicación se pueden cambiar desde el tablero (Contenido). Esos cambios quedan en `mkt_state` (ns `posts`, campos `fecha` y `hora`) y mandan sobre el plan.
- `backend/src/marketingPush.js` revisa cada 5 minutos qué toca avisar y lo manda una sola vez (tabla `mkt_push_log`):
  - Resumen de la mañana (7:30) y cierre del día (8:30 pm), solo si hay pendientes. Se cambian con `cfg.digest` y `cfg.close`.
  - Cada historia a su hora, si no se ha subido.
  - Cada publicación: 3 horas antes, si no está programada; 15 minutos después, si no se ha confirmado; 1 hora después, para responder comentarios.
  - Pasos de preparación que vencen hoy: 3 horas antes de la hora de su publicación, agrupados por persona.
  - Domingo a las 6 pm: cargar los números de la semana.
- Lorena = cuentas `role = trainer`. Anaís = correos de `MARKETING_EMAILS`, que al arrancar pasan a `role = marketing` para no recibir los mensajes de Vic.
- Cada persona activa los avisos desde el tablero (Hoy → Activar recordatorios). En iPhone, primero se agrega el tablero a la pantalla de inicio.
