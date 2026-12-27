package br.estudoconcursos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Widget: meta do dia, revisões pendentes e próximo prazo. */
public class EstudoWidgetProvider extends AppWidgetProvider {
    public static final String PREFS = "estudo_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String meta = p.getString("meta", "Meta de hoje: abra o aplicativo");
        String revisoes = p.getString("revisoes", "");
        String prazo = p.getString("prazo", "");
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_estudo);
            views.setTextViewText(R.id.widget_meta, meta);
            views.setTextViewText(R.id.widget_revisoes, revisoes);
            views.setTextViewText(R.id.widget_prazo, prazo);
            Intent abrir = new Intent(context, MainActivity.class);
            PendingIntent pi = PendingIntent.getActivity(context, 0, abrir,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_root, pi);
            manager.updateAppWidget(id, views);
        }
    }
}
