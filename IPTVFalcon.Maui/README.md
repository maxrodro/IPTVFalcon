# IPTV Falcon para Android (.NET MAUI)

Las pantallas se toman de `../IPTVFalcon.Tyzen` al compilar; un cambio allí afecta a las dos apps.

- `Platforms/Android/TvHost.cs`: WebView, reproductor (ExoPlayer), teclas y almacén cifrado.
- `Platforms/Android/Assets/web/$WEBAPIS/webapis/webapis.js`: puente que imita las API de Samsung.

Generar el APK:

    dotnet publish -c Release -f net10.0-android

Resultado: `bin/Release/net10.0-android/publish/com.iptvfalcon.app-Signed.apk`

El APK se firma con la clave de desarrollo de este equipo. Para publicarlo en una tienda hace falta una clave propia.
