# EstudioMed

Web de estudio para Medicina: bloques por asignatura con preguntas tipo MIR y seguimiento del progreso. Se enlaza desde el portfolio y se publica en <https://davidroses02.github.io/estudiomed/>.

- **Fase 1 (esta):** el prototipo completo, sin bloques.
- **Fase 2:** el primer bloque, con preguntas hechas a partir de los documentos de Isa.

## Cómo funciona

Es una web **estática**: HTML, CSS y JavaScript, sin servidor ni base de datos. GitHub Pages sirve los ficheros tal cual.

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Página única | `index.html` | Carga `js/app.js`, que pinta cada pantalla según la URL (`#/inicio`, `#/bloque/...`). |
| Estilos | `css/styles.css` | Paleta pastel con modo claro y oscuro. Todos los colores son variables (`--algo`). |
| Login | `js/auth.js`, `js/config.js` | Usuarios `isa`, `david`, `lucia`, `lucip`, `alba` y `natalia` (contraseña = usuario). Cada uno guarda su progreso por separado. Isa tiene avatar de nutria (`img/avatares/nutria.svg`); para dar avatar a otro usuario, añade `avatar: "img/avatares/…"` en `USUARIOS`. Es un login **de cortesía**: cualquiera puede leer el código y no protege nada. |
| Preguntas | `data/bloques/` | Ficheros JSON, uno por parte de cada bloque. Mira `data/bloques/LEEME.md`. |
| Progreso | `js/store.js` | Se guarda en el `localStorage` del navegador. |
| Métricas | `js/metrics.js` | Acierto, nota neta tipo MIR, racha, falladas, temas flojos… Son funciones puras con tests. |
| Pantallas | `js/views/*.js` | Login, inicio, bloque, test, resultados y reportes. |

**Limitaciones de esta versión:**

- El progreso del móvil y el del ordenador van por separado.
- Si se borran los datos del navegador, el progreso se pierde.
- Las preguntas son públicas, porque el repositorio es público.

## Probarla en tu ordenador

Los módulos de JavaScript (`import`) no funcionan abriendo `index.html` con doble clic: hace falta un servidor. Basta con el que trae Python:

```powershell
cd C:\Users\david\proyectos\estudiomed
python -m http.server 8000
```

Después abre <http://localhost:8000> y para el servidor con `Ctrl + C`.

## Tests (opcional, necesita Node.js)

```powershell
node --test
```

## Añadir un bloque

Mira [`data/bloques/LEEME.md`](data/bloques/LEEME.md). No hay que tocar el código.

## Créditos

Las fuentes [Lexend](https://www.lexend.com/) y [Literata](https://github.com/googlefonts/literata) tienen licencia SIL Open Font License 1.1.
