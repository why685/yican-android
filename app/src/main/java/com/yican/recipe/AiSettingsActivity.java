package com.yican.recipe;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/** Private, native settings page. The actual credential never returns to the WebView. */
public final class AiSettingsActivity extends Activity {
    private static final int PAPER = Color.rgb(251, 247, 240), RED = Color.rgb(171, 55, 39), INK = Color.rgb(50, 39, 31);
    private AiSecureStore store;
    private AiPolicy.Config saved = AiPolicy.Config.empty();
    private Switch enabled;
    private EditText base, model, secret;
    private TextView status;
    private Button test, cancel, saveButton, clearButton;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();
    private volatile AiProvider.Cancellation pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        getWindow().setStatusBarColor(PAPER);getWindow().setNavigationBarColor(PAPER);
        store = new AiSecureStore(this);
        boolean restored = true;
        try { saved = store.load(); } catch (Exception error) { restored = false; }
        LinearLayout root = new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(PAPER);
        root.setPadding(dp(16), dp(12), dp(16), dp(12));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(dp(16) + insets.getSystemWindowInsetLeft(), dp(12) + insets.getSystemWindowInsetTop(), dp(16) + insets.getSystemWindowInsetRight(), dp(12) + insets.getSystemWindowInsetBottom());
            return insets;
        });
        LinearLayout header = new LinearLayout(this);header.setGravity(android.view.Gravity.CENTER_VERTICAL);
        Button back = button("‹ 返回", false);back.setOnClickListener(view -> finish());header.addView(back);
        TextView title = text("AI设置", 21);title.setTypeface(null, Typeface.BOLD);header.addView(title);root.addView(header);
        ScrollView scroll = new ScrollView(this);scroll.setFillViewport(true);root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        LinearLayout form = new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);scroll.addView(form);
        TextView intro = text("使用自己的DeepSeek或兼容接口。默认关闭；保存不会发起请求。", 14);intro.setPadding(0, dp(12), 0, dp(12));form.addView(intro);
        enabled = new Switch(this);enabled.setText("启用AI整理");enabled.setTextColor(INK);enabled.setChecked(saved.enabled);enabled.setMinHeight(dp(48));form.addView(enabled);
        base = field(form, "API基础地址", saved.baseUrl, "https://api.deepseek.com", false);
        model = field(form, "模型名称", saved.model, "按服务商实际可用模型填写", false);
        secret = field(form, "API Key", "", saved.key.isEmpty() ? "尚未配置" : "已加密保存，留空保留原Key", true);
        TextView privacy = text("Key仅加密保存在本机，不进入导出或系统备份。替换Key请直接输入新值；如更换接口地址，请确认你信任该服务。", 13);privacy.setPadding(0, dp(8), 0, dp(10));form.addView(privacy);
        clearButton = button("清除API Key", false);clearButton.setOnClickListener(view -> new AlertDialog.Builder(this).setTitle("清除API Key？").setMessage("会同时关闭AI整理，保留接口地址与模型名称。").setNegativeButton("取消", null).setPositiveButton("清除", (dialog, which) -> clearKey()).show());form.addView(clearButton);
        status = text(restored ? (saved.enabled ? "AI已启用；仅主动操作时调用" : "AI已关闭") : "原配置无法解密或已失效，请重新填写并保存", 14);status.setPadding(0, dp(14), 0, dp(14));status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);form.addView(status);
        cancel = button("取消测试", false);cancel.setVisibility(View.GONE);cancel.setOnClickListener(view -> { if (pending != null) pending.cancel(); });form.addView(cancel);
        LinearLayout actions = new LinearLayout(this);
        saveButton = button("保存配置", true);saveButton.setOnClickListener(view -> save());test = button("测试连接", false);test.setOnClickListener(view -> confirmTest());
        actions.addView(saveButton, new LinearLayout.LayoutParams(0, -2, 1));actions.addView(test, new LinearLayout.LayoutParams(0, -2, 1));root.addView(actions);
        setContentView(root);
    }

    private EditText field(LinearLayout form, String label, String value, String hint, boolean password) {
        TextView caption = text(label, 14);caption.setPadding(0, dp(13), 0, dp(4));form.addView(caption);
        EditText input = new EditText(this);input.setSingleLine(true);input.setTextSize(15);input.setTextColor(INK);input.setText(value);input.setHint(hint);input.setMinHeight(dp(48));
        input.setInputType(password ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setBackground(background(Color.WHITE));input.setPadding(dp(12), dp(8), dp(12), dp(8));
        if (Build.VERSION.SDK_INT >= 26) input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        input.setSaveEnabled(!password);input.setId(View.generateViewId());caption.setLabelFor(input.getId());form.addView(input);return input;
    }

    private AiPolicy.Config read() {
        String replacement = secret.getText().toString().trim();
        AiPolicy.Config config = new AiPolicy.Config(enabled.isChecked(), base.getText().toString(), model.getText().toString(), replacement.isEmpty() ? saved.key : replacement);
        AiPolicy.validateForSave(config);return config;
    }

    private void save() {
        try { AiPolicy.Config config = read();store.save(config);saved = config;secret.setText("");secret.setHint(saved.key.isEmpty() ? "尚未配置" : "已加密保存，留空保留原Key");status.setText("配置已保存，没有发起网络请求"); }
        catch (IllegalArgumentException error) { status.setText(error.getMessage()); }
        catch (Exception error) { status.setText("无法加密保存，请重新填写或稍后重试"); }
    }

    private void clearKey() {
        if (pending != null) pending.cancel();
        try { AiPolicy.Config cleared = new AiPolicy.Config(false, saved.baseUrl, saved.model, "");store.save(cleared);saved = cleared;secret.setText("");secret.setHint("尚未配置");enabled.setChecked(false);status.setText("Key已清除，AI已关闭"); }
        catch (Exception error) { status.setText("Key清除失败，请稍后重试"); }
    }

    private void confirmTest() {
        if (pending != null) return;
        final AiPolicy.Config config;
        try { config = read(); } catch (IllegalArgumentException error) { status.setText(error.getMessage());return; }
        String block = AiPolicy.requestBlockReason(config);
        if (block != null) { status.setText(AiProvider.AiResult.error(block).message);return; }
        new AlertDialog.Builder(this).setTitle("使用自己的API测试连接？").setMessage("将发送至：" + AiPolicy.endpoint(config.baseUrl).getHost() + "\n\n会发送一条简短测试消息，可能消耗你的API余额或额度。不会自动保存表单或反复重试。").setNegativeButton("取消", null).setPositiveButton("确认测试", (dialog, which) -> startTest(config)).show();
    }

    private void startTest(AiPolicy.Config config) {
        AiProvider.Cancellation cancellation = new AiProvider.Cancellation();pending = cancellation;setTesting(true);status.setText("正在测试连接…");
        java.util.concurrent.ScheduledFuture<?> deadline = timer.schedule(() -> cancellation.cancel(true), AiPolicy.TASK_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        executor.execute(() -> {
            AiProvider.AiResult result = new AiOpenAiProvider(new AiHttpTransport()).testConnection(config, cancellation);deadline.cancel(false);
            runOnUiThread(() -> { if (isFinishing() || isDestroyed()) return;pending = null;setTesting(false);status.setText(result.message); });
        });
    }

    private void setTesting(boolean running) {
        test.setEnabled(!running);saveButton.setEnabled(!running);clearButton.setEnabled(!running);
        base.setEnabled(!running);model.setEnabled(!running);secret.setEnabled(!running);enabled.setEnabled(!running);
        cancel.setVisibility(running ? View.VISIBLE : View.GONE);
    }

    private TextView text(String value, int size) { TextView view = new TextView(this);view.setText(value);view.setTextSize(size);view.setTextColor(INK);return view; }
    private Button button(String value, boolean primary) { Button button = new Button(this);button.setText(value);button.setAllCaps(false);button.setTextSize(14);button.setTextColor(primary ? Color.WHITE : RED);button.setBackground(background(primary ? RED : Color.rgb(244, 232, 219)));button.setMinHeight(dp(48));return button; }
    private GradientDrawable background(int color) { GradientDrawable drawable = new GradientDrawable();drawable.setColor(color);drawable.setCornerRadius(dp(12));return drawable; }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    @Override protected void onDestroy() { if (pending != null) pending.cancel();executor.shutdownNow();timer.shutdownNow();super.onDestroy(); }
}
