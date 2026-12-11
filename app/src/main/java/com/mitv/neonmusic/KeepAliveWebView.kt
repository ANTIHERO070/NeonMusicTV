package com.mitv.neonmusic

import android.content.Context
import android.view.View
import android.webkit.WebView

/**
 * WebView que "cree" que sigue visible aunque la app quede detrás del launcher
 * o del protector de pantalla. Así Chrome (dentro del WebView) no pausa la música
 * ni congela la página. Solo cuando la vista se quita del todo (GONE) se lo decimos.
 */
class KeepAliveWebView(context: Context) : WebView(context) {
    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(if (visibility == View.GONE) View.GONE else View.VISIBLE)
    }
}
