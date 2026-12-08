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
- Dos modos: **Maratón** (infinito, sube de nivel cada 10 líneas) y **Sprint 40** (40 líneas cronometradas).
- Música generativa y efectos con WebAudio (sin archivos de audio, silenciables por separado).
- Récords guardados en `localStorage`.
- Diseño responsive con controles táctiles y canvas nítido en pantallas Retina.
- Ahorro de recursos: solo se redibuja el canvas cuando algo cambia y el audio se detiene en pausa o en segundo plano.

## APK para Android

El juego también se empaqueta como aplicación (`tetris.apk`) con un envoltorio WebView.

```sh
cd android && ./build-apk.sh
```

Requiere JDK 17 y el SDK de Android (build-tools 35.0.0). Genera `tetris.apk` en la raíz del proyecto.

## Estructura

```
index.html   marcado y HUD
style.css    estilos y diseño responsive
tetris.js    lógica del juego
android/     envoltorio WebView + script que genera el APK
```
