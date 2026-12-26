# IPTV Falcon

Reproductor IPTV para Samsung Smart TV (Tizen 3.0 / modelos 2017 en adelante).
No incluye canales ni cuentas: cada persona escribe la suya, y debe ser de un proveedor autorizado.

## Estructura
- `config.xml`: identidad y permisos de la app
- `js/xtream.js`: API Xtream Codes
- `js/store.js`: cuenta (KeyManager de Tizen) y favoritos
- `js/player.js`: AVPlay en el TV, `<video>` en el navegador
- `js/app.js`: pantallas y control remoto

## Compilar e instalar por consola (opcional)
Desde la carpeta del proyecto, con las herramientas de Tizen Studio en el PATH:

    sdb connect IP_DEL_TV
    sdb devices
    tizen package -t wgt -s NOMBRE_DEL_PERFIL -- .
    tizen install -n "IPTVFalcon.wgt" -t NOMBRE_DEL_DISPOSITIVO

El nombre del `.wgt` puede variar: usa el que muestre `tizen package`.

## Compatibilidad
El código es ES5 y el CSS evita grid, gap y variables a propósito: los TV de 2017 usan un Chromium antiguo.
