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
const execFileAsync = promisify(execFile);

app.use(cors());
app.use(express.json({ limit: "5mb" }));

const PORT = process.env.PORT || 3000;
const MAX_FILE_SIZE = 100 * 1024 * 1024;

const uploadDir = path.join(os.tmpdir(), "rashd-uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: {
    fileSize: MAX_FILE_SIZE,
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

let building = false;

function safeName(value) {
  return String(value || "RASHD APP")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .trim()
    .slice(0, 40) || "RASHD APP";
}

function safeSlug(value) {
  const slug = String(value || "rashdapp")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 30);

  return slug || "rashdapp";
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function writeFile(filePath, content) {
  await fs.promises.mkdir(path.dirname(filePath), {
    recursive: true
  });

  await fs.promises.writeFile(filePath, content);
}

async function prepareHtml(file, assetsDir) {
  if (!file) {
    throw new Error("لم يتم إرسال ملف المشروع");
  }

  const ext = path.extname(file.originalname).toLowerCase();

  if (ext === ".html" || ext === ".htm") {
    await fs.promises.copyFile(
      file.path,
      path.join(assetsDir, "index.html")
    );
    return;
  }

  if (ext !== ".zip") {
    throw new Error("يجب رفع ملف HTML أو ZIP");
  }

  const { stdout } = await execFileAsync(
    "unzip",
    ["-Z1", file.path],
    { maxBuffer: 10 * 1024 * 1024 }
  );

  const entries = stdout.split(/\r?\n/).filter(Boolean);

  if (entries.length > 3000) {
    throw new Error("ملف ZIP يحتوي على عدد كبير جداً من الملفات");
  }

  for (const entry of entries) {
    const normalized = path.posix.normalize(
      entry.replace(/\\/g, "/")
    );

    if (
      normalized.startsWith("/") ||
      normalized === ".." ||
      normalized.startsWith("../") ||
      normalized.includes("/../")
    ) {
      throw new Error("ملف ZIP يحتوي على مسار غير آمن");
    }
  }

  if (!entries.includes("index.html")) {
    throw new Error(
      "يجب وضع index.html في المجلد الرئيسي داخل ZIP"
    );
  }

  await execFileAsync(
    "unzip",
    ["-q", file.path, "-d", assetsDir],
    { maxBuffer: 10 * 1024 * 1024 }
  );

  const indexPath = path.join(assetsDir, "index.html");

  if (!fs.existsSync(indexPath)) {
    throw new Error("لم يتم العثور على index.html");
  }
}

async function createAndroidProject(
  projectDir,
  appName,
  packageId,
  iconFile
) {
  const appDir = path.join(projectDir, "app");
  const assetsDir = path.join(appDir, "src", "main", "assets");
  const javaDir = path.join(
    appDir,
    "src",
    "main",
    "java",
    "com",
    "rashd",
    "builderapp"
  );

  await fs.promises.mkdir(assetsDir, { recursive: true });
  await fs.promises.mkdir(javaDir, { recursive: true });

  await writeFile(
    path.join(projectDir, "settings.gradle"),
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

rootProject.name = "RashdApp"
include(":app")
`
  );

  await writeFile(
    path.join(projectDir, "build.gradle"),
    `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`
  );

  await writeFile(
    path.join(projectDir, "gradle.properties"),
    `org.gradle.jvmargs=-Xmx768m -XX:MaxMetaspaceSize=384m
org.gradle.parallel=false
org.gradle.caching=true
android.useAndroidX=true
`
  );

  await writeFile(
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
        targetSdk 35
        versionCode 1
        versionName '1.0'
    }
}
`
  );

  await writeFile(
    path.join(appDir, "src", "main", "AndroidManifest.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:label="${escapeXml(appName)}"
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
</manifest>
`
  );

  await writeFile(
    path.join(javaDir, "MainActivity.java"),
    `package com.rashd.builderapp;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;

public class MainActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView webView = new WebView(this);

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
        super.onBackPressed();
    }
}
`
  );

  if (iconFile) {
    const drawableDir = path.join(
      appDir,
      "src",
      "main",
      "res",
      "drawable-nodpi"
    );

    await fs.promises.mkdir(drawableDir, { recursive: true });

    const iconPath = path.join(drawableDir, "icon.png");

    await execFileAsync("convert", [
      iconFile.path,
      "-resize",
      "512x512",
      iconPath
    ]);

    const manifestPath = path.join(
      appDir,
      "src",
      "main",
      "AndroidManifest.xml"
    );

    let manifest = await fs.promises.readFile(
      manifestPath,
      "utf8"
    );

    manifest = manifest.replace(
      'android:allowBackup="true"',
      'android:allowBackup="true" android:icon="@drawable/icon"'
    );

    await fs.promises.writeFile(manifestPath, manifest);
  }

  return assetsDir;
}
app.get("/", (req, res) => {
  res.json({
    name: "RASHD GAME BUILDER",
    status: "online",
    message: "Build server is running",
    maxUploadMB: 100
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    maxUploadMB: 100
  });
});

app.post(
  "/build",
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "icon", maxCount: 1 }
  ]),
  async (req, res) => {
    if (building) {
      return res.status(429).json({
        error: "يوجد تطبيق آخر قيد الإنشاء، حاول بعد قليل"
      });
    }

    building = true;

    const projectId = crypto.randomBytes(8).toString("hex");
    const projectDir = path.join(
      os.tmpdir(),
      "rashd-build-" + projectId
    );

    const uploadedFiles = [
      ...(req.files?.file || []),
      ...(req.files?.icon || [])
    ];

    let downloadStarted = false;

    async function cleanup() {
      if (!building) return;

      try {
        await fs.promises.rm(projectDir, {
          recursive: true,
          force: true
        });

        for (const file of uploadedFiles) {
          await fs.promises.rm(file.path, {
            force: true
          });
        }
      } catch (error) {
        console.error("Cleanup error:", error.message);
      }

      building = false;
    }

    try {
      const projectFile = req.files?.file?.[0];
      const iconFile = req.files?.icon?.[0];

      if (!projectFile) {
        throw new Error("لم يتم إرسال ملف HTML أو ZIP");
      }

      const appName = safeName(req.body.appName);
      const packageId = "com.rashd.apps." + safeSlug(appName);

      const assetsDir = await createAndroidProject(
        projectDir,
        appName,
        packageId,
        iconFile
      );

      await prepareHtml(projectFile, assetsDir);

      const appFolder = path.join(projectDir, "app");

      console.log("Starting Android build:", appName);

      const result = await execFileAsync(
        "gradle",
        [
          "--no-daemon",
          "--max-workers=1",
          "assembleDebug",
          "--stacktrace"
        ],
        {
          cwd: projectDir,
          timeout: 25 * 60 * 1000,
          maxBuffer: 12 * 1024 * 1024
        }
      );

      if (result.stdout) {
        console.log(result.stdout);
      }

      const apkPath = path.join(
        appFolder,
        "build",
        "outputs",
        "apk",
        "debug",
        "app-debug.apk"
      );

      if (!fs.existsSync(apkPath)) {
        throw new Error("انتهى البناء ولكن لم يتم العثور على ملف APK");
      }

      const downloadName = safeSlug(appName) + ".apk";

      downloadStarted = true;

      res.download(apkPath, downloadName, async (error) => {
        if (error) {
          console.error("Download error:", error.message);

          if (!res.headersSent) {
            res.status(500).json({
              error: "فشل إرسال ملف APK"
            });
          }
        }

        await cleanup();
      });

    } catch (error) {
      console.error("BUILD ERROR:", error);

      if (!res.headersSent) {
        res.status(500).json({
          error: "فشل إنشاء التطبيق",
          details: String(
            error.stderr || error.message || error
          ).slice(0, 5000)
        });
      }

      await cleanup();

    } finally {
      if (!downloadStarted) {
        await cleanup();
      }
    }
  }
);

app.use((error, req, res, next) => {
  console.error("SERVER ERROR:", error);

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        error: "حجم الملف أكبر من الحد المسموح به وهو 100 ميجابايت"
      });
    }

    return res.status(400).json({
      error: error.message
    });
  }

  res.status(400).json({
    error: error.message || "حدث خطأ في استقبال الملفات"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("RASHD GAME BUILDER server running on port " + PORT);
});
