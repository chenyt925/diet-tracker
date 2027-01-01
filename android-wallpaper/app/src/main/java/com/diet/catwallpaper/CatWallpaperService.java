package com.diet.catwallpaper;

import android.annotation.SuppressLint;
import android.app.Presentation;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.net.Uri;
import android.os.Bundle;
import android.service.wallpaper.WallpaperService;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.MotionEvent;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

public class CatWallpaperService extends WallpaperService {
    @Override
    public Engine onCreateEngine() {
        return new WebWallpaperEngine();
    }

    private class WebWallpaperEngine extends Engine {
        private VirtualDisplay virtualDisplay;
        private WallpaperPresentation presentation;
        private WebView webView;
        private SharedPreferences prefs;
        private String loadedUrl = "";
        private long lastReloadSeq = -1;
        private boolean isVisible = false;

        @Override
        public void onCreate(SurfaceHolder surfaceHolder) {
            super.onCreate(surfaceHolder);
            prefs = getSharedPreferences(MainActivity.PREFS_NAME, MODE_PRIVATE);
            setTouchEventsEnabled(true);
        }

        @Override
        public void onSurfaceChanged(SurfaceHolder holder, int format, int width, int height) {
            super.onSurfaceChanged(holder, format, width, height);
            Surface surface = holder.getSurface();
            if (surface == null || !surface.isValid() || width <= 0 || height <= 0) {
                return;
            }
            if (virtualDisplay != null && presentation != null && webView != null) {
                try {
                    virtualDisplay.resize(width, height, getDensityDpi());
                    virtualDisplay.setSurface(surface);
                    syncUrlAndReload(false);
                    return;
                } catch (Throwable ignored) {
                    releaseDisplay();
                }
            }
            setupDisplay(surface, width, height);
        }

        @Override
        public void onSurfaceDestroyed(SurfaceHolder holder) {
            super.onSurfaceDestroyed(holder);
            releaseDisplay();
        }

        @Override
        public void onVisibilityChanged(boolean visible) {
            super.onVisibilityChanged(visible);
            isVisible = visible;
            if (webView == null) return;
            if (visible) {
                syncUrlAndReload(false);
                webView.onResume();
                webView.resumeTimers();
                HealthSyncManager.autoSyncTodayIfDue(CatWallpaperService.this);
            } else {
                webView.onPause();
                webView.pauseTimers();
            }
        }

        @Override
        public void onTouchEvent(MotionEvent event) {
            super.onTouchEvent(event);
            if (webView != null) {
                try {
                    webView.dispatchTouchEvent(event);
                } catch (Throwable ignored) {
                }
            }
        }

        @Override
        public void onDestroy() {
            super.onDestroy();
            releaseDisplay();
        }

        private int getDensityDpi() {
            DisplayMetrics dm = getResources().getDisplayMetrics();
            return dm.densityDpi > 0 ? dm.densityDpi : DisplayMetrics.DENSITY_DEFAULT;
        }

        private void setupDisplay(Surface surface, int width, int height) {
            DisplayManager dm = (DisplayManager) getSystemService(Context.DISPLAY_SERVICE);
            if (dm == null) return;
            virtualDisplay = dm.createVirtualDisplay(
                "CatWallpaperDisplay",
                width,
                height,
                getDensityDpi(),
                surface,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY
            );
            Display display = virtualDisplay.getDisplay();
            if (display == null) {
                releaseDisplay();
                return;
            }
            presentation = new WallpaperPresentation(CatWallpaperService.this, display, prefs);
            presentation.show();
            webView = presentation.getWebView();
            syncUrlAndReload(true);
            if (!isVisible && webView != null) {
                webView.onPause();
                webView.pauseTimers();
            }
        }

        private void syncUrlAndReload(boolean forceInitial) {
            if (webView == null || prefs == null) return;
            String url = prefs.getString(MainActivity.KEY_URL, MainActivity.DEFAULT_URL);
            long seq = prefs.getLong(MainActivity.KEY_RELOAD_SEQ, 0);
            boolean clearCache = prefs.getBoolean(MainActivity.KEY_CLEAR_CACHE, false);

            if (forceInitial || !url.equals(loadedUrl) || seq != lastReloadSeq || clearCache) {
                loadedUrl = url;
                lastReloadSeq = seq;
                if (clearCache) {
                    webView.clearCache(true);
                    prefs.edit().putBoolean(MainActivity.KEY_CLEAR_CACHE, false).apply();
                    String bust = appendCacheBust(url, seq);
                    webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
                    webView.loadUrl(bust);
                } else {
                    webView.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
                    webView.loadUrl(url);
                }
            }
        }

        private String appendCacheBust(String url, long seq) {
            try {
                Uri uri = Uri.parse(url);
                Uri.Builder b = uri.buildUpon();
                b.appendQueryParameter("_r", String.valueOf(seq));
                return b.build().toString();
            } catch (Exception e) {
                return url;
            }
        }

        private void releaseDisplay() {
            if (webView != null) {
                try {
                    webView.stopLoading();
                    webView.destroy();
                } catch (Throwable ignored) {
                }
                webView = null;
            }
            if (presentation != null) {
                try {
                    presentation.dismiss();
                } catch (Throwable ignored) {
                }
                presentation = null;
            }
            if (virtualDisplay != null) {
                try {
                    virtualDisplay.release();
                } catch (Throwable ignored) {
                }
                virtualDisplay = null;
            }
        }
    }

    private static class WallpaperPresentation extends Presentation {
        private WebView webView;
        private final SharedPreferences prefs;

        WallpaperPresentation(Context outerContext, Display display, SharedPreferences prefs) {
            super(outerContext, display);
            this.prefs = prefs;
        }

        @SuppressLint("SetJavaScriptEnabled")
        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            webView = new WebView(getContext());
            webView.setBackgroundColor(0xFFE9E9E6);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);

            WebSettings s = webView.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setGeolocationEnabled(true);
            s.setLoadWithOverviewMode(true);
            s.setUseWideViewPort(true);
            s.setCacheMode(WebSettings.LOAD_DEFAULT);
            s.setMediaPlaybackRequiresUserGesture(false);

            webView.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    return false;
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    injectGasConfig(view);
                }
            });
            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                    callback.invoke(origin, true, false);
                }
            });

            ViewGroup.LayoutParams lp = new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );
            setContentView(webView, lp);
        }

        private void injectGasConfig(WebView view) {
            if (prefs == null) return;
            String gasUrl = prefs.getString(MainActivity.KEY_GAS_URL, "").trim();
            String gasToken = prefs.getString(MainActivity.KEY_GAS_TOKEN, "").trim();
            if (gasUrl.isEmpty() || gasToken.isEmpty()) return;
            try {
                JSONObject obj = new JSONObject();
                obj.put("url", gasUrl);
                obj.put("token", gasToken);
                String targetJson = obj.toString();
                String js = "(function(){"
                    + "try{"
                    + "var next=" + JSONObject.quote(targetJson) + ";"
                    + "var cur=localStorage.getItem('dc_cfg_v1');"
                    + "if(cur!==next){localStorage.setItem('dc_cfg_v1',next);location.reload();}"
                    + "}catch(e){}"
                    + "})();";
                view.evaluateJavascript(js, null);
            } catch (Throwable ignored) {
            }
        }

        WebView getWebView() {
            return webView;
        }
    }
}
