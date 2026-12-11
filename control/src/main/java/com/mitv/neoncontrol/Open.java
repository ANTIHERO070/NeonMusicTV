package com.mitv.neoncontrol;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** Abre la barra flotante de Neón Música y se cierra al instante (no se ve nada propio). */
public class Open extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            startActivity(new Intent()
                    .setComponent(new ComponentName("com.mitv.neonmusic", "com.mitv.neonmusic.ControlActivity"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            Toast.makeText(this, R.string.missing, Toast.LENGTH_LONG).show();
        }
        finish();
        overridePendingTransition(0, 0);
    }
}
