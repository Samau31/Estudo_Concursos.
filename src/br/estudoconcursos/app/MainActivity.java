package br.estudoconcursos.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.view.WindowInsets;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Estudo para Concursos Públicos — aplicativo Android autônomo.
 * WebView com assets locais; dados no armazenamento do próprio WebView.
 * Sem permissão de INTERNET: o núcleo é offline e os links oficiais de
 * provas/gabaritos abrem no navegador externo do aparelho.
 */
public class MainActivity extends Activity {

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);
        // Android 15+ (target 36 no AAB): respeitar barras do sistema.
        if (getApplicationInfo().targetSdkVersion >= 35) {
            webView.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                    v.setPadding(insets.getSystemWindowInsetLeft(),
                            insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(),
                            insets.getSystemWindowInsetBottom());
                    return insets;
                }
            });
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setTextZoom(100);

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith("file:///android_asset/")
                        || url.startsWith("data:") || url.startsWith("blob:")) {
                    return false;
                }
                // Links oficiais (provas/gabaritos) abrem no navegador externo.
                openExternal(url);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                if (types != null && types.length > 0 && types[0] != null && !types[0].isEmpty()) {
                    intent.setType(types[0]);
                    if (types.length > 1) {
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, types);
                    }
                } else {
                    intent.setType("*/*");
                }
                try {
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Nenhum seletor de arquivos disponível.",
                            Toast.LENGTH_LONG).show();
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/index.html");
        }
    }

    private void openExternal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Nenhum navegador disponível para abrir o link.",
                    Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(result);
                filePathCallback = null;
            }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // Fecha modal/menu ou volta ao painel antes de sair do aplicativo.
        String js = "(function(){"
                + "var m=document.getElementById('modal');"
                + "if(m&&m.innerHTML){m.innerHTML='';return 'handled';}"
                + "var s=document.getElementById('side');"
                + "if(s&&s.classList.contains('open')){s.classList.remove('open');"
                + "var sc=document.getElementById('scrim');if(sc)sc.classList.remove('show');return 'handled';}"
                + "if(typeof page!=='undefined'&&page!=='painel'&&typeof nav==='function'){nav('painel');return 'handled';}"
                + "return 'exit';})()";
        webView.evaluateJavascript(js, new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (value == null || value.contains("exit")) {
                    if (webView.canGoBack()) webView.goBack();
                    else finish();
                }
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /** Ponte JS → Android: salvar/compartilhar backup e abrir links oficiais. */
    public class Bridge {
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openExternal(url);
                }
            });
        }

        @JavascriptInterface
        public void saveFile(String filename, String text, String mime) {
            saveBytes(filename, text.getBytes(StandardCharsets.UTF_8), mime);
        }

        @JavascriptInterface
        public void shareText(String filename, String text, String mime) {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(mime != null ? mime : "text/plain");
            intent.putExtra(Intent.EXTRA_SUBJECT, filename);
            intent.putExtra(Intent.EXTRA_TEXT, text);
            try {
                startActivity(Intent.createChooser(intent, "Compartilhar backup"));
            } catch (ActivityNotFoundException e) {
                toast("Nenhum aplicativo para compartilhar.");
            }
        }


        /** Lembretes locais: agenda/cancela alarmes inexatos (sem internet). */
        @JavascriptInterface
        public void setNotifications(final boolean enabled, final String json) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                        if (am == null) return;
                        // Cancela agendamentos anteriores (ids 1000..1019).
                        for (int i = 0; i < 20; i++) {
                            Intent intent = new Intent(MainActivity.this, NotificationReceiver.class);
                            PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this,
                                    1000 + i, intent,
                                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                            if (pi != null) { am.cancel(pi); pi.cancel(); }
                        }
                        if (!enabled) { toast("Notificações locais desligadas."); return; }
                        if (Build.VERSION.SDK_INT >= 33
                                && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                                        != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(
                                    new String[]{"android.permission.POST_NOTIFICATIONS"}, 2001);
                        }
                        JSONArray itens = new JSONArray(json != null ? json : "[]");
                        int agendadas = 0;
                        for (int i = 0; i < itens.length() && i < 20; i++) {
                            JSONObject item = itens.getJSONObject(i);
                            long quando = item.optLong("quando", 0);
                            if (quando <= System.currentTimeMillis()) continue;
                            Intent intent = new Intent(MainActivity.this, NotificationReceiver.class);
                            intent.putExtra("id", 1000 + i);
                            intent.putExtra("titulo", item.optString("titulo", "Estudo Concursos"));
                            intent.putExtra("texto", item.optString("texto", ""));
                            PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this,
                                    1000 + i, intent,
                                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, pi);
                            agendadas++;
                        }
                        toast(agendadas + " lembrete(s) local(is) agendado(s).");
                    } catch (Exception e) {
                        toast("Não foi possível agendar os lembretes.");
                    }
                }
            });
        }

        /** Atualiza os dados exibidos no widget da tela inicial. */
        @JavascriptInterface
        public void updateWidget(int hoje, int meta, int revisoes, String prazo) {
            try {
                SharedPreferences.Editor ed = MainActivity.this.getSharedPreferences(
                        EstudoWidgetProvider.PREFS, Context.MODE_PRIVATE).edit();
                ed.putString("meta", "Meta de hoje: " + hoje + " / " + meta + " questões");
                ed.putString("revisoes", revisoes > 0
                        ? revisoes + " flashcard(s) para revisar" : "Revisões em dia");
                ed.putString("prazo", prazo != null ? prazo : "");
                ed.apply();
                AppWidgetManager manager = AppWidgetManager.getInstance(MainActivity.this);
                int[] ids = manager.getAppWidgetIds(
                        new ComponentName(MainActivity.this, EstudoWidgetProvider.class));
                if (ids.length > 0) {
                    new EstudoWidgetProvider().onUpdate(MainActivity.this, manager, ids);
                }
            } catch (Exception ignored) {
            }
        }

        /** Imprime o relatório HTML (o Android oferece salvar em PDF). */
        @JavascriptInterface
        public void printHtml(final String html) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        final WebView printView = new WebView(MainActivity.this);
                        printView.getSettings().setJavaScriptEnabled(false);
                        printView.setWebViewClient(new WebViewClient() {
                            @Override
                            public void onPageFinished(WebView view, String url) {
                                PrintManager pm = (PrintManager)
                                        getSystemService(Context.PRINT_SERVICE);
                                if (pm == null) { toast("Impressão indisponível."); return; }
                                PrintDocumentAdapter adapter =
                                        view.createPrintDocumentAdapter("Relatório de estudos");
                                pm.print("Relatório de estudos", adapter,
                                        new PrintAttributes.Builder().build());
                            }
                        });
                        printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                    } catch (Exception e) {
                        toast("Não foi possível imprimir o relatório.");
                    }
                }
            });
        }

        private void saveBytes(String filename, byte[] bytes, String mime) {
            String safeName = filename.replaceAll("[^A-Za-z0-9._-]", "_");
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE,
                            mime != null ? mime : "application/octet-stream");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IllegalStateException("MediaStore");
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(bytes);
                    }
                    toast("Salvo em Downloads: " + safeName);
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) dir = getFilesDir();
                    File file = new File(dir, safeName);
                    try (FileOutputStream out = new FileOutputStream(file)) {
                        out.write(bytes);
                    }
                    toast("Salvo em: " + file.getAbsolutePath());
                }
            } catch (Exception e) {
                toast("Não foi possível salvar " + safeName + ".");
            }
        }

        private void toast(String msg) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
                }
            });
        }
    }
}
