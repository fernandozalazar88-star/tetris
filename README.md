# Tetris

Tetris clásico jugable en el navegador, hecho únicamente con **HTML, CSS y JavaScript**.
Sin librerías, sin CDN, sin fuentes ni imágenes externas y sin paso de compilación.

## Jugar

Abre `index.html` en cualquier navegador moderno. También puedes servirlo localmente:

```sh
python3 -m http.server 8000
```

y visitar <http://localhost:8000>.

## Controles

| Acción            | Teclado                  | Táctil |
| ----------------- | ------------------------ | ------ |
| Mover             | `←` `→`                  | ◀ ▶    |
| Bajar             | `↓`                      | ▼      |
| Girar             | `↑` / `X` · `Z` antihorario | ⟳ ⟲ |
| Soltar pieza      | `Espacio`                | ⤓      |
| Guardar pieza     | `C`                      | ⇄      |
| Pausa             | `P` / `Esc`              | ⏸      |
| Reiniciar         | `R`                      |        |

## Características

- Las 7 piezas con rotación SRS y *wall kicks*.
- Bolsa de 7 para un reparto justo.
- Pieza fantasma, *hold* y cola de siguientes piezas.
- Puntuación, combos, niveles y velocidad progresiva.
- Efectos de sonido con WebAudio (silenciables).
- Récord guardado en `localStorage`.
- Diseño responsive con controles táctiles y canvas nítido en pantallas Retina.

## Estructura

```
index.html   marcado y HUD
style.css    estilos y diseño responsive
tetris.js    lógica del juego
```
