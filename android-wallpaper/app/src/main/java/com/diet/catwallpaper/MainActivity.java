package com.diet.catwallpaper;

import android.Manifest;
import android.app.WallpaperManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.webkit.ServiceWorkerController;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.health.connect.client.PermissionController;
import java.util.Set;

public class MainActivity extends ComponentActivity {
    public static final String PREFS_NAME = "cat_wallpaper_prefs";
    public static final String KEY_URL = "wallpaper_url";
    public static final String KEY_GAS_URL = "gas_url";
    public static final String KEY_GAS_TOKEN = "gas_token";
    public static final String KEY_RELOAD_SEQ = "reload_seq";
    public static final String KEY_CLEAR_CACHE = "clear_cache_flag";

    public static final String DEFAULT_URL =
        "https://chenyt925.github.io/diet-tracker/lockscreen.html"
        + "?top=34.5&barcodeTop=63&barcode=/YO8Y9O2"
        + "&label=(925)%E6%89%8B%E6%A9%9F%E6%A2%9D%E7%A2%BC:/YO8Y9O2";

    private static final int REQ_LOCATION = 1001;

    private SharedPreferences prefs;
    private EditText urlInput;
    private EditText gasUrlInput;
    private EditText gasTokenInput;
    private TextView hcStatus;
    private TextView locStatus;
    private TextView infoStatus;
    private ActivityResultLauncher<Set<String>> hcPermLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        hcPermLauncher = registerForActivityResult(
            PermissionController.createRequestPermissionResultContract(),
            granted -> {
                updateHcStatus();
                if (granted.containsAll(HealthSyncManager.PERMISSIONS)) {
                    Toast.makeText(this, "已授權 Health Connect", Toast.LENGTH_SHORT).show();
                    runHealthSync(7);
                } else {
                    Toast.makeText(this, "尚未授予完整 Health Connect 權限", Toast.LENGTH_SHORT).show();
                }
            }
        );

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

        LinearLayout gasCard = new LinearLayout(this);
        gasCard.setOrientation(LinearLayout.VERTICAL);
        gasCard.setBackground(roundRect("#FFFFFF", "#E2E0DC", 14));
        gasCard.setPadding(dp(16), dp(16), dp(16), dp(16));
        LinearLayout.LayoutParams gasCardLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        gasCardLp.topMargin = dp(14);

        TextView gasTitle = new TextView(this);
        gasTitle.setText("雲端同步（GAS 連線，選填）");
        gasTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        gasTitle.setTypeface(Typeface.DEFAULT_BOLD);
        gasTitle.setTextColor(Color.parseColor("#1C1816"));
        gasCard.addView(gasTitle);

        TextView gasHint = new TextView(this);
        gasHint.setText("填寫後，在 PWA 換貓種、壁紙、擺飾或餵食，鎖屏亮屏時會自動同步最新狀態。");
        gasHint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        gasHint.setTextColor(Color.parseColor("#6E6B66"));
        gasHint.setPadding(0, dp(4), 0, dp(8));
        gasCard.addView(gasHint);

        TextView gasUrlLabel = new TextView(this);
        gasUrlLabel.setText("GAS Web App 網址");
        gasUrlLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        gasUrlLabel.setTextColor(Color.parseColor("#1C1816"));
        gasCard.addView(gasUrlLabel);

        gasUrlInput = new EditText(this);
        gasUrlInput.setText(prefs.getString(KEY_GAS_URL, ""));
        gasUrlInput.setHint("https://script.google.com/macros/s/.../exec");
        gasUrlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        gasUrlInput.setTextColor(Color.parseColor("#1C1816"));
        gasUrlInput.setBackground(roundRect("#F7F6F4", "#D6D3CE", 10));
        gasUrlInput.setPadding(dp(12), dp(10), dp(12), dp(10));
        gasUrlInput.setSingleLine(true);
        LinearLayout.LayoutParams gasInputLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        gasInputLp.topMargin = dp(4);
        gasCard.addView(gasUrlInput, gasInputLp);

        TextView gasTokenLabel = new TextView(this);
        gasTokenLabel.setText("Token");
        gasTokenLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        gasTokenLabel.setTextColor(Color.parseColor("#1C1816"));
        gasTokenLabel.setPadding(0, dp(10), 0, 0);
        gasCard.addView(gasTokenLabel);

        gasTokenInput = new EditText(this);
        gasTokenInput.setText(prefs.getString(KEY_GAS_TOKEN, ""));
        gasTokenInput.setHint("貼上與 PWA 設定相同的 Token");
        gasTokenInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        gasTokenInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        gasTokenInput.setTextColor(Color.parseColor("#1C1816"));
        gasTokenInput.setBackground(roundRect("#F7F6F4", "#D6D3CE", 10));
        gasTokenInput.setPadding(dp(12), dp(10), dp(12), dp(10));
        gasTokenInput.setSingleLine(true);
        gasCard.addView(gasTokenInput, gasInputLp);

        CheckBox showToken = new CheckBox(this);
        showToken.setText("顯示 Token");
        showToken.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        showToken.setTextColor(Color.parseColor("#6E6B66"));
        showToken.setOnCheckedChangeListener((btn, checked) -> {
            int pos = gasTokenInput.getSelectionEnd();
            gasTokenInput.setInputType(
                checked
                    ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                    : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
            );
            gasTokenInput.setSelection(Math.max(0, pos));
        });
        gasCard.addView(showToken);

        Button saveGasBtn = makeButton("儲存連線並套用", false);
        saveGasBtn.setOnClickListener(v -> {
            if (saveCurrentUrl(false) == null) return;
            Toast.makeText(this, "已儲存 GAS 連線設定，切回桌布即會同步", Toast.LENGTH_SHORT).show();
            infoStatus.setText("已儲存 GAS 連線：亮屏或返回桌布即會自動同步最新貓房。");
        });
        gasCard.addView(saveGasBtn, buttonLp(6));

        root.addView(gasCard, gasCardLp);

        LinearLayout hcCard = new LinearLayout(this);
        hcCard.setOrientation(LinearLayout.VERTICAL);
        hcCard.setBackground(roundRect("#FFFFFF", "#E2E0DC", 14));
        hcCard.setPadding(dp(16), dp(16), dp(16), dp(16));
        LinearLayout.LayoutParams hcCardLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        hcCardLp.topMargin = dp(14);

        TextView hcTitle = new TextView(this);
        hcTitle.setText("Health Connect 活動同步");
        hcTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hcTitle.setTypeface(Typeface.DEFAULT_BOLD);
        hcTitle.setTextColor(Color.parseColor("#1C1816"));
        hcCard.addView(hcTitle);

        hcStatus = new TextView(this);
        hcStatus.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        hcStatus.setTextColor(Color.parseColor("#6E6B66"));
        hcStatus.setPadding(0, dp(4), 0, 0);
        hcCard.addView(hcStatus);

        Button hcPermBtn = makeButton("授權 Health Connect", false);
        hcPermBtn.setOnClickListener(v -> requestHealthPermissions());
        hcCard.addView(hcPermBtn, buttonLp(10));

        Button hcSyncBtn = makeButton("立即同步近 7 天活動", true);
        hcSyncBtn.setOnClickListener(v -> {
            if (saveCurrentUrl(false) == null) return;
            runHealthSync(7);
        });
        hcCard.addView(hcSyncBtn, buttonLp(8));

        root.addView(hcCard, hcCardLp);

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
        updateHcStatus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateLocationStatus();
        updateHcStatus();
    }

    private void requestHealthPermissions() {
        if (!HealthSyncManager.isAvailable(this)) {
            Toast.makeText(this, "請先安裝或啟用 Health Connect", Toast.LENGTH_SHORT).show();
            HealthSyncManager.openInstallPage(this);
            return;
        }
        hcPermLauncher.launch(HealthSyncManager.PERMISSIONS);
    }

    private void runHealthSync(int days) {
        hcStatus.setText("同步近 " + days + " 天活動資料中...");
        HealthSyncManager.syncDays(this, days, (ok, message) -> {
            updateHcStatus();
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
            infoStatus.setText(message);
        });
    }

    private void updateHcStatus() {
        if (hcStatus == null) return;
        if (!HealthSyncManager.isAvailable(this)) {
            hcStatus.setText("目前狀態：尚未安裝或啟用 Health Connect");
            return;
        }
        String last = HealthSyncManager.lastSyncMessage(this);
        HealthSyncManager.checkPermissions(this, granted -> {
            if (hcStatus == null) return;
            String state = granted ? "已授權（讀取步數、活動熱量、運動）" : "未授權（請先授權以同步 Samsung Health）";
            hcStatus.setText("目前狀態：" + state + "\n" + last);
        });
    }

    private String saveCurrentUrl(boolean clearCacheFlag) {
        String raw = urlInput.getText().toString().trim();
        if (raw.isEmpty() || !raw.startsWith("https://")) {
            Toast.makeText(this, "請輸入以 https:// 開頭的網址", Toast.LENGTH_SHORT).show();
            return null;
        }
        String gasUrl = gasUrlInput.getText().toString().trim();
        String gasToken = gasTokenInput.getText().toString().trim();
        if (!gasUrl.isEmpty() && !gasUrl.startsWith("https://")) {
            Toast.makeText(this, "GAS 網址需以 https:// 開頭", Toast.LENGTH_SHORT).show();
            return null;
        }
        long nextSeq = prefs.getLong(KEY_RELOAD_SEQ, 0) + 1;
        prefs.edit()
            .putString(KEY_URL, raw)
            .putString(KEY_GAS_URL, gasUrl)
            .putString(KEY_GAS_TOKEN, gasToken)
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
