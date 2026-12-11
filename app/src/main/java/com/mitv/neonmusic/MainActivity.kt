package com.mitv.neonmusic

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.SystemClock
import android.view.Gravity
import android.view.InputDevice
import android.view.MotionEvent
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.speech.RecognizerIntent
import org.json.JSONObject
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import java.io.ByteArrayInputStream

class MainActivity : Activity() {

    companion object {
        const val EXTRA_OPEN = "open"
        private const val REQ_VOICE = 41
        private const val HOME = "https://music.apple.com/search"
        private val FONT_NAME = Regex("^[A-Za-z0-9._-]{1,64}$")
        private val DIRS = mapOf(
            KeyEvent.KEYCODE_DPAD_UP to "up", KeyEvent.KEYCODE_DPAD_DOWN to "down",
            KeyEvent.KEYCODE_DPAD_LEFT to "left", KeyEvent.KEYCODE_DPAD_RIGHT to "right",
        )
        private val OK_KEYS = setOf(
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_BUTTON_A,
        )

        /** ¿La dirección es de Apple (apple.com o un subdominio)? */
        fun isApple(host: String?): Boolean =
            host != null && (host == "apple.com" || host.endsWith(".apple.com"))
    }

    private val ui = Handler(Looper.getMainLooper())
    private lateinit var root: FrameLayout
    private lateinit var web: KeepAliveWebView
    private var popup: WebView? = null
    private lateinit var splash: LinearLayout
    private lateinit var splashStatus: TextView

    private lateinit var pageJs: String
    private lateinit var signinJs: String

    @Volatile private var mainHost: String? = null
    private var uiReady = false
    private var errorShown = false
    private var okDown = false
    private var okHeld = false

    private val slowLoad = Runnable {
        if (!uiReady) splashStatus.text = getString(R.string.slow_loading)
    }

    // ---------------------------------------------------------------- inicio

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NeonPlayer.init(this)
        // Herramienta de depuración solo en la versión de prueba (nunca en la de release).
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        CookieManager.getInstance().setAcceptCookie(true)

        pageJs = "if(!window.__neonLoaded){window.__neonLoaded=true;\n" +
            raw(R.raw.neon_i18n) + "\n" + raw(R.raw.neon_core) + "\n" + raw(R.raw.neon_screens) + "\n" + raw(R.raw.neon_player) +
            "\nwindow.__neon&&__neon.boot();\n}"
        signinJs = raw(R.raw.signin)

        root = FrameLayout(this)
        root.setBackgroundColor(Color.rgb(7, 6, 12))
        setContentView(root)

        web = newPage(main = true)
        root.addView(web, match())
        NeonPlayer.webView = web
        buildSplash()

        ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
            override fun shouldInterceptRequest(request: WebResourceRequest) = intercept(request.url)
        })

        keepSession() // si quedó un pase de una vez anterior, lo acomodamos antes de abrir la página
        web.loadUrl(HOME)
        ui.postDelayed(slowLoad, 25_000)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(i: Intent?) {
        if (i?.getStringExtra(EXTRA_OPEN) == "now") {
            ui.postDelayed({ web.evaluateJavascript("window.__neon&&__neon.openNow()", null) }, 300)
        }
    }

    // IMPORTANTE: NO llamamos a web.onPause() ni a pauseTimers(): la música debe seguir
    // sonando detrás del launcher o del protector de pantalla.
    override fun onResume() {
        super.onResume()
        NeonPlayer.screensInFront++
        SongToast.hideNow()
    }

    override fun onPause() {
        super.onPause()
        NeonPlayer.screensInFront--
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        ui.removeCallbacksAndMessages(null)
        NeonPlayer.webView = null
        NeonPlayer.shutdown()
        closePopup()
        web.destroy()
        super.onDestroy()
    }

    // ---------------------------------------------------------------- WebView

    @SuppressLint("SetJavaScriptEnabled")
    private fun newPage(main: Boolean): KeepAliveWebView {
        val v = KeepAliveWebView(this)
        v.setBackgroundColor(Color.rgb(7, 6, 12))
        v.isFocusable = true
        v.isFocusableInTouchMode = true
        with(v.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(true)          // la ventana de inicio de sesión de Apple
            javaScriptCanOpenWindowsAutomatically = true
            // Las DOS ventanas (música e inicio de sesión) se presentan igual, como Chrome de computadora.
            // Apple liga la sesión al navegador: si se presentan distinto, rechaza la sesión (error 403).
            val real = userAgentString
            userAgentString = chromeDesktop(real)
            desktopHints(this, real)
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(v, true)
        if (main) {
            v.addJavascriptInterface(Bridge(), "NeonNative")
        } else {
            // La ventana de Apple ID: le pedimos a Android que NO ofrezca guardar ni rellenar
            // contraseñas aquí. La app nunca lee lo que escribes.
            v.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        }
        v.webViewClient = Client(main)
        v.webChromeClient = Chrome()
        return v
    }

    /** Se presenta como Chrome de computadora (Linux), con la misma versión real del motor. */
    private fun chromeDesktop(ua: String): String {
        val major = Regex("Chrome/(\\d+)").find(ua)?.groupValues?.get(1) ?: "130"
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " +
            "Chrome/$major.0.0.0 Safari/537.36"
    }

    /**
     * Además del texto de arriba, el navegador manda "pistas" (Client Hints) que decían
     * "Android WebView, móvil". Apple no acepta iniciar sesión desde navegadores incrustados,
     * así que las igualamos a Chrome de computadora (Linux).
     */
    private fun desktopHints(s: android.webkit.WebSettings, realUa: String) {
        // El navegador incrustado también manda "X-Requested-With: <nombre de la app>"; lo quitamos.
        if (androidx.webkit.WebViewFeature.isFeatureSupported(androidx.webkit.WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
            androidx.webkit.WebSettingsCompat.setRequestedWithHeaderOriginAllowList(s, emptySet())
        }
        if (!androidx.webkit.WebViewFeature.isFeatureSupported(androidx.webkit.WebViewFeature.USER_AGENT_METADATA)) {
            android.util.Log.w("NeonWeb", "Este WebView no permite cambiar las pistas del navegador")
            return
        }
        val full = Regex("Chrome/([\\d.]+)").find(realUa)?.groupValues?.get(1) ?: "130.0.0.0"
        val major = full.substringBefore('.')
        val brands = listOf(
            androidx.webkit.UserAgentMetadata.BrandVersion.Builder().setBrand("Google Chrome").setMajorVersion(major).setFullVersion(full).build(),
            androidx.webkit.UserAgentMetadata.BrandVersion.Builder().setBrand("Chromium").setMajorVersion(major).setFullVersion(full).build(),
            androidx.webkit.UserAgentMetadata.BrandVersion.Builder().setBrand("Not.A/Brand").setMajorVersion("99").setFullVersion("99.0.0.0").build(),
        )
        val md = androidx.webkit.UserAgentMetadata.Builder()
            .setBrandVersionList(brands)
            .setFullVersion(full)
            .setPlatform("Linux")
            .setPlatformVersion("6.1.0")
            .setArchitecture("x86")
            .setModel("")
            .setMobile(false)
            .setBitness(64)
            .setWow64(false)
            .build()
        androidx.webkit.WebSettingsCompat.setUserAgentMetadata(s, md)
    }

    /** Bloquea videos de portada y analítica; sirve nuestras fuentes. */
    private fun intercept(u: Uri): WebResourceResponse? {
        val host = u.host ?: return null
        val path = u.path ?: ""
        if (host == "music.apple.com" && path.startsWith("/neontv/fonts/")) {
            val name = path.removePrefix("/neontv/fonts/")
            if (!FONT_NAME.matches(name)) return empty()
            return try {
                WebResourceResponse("font/ttf", null, 200, "OK",
                    mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "max-age=31536000"),
                    assets.open("fonts/$name"))
            } catch (e: Exception) { empty() }
        }
        val blocked =
            (host == "mvod.itunes.apple.com" && path.startsWith("/itunes-assets/")) || // videos de portada
            host == "xp.apple.com" ||                                                  // analítica
            host.endsWith("metrics.apple.com")                                         // métricas
        return if (blocked) empty() else null
    }

    // Respuesta vacía para lo bloqueado (estadísticas). Con permisos CORS para que la página no marque error.
    private fun empty() = WebResourceResponse("text/plain", "utf-8", 204, "No Content",
        mapOf(
            "Access-Control-Allow-Origin" to "https://music.apple.com",
            "Access-Control-Allow-Credentials" to "true",
            "Access-Control-Allow-Headers" to "*",
            "Access-Control-Allow-Methods" to "GET, POST, OPTIONS",
        ), ByteArrayInputStream(ByteArray(0)))

    private inner class Client(private val main: Boolean) : WebViewClient() {
        // En la ventana de inicio de sesión no bloqueamos nada (Apple puede necesitarlo para verificarte).
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
            if (main) intercept(request.url) else null

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val u = request.url
            // Solo páginas de Apple por https. Nada de abrir otras apps o sitios.
            return !(u.scheme == "https" && isApple(u.host))
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            if (main) mainHost = Uri.parse(url).host
        }

        override fun onPageFinished(view: WebView, url: String) {
            val host = Uri.parse(url).host
            if (main) {
                mainHost = host
                if (isApple(host)) view.evaluateJavascript(pageJs, null)
            } else if (isApple(host)) {
                view.evaluateJavascript(signinJs, null)
            }
        }

        // Diagnóstico: qué servidor de Apple respondió con error (solo dirección, sin datos).
        override fun onReceivedHttpError(view: WebView, req: WebResourceRequest, resp: WebResourceResponse) {
            if (resp.statusCode >= 400) android.util.Log.w("NeonWeb", "HTTP ${resp.statusCode} ${req.method} ${req.url.host}${req.url.path}")
        }

        override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
            android.util.Log.w("NeonWeb", "RED ${err.errorCode} ${req.url.host}${req.url.path}")
            if (main && req.isForMainFrame) {
                errorShown = true
                uiReady = false
                splash.visibility = View.VISIBLE
                splashStatus.text = getString(R.string.error_body)
            }
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (main) {
                // El motor de la página se cayó: creamos un WebView nuevo.
                root.removeView(web)
                web.destroy()
                web = newPage(main = true)
                root.addView(web, 0, match())
                NeonPlayer.webView = web
                uiReady = false
                splash.visibility = View.VISIBLE
                web.loadUrl(HOME)
            } else {
                closePopup()
            }
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        // Solo damos el permiso de "contenido protegido" (Widevine) a Apple. Todo lo demás se niega.
        // Diagnóstico: solo avisos y errores de la página (sin datos de la cuenta) al registro del sistema.
        override fun onConsoleMessage(m: android.webkit.ConsoleMessage): Boolean {
            val lvl = m.messageLevel()
            if (lvl == android.webkit.ConsoleMessage.MessageLevel.ERROR || lvl == android.webkit.ConsoleMessage.MessageLevel.WARNING) {
                android.util.Log.w("NeonWeb", "$lvl ${m.message().take(300)}")
            }
            return true
        }

        override fun onPermissionRequest(r: PermissionRequest) {
            android.util.Log.i("NeonWeb", "permiso pedido: ${r.resources.joinToString()} por ${r.origin.host}")
            if (isApple(r.origin.host) && r.resources.contains(PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID)) {
                r.grant(arrayOf(PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID))
            } else {
                r.deny()
            }
        }

        // La página abre la ventana oficial de inicio de sesión de Apple.
        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
            closePopup()
            val p = newPage(main = false)
            popup = p
            root.addView(p, root.childCount - 1, match()) // debajo del splash
            p.requestFocus()
            (resultMsg.obj as WebView.WebViewTransport).webView = p
            resultMsg.sendToTarget()
            return true
        }

        override fun onCloseWindow(window: WebView) {
            if (window === popup) closePopup()
        }
    }

    private fun closePopup() {
        val p = popup ?: return
        popup = null
        root.removeView(p)
        p.destroy()
        web.requestFocus()
        // Al cerrar la ventana de Apple: si dejó tu sesión en el lugar equivocado, la acomodamos.
        if (keepSession()) {
            uiReady = false
            splashStatus.text = getString(R.string.signing_in)
            splash.visibility = View.VISIBLE
            web.reload()
        }
    }

    // ---------------------------------------------------------------- sesión de Apple
    // A veces Apple, en navegadores de TV, guarda el "pase" de tu sesión (media-user-token y
    // compañeros) solo en authorize.music.apple.com. La página de música no lo ve, su servidor
    // responde 403 y te saca. Aquí copiamos ese pase a apple.com, donde la página sí lo ve.
    // No toca tu contraseña: son las mismas "galletas" que Apple ya guardó.
    private val SESSION = arrayOf("media-user-token", "itre", "itspod", "itua", "pldfltcid", "pltvcid")

    private fun cookieValues(header: String?, name: String): List<String> =
        (header ?: "").split(";").mapNotNull {
            val kv = it.trim()
            val i = kv.indexOf('=')
            if (i > 0 && kv.substring(0, i) == name) kv.substring(i + 1) else null
        }

    /** Devuelve true si copió la sesión (y conviene recargar la página). */
    private fun keepSession(): Boolean {
        val cm = CookieManager.getInstance()
        val from = cm.getCookie("https://authorize.music.apple.com/")
        val site = cm.getCookie("https://music.apple.com/")
        val have = cookieValues(site, SESSION[0])
        val token = cookieValues(from, SESSION[0]).firstOrNull { it.isNotEmpty() && it !in have } ?: return false
        if (have.isNotEmpty()) return false // la página ya tiene un pase propio
        // Evita repetir sin fin con un pase que Apple ya rechazó (guardamos solo una huella, no el pase).
        val prefs = getSharedPreferences("neon", MODE_PRIVATE)
        val mark = token.hashCode()
        if (prefs.getInt("session_mark", 0) == mark) return false
        prefs.edit().putInt("session_mark", mark).apply()
        for (name in SESSION) {
            val v = if (name == SESSION[0]) token else
                cookieValues(from, name).firstOrNull { it.isNotEmpty() && it !in cookieValues(site, name) }
            if (v != null) cm.setCookie("https://music.apple.com/", "$name=$v; Domain=.apple.com; Path=/; Secure; Max-Age=15552000")
        }
        cm.flush()
        android.util.Log.i("NeonWeb", "sesión copiada a apple.com (solo nombres): ${SESSION.joinToString()}")
        return true
    }

    // ---------------------------------------------------------------- control remoto

    override fun dispatchKeyEvent(e: KeyEvent): Boolean {
        val k = e.keyCode
        val down = e.action == KeyEvent.ACTION_DOWN
        val up = e.action == KeyEvent.ACTION_UP

        // Botones de música del control
        val media = when (k) {
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_HEADSETHOOK -> "toggle"
            KeyEvent.KEYCODE_MEDIA_PLAY -> "play"
            KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP -> "pause"
            KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "prev"
            else -> null
        }
        if (media != null) {
            if (down && e.repeatCount == 0) NeonPlayer.command(media)
            return true
        }

        // Pantalla de carga / error: OK reintenta, Atrás sale.
        if (!uiReady && popup == null && splash.visibility == View.VISIBLE) {
            if (k in OK_KEYS && up && (errorShown || splashStatus.text.contains("reintentar"))) {
                errorShown = false
                splashStatus.text = getString(R.string.loading)
                web.loadUrl(HOME)
                ui.removeCallbacks(slowLoad); ui.postDelayed(slowLoad, 25_000)
            } else if (k == KeyEvent.KEYCODE_BACK && up) {
                moveTaskToBack(true)
            }
            return true
        }

        // Ventana de inicio de sesión de Apple
        popup?.let { p ->
            DIRS[k]?.let { if (down) p.evaluateJavascript("window.__neonSignin&&__neonSignin.key('$it')", null); return true }
            // Enter de un teclado (no el OK del control) lo recibe la página: así envía el formulario.
            if (k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER) return super.dispatchKeyEvent(e)
            if (k in OK_KEYS) {
                if (up) p.evaluateJavascript("window.__neonSignin?__neonSignin.key('ok'):''") { r ->
                    // r = "input:0.5000,0.4200" → posición de la casilla; la tocamos como un dedo
                    val m = Regex("^\"input:([0-9.]+),([0-9.]+)\"$").find(r ?: "")
                    if (m != null) tapView(p, m.groupValues[1].toDouble(), m.groupValues[2].toDouble())
                }
                return true
            }
            if (k == KeyEvent.KEYCODE_BACK) {
                if (up && !e.isCanceled) { if (p.canGoBack()) p.goBack() else closePopup() }
                return true
            }
            return super.dispatchKeyEvent(e)
        }

        // Botón de búsqueda del control (si lo tiene): búsqueda por voz.
        if (k == KeyEvent.KEYCODE_SEARCH) {
            if (up) startVoice()
            return true
        }

        // Interfaz de la tele (dibujada por neon_*.js)
        DIRS[k]?.let { if (down) js("window.__neon&&__neon.key('$it')"); return true }
        if (k in OK_KEYS) {
            if (down && e.repeatCount == 0) { okDown = true; okHeld = false }
            else if (down && e.repeatCount == 1 && okDown) { okHeld = true; js("window.__neon&&__neon.key('hold')") }
            else if (up) { if (okDown && !okHeld) js("window.__neon&&__neon.key('ok')"); okDown = false }
            return true
        }
        if (k == KeyEvent.KEYCODE_BACK) {
            if (up && !e.isCanceled) {
                web.evaluateJavascript("window.__neon?__neon.key('back'):false") { r ->
                    // Si la interfaz no tenía a dónde regresar, mandamos la app atrás
                    // SIN cerrarla, así la música sigue.
                    if (r != "true") moveTaskToBack(true)
                }
            }
            return true
        }
        return super.dispatchKeyEvent(e)
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    // ---------------------------------------------------------------- búsqueda por voz
    // Usa el reconocimiento de voz de Google: él escucha el micrófono, no esta app
    // (por eso no hace falta pedir permiso de micrófono).
    private fun startVoice() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.voice_prompt))
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        try {
            startActivityForResult(i, REQ_VOICE)
        } catch (e: Exception) {
            js("window.__neon&&__neon.toast(__neon.t('La búsqueda por voz no está disponible en esta tele'))")
        }
    }

    @Deprecated("API de Activity clásica; suficiente para esta app")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_VOICE || resultCode != RESULT_OK) return
        val text = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.take(120) ?: return
        js("window.__neon&&__neon.voiceResult(" + JSONObject.quote(text) + ")")
    }

    /**
     * Toca la pantalla en un punto (fx, fy = fracción del ancho/alto), como un dedo.
     * Así la página enfoca la casilla de verdad y el teclado de la tele queda conectado a ella.
     */
    private fun tapView(v: View, fx: Double, fy: Double) {
        if (fx !in 0.0..1.0 || fy !in 0.0..1.0) return
        v.requestFocus()
        val x = (fx * v.width).toFloat()
        val y = (fy * v.height).toFloat()
        val t = SystemClock.uptimeMillis()
        val down = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0)
        down.source = InputDevice.SOURCE_TOUCHSCREEN
        v.dispatchTouchEvent(down)
        down.recycle()
        ui.postDelayed({
            val up = MotionEvent.obtain(t, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y, 0)
            up.source = InputDevice.SOURCE_TOUCHSCREEN
            v.dispatchTouchEvent(up)
            up.recycle()
        }, 60)
    }

    private fun showKeyboard(v: View) {
        v.requestFocus()
        getSystemService(InputMethodManager::class.java).showSoftInput(v, 0)
    }

    // ---------------------------------------------------------------- puente con la página

    /** Lo único que la página puede pedirle a la app. Nada de contraseñas ni cookies. */
    private inner class Bridge {
        private fun trusted() = isApple(mainHost)

        @JavascriptInterface fun state(json: String) {
            if (trusted() && json.length < 4000) NeonPlayer.onPageState(json)
        }

        @JavascriptInterface fun ready() {
            if (!trusted()) return
            ui.post {
                uiReady = true
                errorShown = false
                ui.removeCallbacks(slowLoad)
                // Espera a que la interfaz esté pintada para quitar la pantalla de carga.
                web.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
                    override fun onComplete(requestId: Long) { splash.visibility = View.GONE }
                })
            }
        }

        @JavascriptInterface fun status(text: String) {
            if (trusted()) ui.post { if (!uiReady) splashStatus.text = text.take(80) }
        }

        @JavascriptInterface fun keyboard() {
            if (trusted()) ui.post { showKeyboard(web) }
        }

        /** Toca la casilla de búsqueda (posición como fracción de la pantalla) para abrir el teclado bien. */
        @JavascriptInterface fun tap(fx: Double, fy: Double) {
            if (trusted()) ui.post { tapView(web, fx, fy) }
        }

        @JavascriptInterface fun hideKeyboard() {
            if (trusted()) ui.post {
                getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(web.windowToken, 0)
            }
        }

        @JavascriptInterface fun voice() {
            if (trusted()) ui.post { startVoice() }
        }

        /** Mantener la pantalla encendida solo mientras se ve nuestro protector con música sonando. */
        @JavascriptInterface fun keepScreen(on: Boolean) {
            if (trusted()) ui.post {
                if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface fun exit() {
            if (trusted()) ui.post { moveTaskToBack(true) }
        }
    }

    // ---------------------------------------------------------------- utilidades

    private fun buildSplash() {
        val chakra = try { Typeface.createFromAsset(assets, "fonts/ChakraPetch-Bold.ttf") } catch (e: Exception) { Typeface.DEFAULT_BOLD }
        val inter = try { Typeface.createFromAsset(assets, "fonts/Inter.ttf") } catch (e: Exception) { Typeface.DEFAULT }
        splash = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.rgb(7, 6, 12))
            isClickable = true
        }
        val logo = TextView(this).apply {
            text = "NEÓN MÚSICA"
            typeface = chakra
            textSize = 44f
            letterSpacing = 0.18f
            setTextColor(Color.rgb(0x5E, 0xF2, 0xFF))
            setShadowLayer(24f, 0f, 0f, Color.argb(140, 0x5E, 0xF2, 0xFF))
            gravity = Gravity.CENTER
        }
        val line = View(this).apply { setBackgroundColor(Color.rgb(0xC4, 0x5C, 0xFF)) }
        splashStatus = TextView(this).apply {
            text = getString(R.string.loading)
            typeface = inter
            textSize = 18f
            setTextColor(Color.argb(180, 230, 230, 240))
            gravity = Gravity.CENTER
        }
        splash.addView(logo)
        splash.addView(line, LinearLayout.LayoutParams(dp(180), dp(2)).apply { topMargin = dp(18); bottomMargin = dp(18) })
        splash.addView(splashStatus)
        root.addView(splash, match())
    }

    private fun match() = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun raw(id: Int) = resources.openRawResource(id).bufferedReader(Charsets.UTF_8).use { it.readText() }
}
