# marketing-export — estado del tablero para el asistente

`tablero-estado.json` es una **copia de solo lectura** del estado real del tablero
de marketing, que una GitHub Action (`exportar-estado-tablero.yml`) actualiza
**3 veces al día** desde el servidor. Sirve para que el asistente de marketing
pueda leer las marcas de Lorena, los números de la semana y los números por
publicación, y así medir el ritmo.

- **No contiene datos de clientas** ni información personal (solo el estado del
  tablero: `sem`, `posts`, `tareas`, `cfg`, `checks`).
- **No se publica** en `app.lovicgym.com` (está fuera de la carpeta `tablero/`).
- Es solo para **leer**. Para precargar cosas en el tablero se usa el otro
  archivo: `lovic-app/frontend/public/tablero/datos.json` (ver su README).

## Formato

```json
{
  "exported_at": "2026-12-13T19:17:00.000Z",
  "state": {
    "sem":    { "w20261215": { "seg": 842, "alc": 5100, "dm": 11, "ventas": 2 } },
    "posts":  { "r1": { "vis": 12400 } },
    "tareas": { "st_r1_pub": { "v": 1, "by": "Lorena" } },
    "cfg":    { "f0": 807, "cupos": 10 },
    "checks": {}
  }
}
```

Las claves son las mismas que usa el tablero (ver
`lovic-app/frontend/public/tablero/datos.README.md` para el detalle de cada una).
`exported_at` dice cuándo se tomó la copia (hora UTC).
