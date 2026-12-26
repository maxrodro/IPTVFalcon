# IPTV Falcon

Reproductor IPTV para televisores, compatible con cuentas **Xtream Codes**. Está disponible como app para **Samsung Smart TV (Tizen)** y para **Android TV / Fire TV (.NET MAUI)**, y las dos comparten las mismas pantallas.

> IPTV Falcon **no incluye canales, películas, series ni cuentas**. Cada persona usa su propia suscripción, que debe ser de un proveedor autorizado para distribuir ese contenido.

## Funciones

- **TV en vivo:** categorías, lista de canales, guía de programación (cuando el proveedor la ofrece) y reproductor a pantalla completa.
- **Películas y series:** carátulas por género, ficha de cada serie con temporadas y episodios, y avance de reproducción.
- **Buscador y orden:** búsqueda de películas y series, y opciones para ordenar las listas.
- **Favoritos:** canales, películas y series guardados.
- **Cuentas y perfiles:** varias cuentas y perfiles, con control parental por PIN.
- **Manejo con control remoto** en todas las pantallas.

## Estructura

| Carpeta | Contenido |
|---|---|
| [`IPTVFalcon.Tyzen`](IPTVFalcon.Tyzen) | App web para Samsung TV (HTML, CSS y JavaScript ES5) |
| [`IPTVFalcon.Maui`](IPTVFalcon.Maui) | App Android en .NET MAUI que muestra esas mismas pantallas |

La app de Android no duplica el código de la interfaz: lo toma de `IPTVFalcon.Tyzen` al compilar. Un cambio en las pantallas llega a las dos apps.

| | Samsung TV | Android / Fire TV |
|---|---|---|
| Reproductor | AVPlay | ExoPlayer (Media3) |
| Almacenamiento de cuentas | KeyManager de Tizen | Almacenamiento cifrado de Android |
| Versión mínima | Tizen 3.0 (televisores de 2017) | Android 6.0 (API 23) |

## Requisitos para compilar

- **Samsung:** Tizen SDK con la extensión de TV y un perfil de certificado.
- **Android:** .NET 10 con la carga de trabajo de MAUI para Android, el SDK de Android y JDK 17.

## Compilar

**Samsung (`.wgt`)**, desde `IPTVFalcon.Tyzen`:

```
tizen package -t wgt -s NOMBRE_DEL_PERFIL -- .
```

**Android (`.apk`)**, desde `IPTVFalcon.Maui`:

```
dotnet publish -c Release -f net10.0-android
```

El APK queda en `bin/Release/net10.0-android/publish/`. Se firma con la clave de desarrollo del equipo que lo compila; para publicarlo en una tienda hace falta una clave propia.

## Instalar en un Fire TV o Android TV

1. Activa las opciones para desarrolladores y la **Depuración ADB** en el televisor.
2. Desde la PC, en la misma red:

```
adb connect IP_DEL_TELEVISOR
adb install -r com.iptvfalcon.app-Signed.apk
```

Los dispositivos con Vega OS (como el Fire TV Stick 4K Select) no admiten APK.

## Control remoto

| Tecla | Acción |
|---|---|
| Flechas y OK | Moverse y seleccionar |
| Volver | Regresar; en el menú principal pregunta si deseas salir |
| Amarillo (Samsung) o Menú (Android) | Favorito, o eliminar un perfil |
| Reproducir, pausa, adelantar y retroceder | Controles del reproductor |

## Privacidad

Las cuentas se guardan cifradas en el propio dispositivo y la app se conecta al servidor que indique cada persona. No subas cuentas ni contraseñas a este repositorio.

## Estado

- La app de Samsung se ha probado en el emulador e instalado en un televisor.
- La app de Android se ha probado en emuladores; falta verificarla por completo en un Fire TV real.
