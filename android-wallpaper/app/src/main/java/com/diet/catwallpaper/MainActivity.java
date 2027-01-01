package com.diet.catwallpaper;

import android.Manifest;
import android.app.Activity;
import android.app.WallpaperManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.webkit.ServiceWorkerController;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    public static final String PREFS_NAME = "cat_wallpaper_prefs";
    public static final String KEY_URL = "wallpaper_url";
    public static final String KEY_RELOAD_SEQ = "reload_seq";
    public static final String KEY_CLEAR_CACHE = "clear_cache_flag";

    public static final String DEFAULT_URL =
        "https://chenyt925.github.io/diet-tracker/lockscreen.html"
        + "?top=34.5&barcodeTop=63&barcode=/YO8Y9O2"
        + "&label=(925)%E6%89%8B%E6%A9%9F%E6%A2%9D%E7%A2%BC:/YO8Y9O2";

    private static final int REQ_LOCATION = 1001;

    private SharedPreferences prefs;
    private EditText urlInput;
    private TextView locStatus;
    private TextView infoStatus;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#F2F2F0"));
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(20);
        root.setPadding(pad, dp(42), pad, dp(28));

        TextView title = new TextView(this);
        title.setText("貓房鎖屏桌布");
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#1C1816"));
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("無廣告專屬動態桌布，支援一鍵清快取與 GPS 定位天氣。");
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        sub.setTextColor(Color.parseColor("#6E6B66"));
        sub.setPadding(0, dp(6), 0, dp(20));
        root.addView(sub);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(roundRect("#FFFFFF", "#E2E0DC", 14));
        card.setPadding(dp(16), dp(16), dp(16), dp(16));

        TextView urlLabel = new TextView(this);
        urlLabel.setText("鎖屏網頁網址");
        urlLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        urlLabel.setTypeface(Typeface.DEFAULT_BOLD);
        urlLabel.setTextColor(Color.parseColor("#1C1816"));
        card.addView(urlLabel);

        urlInput = new EditText(this);
        urlInput.setText(prefs.getString(KEY_URL, DEFAULT_URL));
        urlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        urlInput.setTextColor(Color.parseColor("#1C1816"));
        urlInput.setBackground(roundRect("#F7F6F4", "#D6D3CE", 10));
        urlInput.setPadding(dp(12), dp(10), dp(12), dp(10));
        urlInput.setMinLines(3);
        urlInput.setMaxLines(6);
        urlInput.setGravity(Gravity.TOP | Gravity.START);
        LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        inputLp.topMargin = dp(8);
        card.addView(urlInput, inputLp);

        Button applyBtn = makeButton("儲存網址並套用桌布", true);
        applyBtn.setOnClickListener(v -> {
            String url = saveCurrentUrl(false);
            if (url == null) return;
            openWallpaperPicker();
        });
        card.addView(applyBtn, buttonLp(14));

        Button clearBtn = makeButton("清除快取並重新載入", false);
        clearBtn.setOnClickListener(v -> clearAllCachesAndReload());
        card.addView(clearBtn, buttonLp(10));

        root.addView(card);

        LinearLayout locCard = new LinearLayout(this);
        locCard.setOrientation(LinearLayout.VERTICAL);
        locCard.setBackground(roundRect("#FFFFFF", "#E2E0DC", 14));
        locCard.setPadding(dp(16), dp(16), dp(16), dp(16));
        LinearLayout.LayoutParams locCardLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        locCardLp.topMargin = dp(14);

        TextView locTitle = new TextView(this);
        locTitle.setText("GPS 定位權限");
        locTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        locTitle.setTypeface(Typeface.DEFAULT_BOLD);
        locTitle.setTextColor(Color.parseColor("#1C1816"));
        locCard.addView(locTitle);

        locStatus = new TextView(this);
        locStatus.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        locStatus.setTextColor(Color.parseColor("#6E6B66"));
        locStatus.setPadding(0, dp(4), 0, 0);
        locCard.addView(locStatus);

        Button locBtn = makeButton("授權定位權限", false);
        locBtn.setOnClickListener(v -> requestLocationPermission());
        locCard.addView(locBtn, buttonLp(10));

        root.addView(locCard, locCardLp);

        infoStatus = new TextView(this);
        infoStatus.setText("提示：若從 PWA「設定」複製了新網址，貼在上方後按「儲存網址並套用桌布」即可更新。");
        infoStatus.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        infoStatus.setTextColor(Color.parseColor("#6E6B66"));
        infoStatus.setPadding(dp(4), dp(16), dp(4), 0);
        root.addView(infoStatus);

        scroll.addView(root);
        setContentView(scroll);

        updateLocationStatus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateLocationStatus();
    }

    private String saveCurrentUrl(boolean clearCacheFlag) {
        String raw = urlInput.getText().toString().trim();
        if (raw.isEmpty() || !raw.startsWith("https://")) {
            Toast.makeText(this, "請輸入以 https:// 開頭的網址", Toast.LENGTH_SHORT).show();
            return null;
        }
        long nextSeq = prefs.getLong(KEY_RELOAD_SEQ, 0) + 1;
        prefs.edit()
            .putString(KEY_URL, raw)
            .putLong(KEY_RELOAD_SEQ, nextSeq)
            .putBoolean(KEY_CLEAR_CACHE, clearCacheFlag)
            .apply();
        return raw;
    }

    private void clearAllCachesAndReload() {
        if (saveCurrentUrl(true) == null) return;
        try {
            WebView tmp = new WebView(this);
            tmp.clearCache(true);
            tmp.destroy();
            WebStorage.getInstance().deleteAllData();
            ServiceWorkerController.getInstance().getServiceWorkerWebSettings().setCacheMode(
                android.webkit.WebSettings.LOAD_NO_CACHE
            );
        } catch (Throwable ignored) {
        }
        Toast.makeText(this, "已清除快取，切回桌布將重新載入最新版", Toast.LENGTH_SHORT).show();
        infoStatus.setText("已排程強制重新載入：返回鎖定螢幕或桌面即會套用最新版本。");
    }

    private void openWallpaperPicker() {
        try {
            Intent intent = new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
            intent.putExtra(
                WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,
                new ComponentName(this, CatWallpaperService.class)
            );
            startActivity(intent);
        } catch (Exception e) {
            try {
                startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER));
            } catch (Exception ignored) {
                Toast.makeText(this, "請從系統「桌布與樣式」手動選擇「貓房桌布」", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void requestLocationPermission() {
        if (hasLocationPermission()) {
            Toast.makeText(this, "定位權限已授權", Toast.LENGTH_SHORT).show();
            return;
        }
        requestPermissions(
            new String[]{
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION
            },
            REQ_LOCATION
        );
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void updateLocationStatus() {
        if (hasLocationPermission()) {
            locStatus.setText("目前狀態：已授權（鎖屏天氣將優先抓取你所在位置）");
        } else {
            locStatus.setText("目前狀態：未授權（未授權時將退回台北預設座標）");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_LOCATION) {
            updateLocationStatus();
            if (hasLocationPermission()) {
                long nextSeq = prefs.getLong(KEY_RELOAD_SEQ, 0) + 1;
                prefs.edit().putLong(KEY_RELOAD_SEQ, nextSeq).apply();
            }
        }
    }

    private Button makeButton(String text, boolean primary) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        if (primary) {
            b.setTextColor(Color.WHITE);
            b.setBackground(roundRect("#1C1816", "#1C1816", 10));
        } else {
            b.setTextColor(Color.parseColor("#1C1816"));
            b.setBackground(roundRect("#FFFFFF", "#C9C6C0", 10));
        }
        b.setPadding(dp(12), dp(10), dp(12), dp(10));
        return b;
    }

    private LinearLayout.LayoutParams buttonLp(int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.topMargin = dp(topDp);
        return lp;
    }

    private GradientDrawable roundRect(String fillHex, String strokeHex, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(fillHex));
        d.setStroke(dp(1), Color.parseColor(strokeHex));
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()
        ));
    }
}
