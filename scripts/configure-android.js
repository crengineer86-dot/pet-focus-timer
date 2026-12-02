/**
 * Capacitor Android 프로젝트 생성/동기화 후 필수 권한과 백그라운드 오디오 WebView 설정을 자동 반영합니다.
 * - AndroidManifest.xml: POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM, WAKE_LOCK, VIBRATE
 * - MainActivity.java: setMediaPlaybackRequiresUserGesture(false) + 화면 꺼짐 시 <audio loop> 끊김 완화
 */
const fs = require("fs");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const manifestPath = path.join(rootDir, "android", "app", "src", "main", "AndroidManifest.xml");
const mainActivityPath = path.join(
  rootDir,
  "android",
  "app",
  "src",
  "main",
  "java",
  "com",
  "petfocustimer",
  "app",
  "MainActivity.java"
);

const REQUIRED_PERMISSIONS = [
  { name: "android.permission.POST_NOTIFICATIONS" },
  { name: "android.permission.SCHEDULE_EXACT_ALARM" },
  { name: "android.permission.WAKE_LOCK" },
  { name: "android.permission.VIBRATE" },
  { name: "android.permission.WRITE_EXTERNAL_STORAGE", maxSdkVersion: "28" }
];

function patchAndroidManifest() {
  if (!fs.existsSync(manifestPath)) {
    console.warn("[configure-android] AndroidManifest.xml을 찾을 수 없습니다:", manifestPath);
    return;
  }

  let xml = fs.readFileSync(manifestPath, "utf8");
  const missing = REQUIRED_PERMISSIONS.filter((perm) => !xml.includes(perm.name));

  if (missing.length > 0) {
    const lines = missing
      .map((perm) =>
        perm.maxSdkVersion
          ? `    <uses-permission android:name="${perm.name}" android:maxSdkVersion="${perm.maxSdkVersion}" />`
          : `    <uses-permission android:name="${perm.name}" />`
      )
      .join("\n");
    xml = xml.replace("<application", `${lines}\n\n    <application`);
    fs.writeFileSync(manifestPath, xml, "utf8");
    console.log("[configure-android] AndroidManifest.xml 권한 추가:", missing.map((p) => p.name).join(", "));
  } else {
    console.log("[configure-android] AndroidManifest.xml 필수 권한 이미 적용됨");
  }
}

function patchMainActivity() {
  if (!fs.existsSync(mainActivityPath)) {
    console.warn("[configure-android] MainActivity.java를 찾을 수 없습니다:", mainActivityPath);
    return;
  }

  const desiredSource = `package com.petfocustimer.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    private boolean nativeBridgeAttached = false;
    @Override
    protected void attachBaseContext(Context newBase) {
        // OS 글자 크기 설정이 앱 레이아웃으로 유입되지 않도록 fontScale을 1.0f로 원천 고정
        Configuration config = new Configuration(newBase.getResources().getConfiguration());
        config.fontScale = 1.0f;
        Context fixedContext = newBase.createConfigurationContext(config);
        super.attachBaseContext(fixedContext);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        if (newConfig != null && newConfig.fontScale != 1.0f) {
            newConfig.fontScale = 1.0f;
        }
        super.onConfigurationChanged(newConfig);
        configureSystemBars();
        configureWebView();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        configureWebView();
    }

    @Override
    public void onStart() {
        super.onStart();
        configureSystemBars();
        configureWebView();
    }

    private void configureSystemBars() {
        Window window = getWindow();
        if (window == null) return;

        // 밝은 아이보리 배경(#FEF9F1)에 맞춰 상태바·내비게이션바 배경과 어두운 시스템 아이콘 적용
        int ivoryColor = Color.parseColor("#FEF9F1");
        window.setStatusBarColor(ivoryColor);
        window.setNavigationBarColor(ivoryColor);

        // Edge-to-Edge 일관 처리 후 루트 컨테이너에 시스템 바·노치 인셋 패딩을 직접 부여해 헤더 가림 방지
        WindowCompat.setDecorFitsSystemWindows(window, false);
        View decorView = window.getDecorView();
        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(window, decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(true);
            insetsController.setAppearanceLightNavigationBars(true);
        }

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(ivoryColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }
    }

    private void configureWebView() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            // 시스템 글자 배율 원천 차단
            settings.setTextZoom(100);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            if (!nativeBridgeAttached) {
                webView.addJavascriptInterface(new PetFocusNativeBridge(this), "PetFocusNative");
                nativeBridgeAttached = true;
            }
        }
    }

    private static class PetFocusNativeBridge {
        private final MainActivity activity;

        PetFocusNativeBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void vibrate(int durationMs) {
            int ms = Math.max(10, Math.min(400, durationMs));
            try {
                Vibrator vibrator = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    if (vm != null) {
                        vibrator = vm.getDefaultVibrator();
                    }
                } else {
                    vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (vibrator != null && vibrator.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        vibrator.vibrate(ms);
                    }
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String saveAndShareDiaryImage(String base64Png, String fileName, String shareText) {
            try {
                if (base64Png == null || base64Png.isEmpty()) {
                    return "{\\"saved\\":false,\\"shared\\":false,\\"error\\":\\"empty_image\\"}";
                }
                String cleanBase64 = base64Png;
                int commaIdx = cleanBase64.indexOf(',');
                if (commaIdx >= 0) {
                    cleanBase64 = cleanBase64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                if (bytes == null || bytes.length < 256) {
                    return "{\\"saved\\":false,\\"shared\\":false,\\"error\\":\\"invalid_png\\"}";
                }
                String safeName = (fileName != null && !fileName.trim().isEmpty())
                    ? fileName.trim()
                    : ("pet-focus-diary-" + System.currentTimeMillis() + ".png");
                if (!safeName.endsWith(".png")) {
                    safeName = safeName + ".png";
                }

                Uri savedUri = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/PetFocusTimer");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);

                    ContentResolver resolver = activity.getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return "{\\"saved\\":false,\\"shared\\":false,\\"error\\":\\"mediastore_insert_failed\\"}";
                    }
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) {
                            return "{\\"saved\\":false,\\"shared\\":false,\\"error\\":\\"stream_open_failed\\"}";
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    resolver.update(uri, values, null, null);
                    savedUri = uri;
                } else {
                    File picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    File appDir = new File(picturesDir, "PetFocusTimer");
                    if (!appDir.exists()) {
                        appDir.mkdirs();
                    }
                    File outFile = new File(appDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(activity, new String[] { outFile.getAbsolutePath() }, new String[] { "image/png" }, null);
                    savedUri = Uri.fromFile(outFile);
                }

                boolean shareLaunched = false;
                if (savedUri != null) {
                    final Uri shareUri = savedUri;
                    final String caption = shareText != null ? shareText : "오늘의 한 줄 그림일기";
                    activity.runOnUiThread(() -> {
                        try {
                            Intent shareIntent = new Intent(Intent.ACTION_SEND);
                            shareIntent.setType("image/png");
                            shareIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
                            shareIntent.putExtra(Intent.EXTRA_TEXT, caption);
                            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            activity.startActivity(Intent.createChooser(shareIntent, "그림일기 카드 공유"));
                        } catch (Exception ignored) {}
                    });
                    shareLaunched = true;
                }
                return "{\\"saved\\":true,\\"shared\\":" + shareLaunched + "}";
            } catch (Exception e) {
                String msg = e.getMessage() != null ? e.getMessage().replace("\\"", "'") : "save_failed";
                return "{\\"saved\\":false,\\"shared\\":false,\\"error\\":\\"" + msg + "\\"}";
            }
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // 화면 꺼짐/백그라운드 전환 시 WebView의 <audio loop> 환경음이 즉시 정지되지 않도록 유지
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.onResume();
            webView.resumeTimers();
        }
    }
}
`;

  fs.writeFileSync(mainActivityPath, desiredSource, "utf8");
  console.log("[configure-android] MainActivity.java fontScale=1.0, textZoom=100, 시스템 바 인셋 및 백그라운드 오디오 설정 적용 완료");
}

patchAndroidManifest();
patchMainActivity();
