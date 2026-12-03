const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");

const app = express();
const run = promisify(execFile);

const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = "/tmp/rashd-uploads";

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const upload = multer({
  dest: UPLOAD_DIR,
  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 2
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "file") {
      const ext = path.extname(file.originalname).toLowerCase();

      if ([".html", ".htm", ".zip"].includes(ext)) {
        return cb(null, true);
      }

      return cb(new Error("ارفع ملف HTML أو ZIP فقط"));
    }

    if (file.fieldname === "icon") {
      const ext = path.extname(file.originalname).toLowerCase();

      if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
        return cb(null, true);
      }

      return cb(new Error("صيغة الأيقونة غير مدعومة"));
    }

    cb(new Error("حقل رفع غير معروف"));
  }
});

function safeName(value) {
  return String(value || "RASHD APP")
    .replace(/[<>&"']/g, "")
    .trim()
    .slice(0, 40) || "RASHD APP";
}

function safeSlug(value) {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 15);

  const hash = crypto
    .createHash("sha256")
    .update(String(value))
    .digest("hex")
    .slice(0, 8);

  return "app" + (slug || "rashd") + hash;
}

function removeFile(file) {
  if (!file) return;

  try {
    fs.unlinkSync(file.path);
  } catch (e) {}
}

function makeProjectFiles(root, appName, packageId, hasIcon) {
  const appDir = path.join(root, "app");

  const mainDir = path.join(
    appDir,
    "src",
    "main"
  );

  const javaDir = path.join(
    mainDir,
    "java",
    "com",
    "rashd",
    "builderapp"
  );

  const assetsDir = path.join(mainDir, "assets");
  const resourceDir = path.join(
    mainDir,
    "res",
    "drawable-nodpi"
  );

  fs.mkdirSync(javaDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(resourceDir, { recursive: true });

  fs.writeFileSync(
    path.join(root, "settings.gradle"),
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "RashdBuilder"
include(":app")
`
  );

  fs.writeFileSync(
    path.join(root, "build.gradle"),
    `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`
  );

  fs.writeFileSync(
    path.join(root, "gradle.properties"),
    `org.gradle.jvmargs=-Xmx768m -Dfile.encoding=UTF-8
org.gradle.workers.max=1
org.gradle.parallel=false
org.gradle.daemon=false
android.useAndroidX=true
`
  );

  fs.writeFileSync(
    path.join(appDir, "build.gradle"),
    `plugins {
    id 'com.android.application'
}

android {
    namespace 'com.rashd.builderapp'
    compileSdk 35

    defaultConfig {
        applicationId '${packageId}'
        minSdk 23
        targetSdk 28
        versionCode 1
        versionName '1.0'
    }
}
`
  );

  const iconAttribute = hasIcon
    ? 'android:icon="@drawable/icon"'
    : 'android:icon="@android:drawable/sym_def_app_icon"';

  const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:label="${appName}"
        ${iconAttribute}
        android:theme="@android:style/Theme.Material.Light.NoActionBar"
        android:usesCleartextTraffic="true">

        <activity
            android:name=".MainActivity"
            android:exported="true">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

        </activity>
    </application>

</manifest>`;

  fs.writeFileSync(
    path.join(mainDir, "AndroidManifest.xml"),
    manifest
  );

  const javaCode = `package com.rashd.builderapp;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;

public class MainActivity extends Activity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());

        setContentView(webView);

        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}`;

  fs.writeFileSync(
    path.join(javaDir, "MainActivity.java"),
    javaCode
  );

  return {
    assetsDir,
    resourceDir
  };
}

async function prepareHtml(file, assetsDir) {
  const extension = path.extname(file.originalname).toLowerCase();

  if (extension === ".html" || extension === ".htm") {
    fs.copyFileSync(
      file.path,
      path.join(assetsDir, "index.html")
    );

    return;
  }

  const result = await run(
    "unzip",
    ["-Z1", file.path],
    { timeout: 30000 }
  );

  const entries = result.stdout
    .split(/\r?\n/)
    .filter(Boolean);

  for (const entry of entries) {
    const normalized = entry.replace(/\\/g, "/");

    if (
      normalized.startsWith("/") ||
      /^[a-zA-Z]:/.test(normalized) ||
      normalized.split("/").includes("..")
    ) {
      throw new Error("ملف ZIP يحتوي على مسار غير آمن");
    }
  }

  await run(
    "unzip",
    ["-q", file.path, "-d", assetsDir],
    { timeout: 60000 }
  );

  if (!fs.existsSync(path.join(assetsDir, "index.html"))) {
    throw new Error(
      "ضع index.html في المجلد الرئيسي داخل ZIP"
    );
  }
  }
app.get("/", (req, res) => {
  res.json({
    name: "RASHD GAME BUILDER",
    status: "online",
    engine: "Android APK Builder",
    message: "Build server is running"
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    engine: "ready"
  });
});

let building = false;

app.post(
  "/build",
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "icon", maxCount: 1 }
  ]),
  async (req, res) => {
    const htmlFile = req.files?.file?.[0];
    const iconFile = req.files?.icon?.[0];

    let workDir;
    let cleaned = false;

    function cleanup() {
      if (cleaned) return;
      cleaned = true;

      if (workDir) {
        try {
          fs.rmSync(workDir, {
            recursive: true,
            force: true
          });
        } catch (e) {}
      }

      removeFile(htmlFile);
      removeFile(iconFile);
    }

    if (building) {
      cleanup();

      return res.status(429).json({
        error: "هناك عملية بناء أخرى جارية. انتظر ثم حاول مجددًا."
      });
    }

    if (!htmlFile) {
      cleanup();

      return res.status(400).json({
        error: "لم يتم إرسال ملف HTML أو ZIP"
      });
    }

    building = true;

    try {
      const appName = safeName(req.body.appName);
      const appType = req.body.appType === "game"
        ? "GAME"
        : "APP";

      const packageId = "com.rashd.apps." +
        safeSlug(appName);

      workDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "rashd-build-")
      );

      const project = makeProjectFiles(
        workDir,
        appName,
        packageId,
        Boolean(iconFile)
      );

      await prepareHtml(
        htmlFile,
        project.assetsDir
      );

      if (iconFile) {
        await run(
          "convert",
          [
            iconFile.path,
            "-strip",
            "-resize", "512x512",
            "-gravity", "center",
            "-background", "none",
            "-extent", "512x512",
            path.join(project.resourceDir, "icon.png")
          ],
          { timeout: 30000 }
        );
      }

      console.log("Starting APK build:", appName);

      await run(
        "gradle",
        ["--no-daemon", "--max-workers=1", "assembleDebug"],
        {
          cwd: workDir,
          timeout: 600000,
          maxBuffer: 10 * 1024 * 1024
        }
      );

      const apkPath = path.join(
        workDir,
        "app",
        "build",
        "outputs",
        "apk",
        "debug",
        "app-debug.apk"
      );

      if (!fs.existsSync(apkPath)) {
        throw new Error("لم يتم العثور على ملف APK الناتج");
      }

      const outputName = "RASHD-" + appType + ".apk";

      res.download(
        apkPath,
        outputName,
        (error) => {
          if (error) {
            console.error("DOWNLOAD ERROR:", error.message);
          }

          cleanup();
        }
      );

    } catch (error) {
      console.error("BUILD ERROR:", error.message);
      console.error(error.stderr || error.stack || "");

      cleanup();

      if (!res.headersSent) {
        res.status(500).json({
          error: error.message || "فشل بناء APK",
          details: String(
            error.stderr || error.stack || ""
          ).slice(-2500)
        });
      }

    } finally {
      building = false;
    }
  }
);

app.use((error, req, res, next) => {
  console.error("SERVER ERROR:", error.message);

  if (!res.headersSent) {
    res.status(400).json({
      error: error.message || "حدث خطأ في إرسال الملفات"
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    "RASHD GAME BUILDER running on port " + PORT
  );
});
