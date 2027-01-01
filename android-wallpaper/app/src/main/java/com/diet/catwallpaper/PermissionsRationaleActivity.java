package com.diet.catwallpaper;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.LinearLayout;
import android.widget.TextView;

public class PermissionsRationaleActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#F2F2F0"));
        int pad = Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, 24, getResources().getDisplayMetrics()
        ));
        root.setPadding(pad, pad * 2, pad, pad);

        TextView t = new TextView(this);
        t.setText("Health Connect 權限說明");
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        t.setTextColor(Color.parseColor("#1C1816"));
        root.addView(t);

        TextView body = new TextView(this);
        body.setText(
            "\n本 App 僅讀取「步數」、「活動消耗熱量」與「運動紀錄」，"
            + "用於同步至你自行設定的 Google 試算表飲食紀錄系統，並在「今日」與「趨勢」頁面顯示。"
            + "\n\n資料不會傳送給任何第三方伺服器或用於廣告。"
        );
        body.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        body.setTextColor(Color.parseColor("#4A4743"));
        root.addView(body);

        setContentView(root);
    }
}
