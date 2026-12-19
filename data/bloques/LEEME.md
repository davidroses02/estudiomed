# Cómo se añade un bloque

Para añadir un bloque no hay que tocar el código. Basta con dos pasos:

1. Crear una carpeta con el id del bloque y, dentro, un JSON por cada parte que tenga.
2. Apuntar el bloque en `index.json`.

```
data/bloques/
├── index.json            ← lista de bloques
├── cardio-4/
│   ├── apuntes.json      ← parte 1 (opcional)
│   ├── examenes.json     ← parte 2 (opcional)
│   ├── mir.json          ← preguntas MIR reales (opcional)
│   ├── ekg.json          ← preguntas con ECG (opcional)
│   ├── ecg/              ← las imágenes SVG de los ECG
│   └── actualidad.json   ← parte 3 (opcional)
└── _plantilla/           ← ejemplo de formato; no aparece en la web
```

## index.json

```json
{
  "bloques": [
    {
      "id": "cardio-4",
      "titulo": "Cardiología",
      "curso": "4.º",
      "color": "pink",
      "descripcion": "Valvulopatías, insuficiencia cardiaca, cardiopatía isquémica…",
      "partes": ["apuntes", "examenes", "mir", "ekg", "actualidad"]
    }
  ]
}
```

| Campo | Obligatorio | Qué es |
| --- | --- | --- |
| `id` | sí | El nombre de la carpeta. Va en minúsculas, sin espacios ni tildes. |
| `titulo` | sí | El nombre que se ve en la web. |
| `curso` | no | Por ejemplo `"4.º"`. |
| `color` | no | Uno de estos: `pink`, `blue`, `green`, `yellow`, `lilac`, `peach`. |
| `descripcion` | no | Una línea con los temas que entran. |
| `partes` | sí | Las partes que existen. Hay que poner solo las que tengan fichero. |
| `letras` | no | `true` para mostrar las opciones como A, B, C, D, E (como en los exámenes de la facultad) en lugar de 1, 2, 3, 4. |

## Fichero de una parte (por ejemplo `apuntes.json`)

Mira `_plantilla/apuntes.json`. Cada pregunta tiene estos campos:

| Campo | Obligatorio | Qué es |
| --- | --- | --- |
| `id` | sí | Único dentro del bloque, por ejemplo `ap-001`, `ex-001` o `ac-001`. **No lo cambies nunca**: es lo que relaciona la pregunta con el progreso de Isa. |
| `tema` | no | Sirve para la métrica «Dónde fallas más». Escríbelo siempre igual: `Arritmias` y `arritmias` cuentan como temas distintos. |
| `enunciado` | sí | El caso clínico. Admite `**negrita**` y `*cursiva*`. |
| `opciones` | sí | Una lista con las opciones: 4 como en el MIR actual, o 5 si el examen original las tenía. |
| `correcta` | sí | El número de la opción correcta, **empezando en 1** (1, 2, 3 o 4). |
| `explicacion` | no | Un texto o una lista de párrafos. |
| `fuente` | no | De dónde sale la pregunta. |
| `url` | no | Un enlace a la fuente. Solo se admiten direcciones `https://`. |
| `imagenes` | no | Lista de imágenes: `[{"src": "data/bloques/cardio-4/ecg/fa.svg", "alt": "…", "pie": "…"}]`. Solo rutas dentro de `data/`. |

Si una pregunta está mal escrita (le falta el enunciado, `correcta` no es un número válido…), la web la ignora y lo avisa en la consola del navegador (F12 → Console).
