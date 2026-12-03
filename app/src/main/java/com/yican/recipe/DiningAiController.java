package com.yican.recipe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.webkit.WebView;

import org.json.JSONObject;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Native side of the offline page bridge. Credentials are never included in callbacks. */
final class DiningAiController {
    private final Activity activity;
    private final WebView webView;
    private final AiSecureStore store;
    private final AiProvider provider;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();
    private final ConcurrentHashMap<String, Task> tasks = new ConcurrentHashMap<>();
    private volatile boolean destroyed;

    private static final class Task {
        final String id;final AiProvider.Cancellation cancellation = new AiProvider.Cancellation();final AtomicBoolean finished = new AtomicBoolean();
        AlertDialog dialog;
        Task(String id) { this.id = id; }
    }

    DiningAiController(Activity activity, WebView webView) { this(activity, webView, new AiOpenAiProvider(new AiHttpTransport())); }
    DiningAiController(Activity activity, WebView webView, AiProvider provider) { this.activity = activity;this.webView = webView;this.store = new AiSecureStore(activity);this.provider = provider; }

    void openSettings() { activity.runOnUiThread(() -> { if (!destroyed && !activity.isFinishing()) activity.startActivity(new Intent(activity, AiSettingsActivity.class)); }); }

    void summarize(String requestId, String sourceText, String sourceUrl) {
        if (destroyed) return;
        String id = requestId == null ? "" : requestId.trim();
        if (id.isEmpty() || id.length() > 128) { send(id, AiProvider.AiResult.error("invalid_input"));return; }
        try { AiPolicy.validateSource(sourceText, sourceUrl); }
        catch (IllegalArgumentException error) { send(id, AiProvider.AiResult.error("invalid_input"));return; }
        activity.runOnUiThread(() -> {
            if (destroyed || activity.isFinishing()) return;
            if (!tasks.isEmpty()) { send(id, new AiProvider.AiResult("busy", "已有AI任务，请先取消或等待完成", null));return; }
            final AiPolicy.Config config;
            try { config = store.load(); }
            catch (Exception error) { send(id, AiProvider.AiResult.error("invalid_configuration"));return; }
            String block = AiPolicy.requestBlockReason(config);
            if (block != null) { send(id, AiProvider.AiResult.error(block));return; }
            Task task = new Task(id);tasks.put(id, task);
            task.dialog = new AlertDialog.Builder(activity).setTitle("使用自己的API整理探店？")
                    .setMessage("将发送至：" + AiPolicy.endpoint(config.baseUrl).getHost() + "\n\n将上传本次字幕、文案或截图识别文字，可能消耗你的API余额或额度。不会上传菜谱库、收藏、个人备注或当前位置。结果需要你确认，不会自动保存为正式餐厅。")
                    .setNegativeButton("取消", (dialog, which) -> cancel(id)).setPositiveButton("确认整理", (dialog, which) -> run(task, config, sourceText, sourceUrl)).create();
            task.dialog.setOnCancelListener(dialog -> cancel(id));task.dialog.show();
            send(id, new AiProvider.AiResult("awaiting_confirmation", "请确认本次资料上传与API额度使用", null));
        });
    }

    private void run(Task task, AiPolicy.Config config, String text, String url) {
        if (task.finished.get() || destroyed) return;
        send(task.id, new AiProvider.AiResult("processing", "正在整理探店资料…", null));
        java.util.concurrent.ScheduledFuture<?> deadline = timer.schedule(() -> task.cancellation.cancel(true), AiPolicy.TASK_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        executor.execute(() -> {
            AiProvider.AiResult result = provider.summarize(config, text, url, task.cancellation);deadline.cancel(false);
            complete(task, result);
        });
    }

    void cancel(String requestId) {
        Task task = tasks.get(requestId);
        if (task == null) return;
        task.cancellation.cancel();
        activity.runOnUiThread(() -> { if (task.dialog != null) task.dialog.dismiss(); });
        complete(task, task.cancellation.result());
    }

    private void complete(Task task, AiProvider.AiResult result) {
        if (!task.finished.compareAndSet(false, true)) return;
        tasks.remove(task.id, task);send(task.id, result);
    }

    private void send(String id, AiProvider.AiResult result) {
        if (destroyed) return;
        try {
            JSONObject payload = new JSONObject().put("requestId", id).put("status", result.status).put("message", result.message);
            if (result.draft != null) payload.put("draft", result.draft);
            String value = payload.toString();
            activity.runOnUiThread(() -> { if (!destroyed && !activity.isFinishing() && !activity.isDestroyed()) webView.evaluateJavascript("window.YiCanNative&&window.YiCanNative.onDiningAiResult&&window.YiCanNative.onDiningAiResult(" + value + ");", null); });
        } catch (Exception ignored) { /* Do not log prompts, credentials, or arbitrary server responses. */ }
    }

    void destroy() {
        destroyed = true;
        for (Task task : tasks.values()) { task.cancellation.cancel();activity.runOnUiThread(() -> { if (task.dialog != null) task.dialog.dismiss(); }); }
        tasks.clear();executor.shutdownNow();timer.shutdownNow();
    }
}
