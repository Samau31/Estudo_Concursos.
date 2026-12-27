package br.estudoconcursos.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

/** Notificações locais (revisão, meta e prazos). Sem internet. */
public class NotificationReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "estudo_lembretes";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        String titulo = intent.getStringExtra("titulo");
        String texto = intent.getStringExtra("texto");
        int id = intent.getIntExtra("id", 1);
        NotificationManager nm = (NotificationManager)
                context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Lembretes de estudo", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Revisões, meta diária e prazos de concursos");
            nm.createNotificationChannel(channel);
        }
        Intent abrir = new Intent(context, MainActivity.class);
        abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, id, abrir,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);
        Notification n = builder
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(titulo != null ? titulo : "Estudo Concursos")
                .setContentText(texto != null ? texto : "")
                .setStyle(new Notification.BigTextStyle().bigText(texto != null ? texto : ""))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        nm.notify(id, n);
    }
}
