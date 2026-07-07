# Playlist Curator (Spicetify Custom App)

App custom para Spicetify que:
- Lista tus playlists de Spotify
- Analiza las audio features de cada canción (danceability, energy, valence, tempo, acousticness)
- Marca como "no encajan" las que se desvían mucho del perfil medio de la playlist
- Sugiere canciones nuevas que sí encajan, usando el endpoint de recomendaciones de Spotify
- Te permite, con un clic, quitar las que no pegan o añadir las recomendadas — directamente en tu playlist real

## Requisitos previos

1. **Spotify Desktop** instalado (Windows, Mac o Linux).
2. **Spicetify CLI** instalado. Instrucciones oficiales: https://spicetify.app/docs/getting-started
   - Windows (PowerShell):
     ```powershell
     iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
     ```
3. Habilitar Custom Apps si aún no está activo:
   ```
   spicetify config custom_apps_path <ruta_donde_pondras_las_apps>
   ```
   Por defecto suele ser una carpeta como:
   - Windows: `%appdata%\spicetify\CustomApps`

## Instalación de esta app

1. Crea una carpeta llamada `playlist-curator` dentro de tu carpeta de Custom Apps de Spicetify:
   - Windows: `%appdata%\spicetify\CustomApps\playlist-curator`
2. Copia dentro estos 3 archivos: `manifest.json`, `index.js`, `README.md` (este mismo).
3. Añade la app a la config de Spicetify:
   ```
   spicetify config custom_apps playlist-curator
   ```
4. Aplica los cambios:
   ```
   spicetify apply
   ```
5. Reinicia Spotify. Deberías ver un nuevo icono "Playlist Curator" en la barra lateral izquierda, entre Home/Search/Library.

## Cómo usarlo

1. Abre la app desde el icono en la barra lateral.
2. Elige tu playlist en el desplegable (ej. "Electronica ⚡").
3. Espera unos segundos mientras analiza las canciones (lee cada tema + sus audio features).
4. Verás:
   - **❌ No encajan**: canciones que se desvían del perfil medio (energía, ritmo, positividad, etc.)
   - **✅ Recomendadas**: canciones nuevas sugeridas con perfil similar al resto de la playlist
5. Pulsa "Quitar estas canciones" o "Añadir estas canciones" — se aplica directamente sobre tu playlist real en Spotify.

## Cómo funciona el "encaje" (para ajustarlo a tu gusto)

El análisis calcula la media de 5 características por playlist (`danceability`, `energy`, `valence`, `acousticness`, `tempo`), y mide cuánto se aleja cada canción de esa media. Las que superan `media + 1 desviación estándar` de distancia se marcan como outliers.

Si quieres ser más estricto (marcar más canciones) o más permisivo (marcar menos), edita en `index.js` la función `analyzePlaylist`:

```js
const threshold = meanDist + stdDev; // prueba con + 0.5 * stdDev (más estricto) o + 1.5 * stdDev (más permisivo)
```

También puedes añadir/quitar features de la comparación editando `FEATURE_KEYS` y `distanceScore`.

## Si la app no aparece en la barra lateral

Comprueba, en este orden:

1. **¿Están los 3 archivos en la ruta correcta?**
   Deben estar directamente dentro de `CustomApps\playlist-curator\`, no en una subcarpeta:
   ```
   %appdata%\spicetify\CustomApps\playlist-curator\manifest.json
   %appdata%\spicetify\CustomApps\playlist-curator\index.js
   %appdata%\spicetify\CustomApps\playlist-curator\README.md
   ```

2. **¿Registraste la app en la config?**
   ```
   spicetify config custom_apps playlist-curator
   ```
   Comprueba que se añadió bien:
   ```
   spicetify config custom_apps
   ```
   Debería listar `playlist-curator` (y otras apps que tengas, separadas por `|`).

3. **¿Aplicaste los cambios después de registrar?**
   ```
   spicetify backup apply
   ```
   (usar `backup apply` en vez de solo `apply` fuerza una reconstrucción limpia, más fiable tras añadir una custom app nueva)

4. **¿Reiniciaste Spotify del todo?**
   Cierra Spotify por completo (comprueba en el Administrador de tareas que no quede el proceso) y ábrelo de nuevo.

5. **Revisa la consola de Spotify** (DevTools): con Spotify abierto, pulsa `Ctrl+Shift+I` (si tienes `spicetify enable-devtools` activado) y mira la pestaña Console por errores en rojo relacionados con `playlist-curator`.

## Notas

- Requiere Spotify Premium para algunas acciones (añadir/quitar de playlists funciona igual con Free, pero recomendaciones y algunas APIs pueden variar).
- Todo corre localmente en tu cliente de Spotify — no se envían tus datos a ningún servidor externo.
- Si `spicetify apply` da error, prueba `spicetify backup apply` primero.
