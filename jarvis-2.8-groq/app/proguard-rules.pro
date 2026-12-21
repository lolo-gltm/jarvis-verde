# El puente JavaScript depende de nombres de métodos públicos estables.
-keepclassmembers class com.jarvisverde.app.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Servicios invocados desde AndroidManifest.xml.
-keep class com.jarvisverde.app.voice.WakeWordService { *; }
-keep class com.jarvisverde.app.capture.ScreenCaptureService { *; }
