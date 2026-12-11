# Los métodos que llama la página (puente JavaScript) no se deben renombrar ni borrar.
-keepclassmembers class com.mitv.neonmusic.** {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
