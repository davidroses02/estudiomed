# EstudioMed

Web de estudio para Medicina: bloques por asignatura con preguntas tipo MIR y seguimiento del progreso. Se enlaza desde el portfolio y se publica en <https://davidroses02.github.io/estudiomed/>.

- **Fase 1:** el prototipo completo, sin bloques.
- **Fase 2:** el primer bloque (Cardiología), con apuntes, exámenes, MIR y EKG.
- **Bloque Oncología:** apuntes del temario (236), exámenes de años anteriores (270) y preguntas MIR de 2023 a 2026 (105), todas con la respuesta verificada.
- **Bloque Otorrinolaringología:** 253 preguntas de los exámenes de 2016, 2024 y 2025 y del banco de preguntas, con sus 5 opciones (A–E) y la respuesta comprobada.
- **Herramientas de estudio:** flashcards con repetición espaciada, «Repaso de hoy», seguridad al responder con estrategia MIR, cuaderno de errores, mapa de dominio por tema y sincronización entre dispositivos.

## Herramientas de estudio

| Qué | Dónde | Cómo funciona |
| --- | --- | --- |
| Flashcards | `#/tarjetas` · `js/views/tarjetas.js` | Cada pregunta es también una tarjeta: el enunciado delante (con las opciones si las necesita) y la respuesta con su explicación detrás. Se valora con Otra vez / Difícil / Bien / Fácil. |
| Calendario de repaso | `js/fsrs.js` | Algoritmo FSRS-5 (el de Anki). Los tests TAMBIÉN cuentan: lo que fallas en un test vuelve como flashcard. Repasos en tandas de 50, como mucho 180 días entre repasos. |
| Repaso de hoy | Inicio | Flashcards pendientes, falladas, test mixto (mezcla temas y bloques), previsión de 7 días, temas que más se olvidan y objetivo diario. |
| Seguridad | Test y resultados | «Lo sé / Dudo / Ni idea» antes de comprobar (opcional, se puede quitar en Ajustes). En resultados: aciertos según la seguridad y cuántos puntos MIR aporta responder cuando dudas. |
| Cuaderno de errores | `#/errores` | Falladas, «fallos seguros», preguntas guardadas y notas propias. Test con ellas. |
| Mapa de dominio | `#/dominio` | Cuánto recordarías hoy de cada tema y cuántas preguntas has visto. Pulsar un tema abre un test de ese tema. |

## Cómo funciona

Es una web **estática**: HTML, CSS y JavaScript, sin servidor ni base de datos. GitHub Pages sirve los ficheros tal cual.

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Página única | `index.html` | Carga `js/app.js`, que pinta cada pantalla según la URL (`#/inicio`, `#/bloque/...`). |
| Estilos | `css/styles.css` | Paleta pastel con modo claro y oscuro. Todos los colores son variables (`--algo`). |
| Login | `js/auth.js`, `js/config.js` | Usuarios `isa`, `david`, `lucia`, `lucip`, `alba` y `natalia` (contraseña = usuario). Cada uno guarda su progreso por separado. Isa tiene avatar de nutria (`img/avatares/nutria.svg`); para dar avatar a otro usuario, añade `avatar: "img/avatares/…"` en `USUARIOS`. Es un login **de cortesía**: cualquiera puede leer el código y no protege nada. |
| Preguntas | `data/bloques/` | Ficheros JSON, uno por parte de cada bloque. Mira `data/bloques/LEEME.md`. |
| Progreso | `js/store.js` | Se guarda en el `localStorage` del navegador. Solo hechos (tests, repasos, notas); todo lo demás se calcula. |
| Sincronización | `js/sync.js`, `js/merge.js`, `supabase/estudiomed.sql` | Opcional, con Supabase. Junta el progreso de todos los dispositivos de cada usuario sin perder nada. |
| Métricas | `js/metrics.js` | Acierto, nota neta tipo MIR, racha, falladas, temas flojos… Son funciones puras con tests. |
| Pantallas | `js/views/*.js` | Login, inicio, bloque, test, resultados, reportes, flashcards, cuaderno de errores y mapa de dominio. |

**Limitaciones de esta versión:**

- Sin sincronización configurada, el progreso del móvil y el del ordenador van por separado, y si se borran los datos del navegador se pierde.
- Las preguntas son públicas, porque el repositorio es público.
- La sincronización usa la misma contraseña que el login (que es de cortesía): protege contra curiosos, no contra alguien que lea el código.

## Activar la sincronización (Supabase)

Ninguna clave va en el código ni en el repositorio: la web la recibe al publicarse, desde los Secrets de GitHub.

1. Crea un proyecto gratuito en <https://supabase.com>.
2. En el proyecto: **SQL Editor** → pega `supabase/estudiomed.sql` entero → **Run**.
3. Pulsa el botón **Connect** del proyecto: ahí salen la **Project URL** (`https://….supabase.co`) y la clave **publishable** (`sb_publishable_…`). La clave también está en **Settings → API Keys**. Nunca uses la *secret*: el workflow se niega a publicarla.
4. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**, crea `SUPABASE_URL` y `SUPABASE_KEY` con esos dos valores.
5. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
6. Haz un `git push` (o lanza el workflow «Publicar web» a mano). Al terminar, en la cabecera de la web pondrá «Sincronizado».

La clave publicable acaba visible en la web publicada: está pensada para eso. Lo que protege los datos es que la tabla no se puede leer ni escribir directamente, solo con las dos funciones del SQL, que piden usuario y contraseña.

Los proyectos gratuitos de Supabase se pausan tras una semana sin uso. Si pasa, se reactivan desde el panel de Supabase; mientras tanto la web sigue funcionando y sube lo pendiente al volver.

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
