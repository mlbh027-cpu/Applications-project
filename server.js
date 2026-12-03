server.js

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");

const app = express();
const run = promisify(execFile);

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const upload = multer({
  dest: "/tmp/rashd-uploads",
  limits: {
    fileSize: 20 * 1024 * 1024
  }
});

app.get("/", (req, res) => {
  res.json({
    name: "RASHD GAME BUILDER",
    status: "online",
    message: "APK Build Server"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

function xmlSafe(value) {
  return String(value || "RASHD APP")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .slice(0, 40);
}

app.post(
  "/build",
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "icon", maxCount: 1 }
  ]),
  async (req, res) => {
    let workDir;

    try {
      const htmlFile = req.files?.file?.[0];
      const iconFile = req.files?.icon?.[0];

      if (!htmlFile) {
        return res.status(400).json({
          error: "لم يتم إرسال ملف HTML"
        });
      }

      const html = fs.readFileSync(htmlFile.path, "utf8");

      if (!html.trim() || !/<html|<!doctype|<body|<script/i.test(html)) {
        return res.status(400).json({
          error: "الملف لا يبدو أنه صفحة HTML صحيحة"
        });
      }

      const appName = xmlSafe(req.body.appName);
      const appType = req.body.appType || "app";

      workDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "rashd-build-")
      );

      const appDir = path.join(workDir, "app");
      const assetsDir = path.join(appDir, "src/main/assets");
      const javaDir = path.join(
        appDir,
        "src/main/java/com/rashd/builderapp"
      );
      const resDir = path.join(
        appDir,
        "src/main/res/drawable-nodpi"
      );

      fs.mkdirSync(assetsDir, { recursive: true });
      fs.mkdirSync(javaDir, { recursive: true });
      fs.mkdirSync(resDir, { recursive: true });

      fs.writeFileSync(
        path.join(assetsDir, "index.html"),
        html
      );

      fs.writeFileSync(
        path.join(workDir, "settings.gradle"),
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
        path.join(workDir, "build.gradle"),
        `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`
      );

      fs.writeFileSync(
        path.join(workDir, "gradle.properties"),
        `org.gradle.jvmargs=-Xmx1536m -Dfile.encoding=UTF-8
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
        applicationId 'com.rashd.builderapp'
        minSdk 23
        targetSdk 28
        versionCode 1
        versionName '1.0'
    }
}
`
      );

      const iconLine = iconFile
        ? 'android:icon="@drawable/icon"'
        : "";

      const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:label="${appName}"
        ${iconLine}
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

      fs.mkdirSync(path.join(appDir, "src/main"), {
        recursive: true
      });

      fs.writeFileSync(
        path.join(appDir, "src/main/AndroidManifest.xml"),
        manifest
      );

      const javaCode = `package com.rashd.builderapp;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView web = new WebView(this);
        WebSettings settings = web.getSettings();

        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);

        web.setWebViewClient(new WebViewClient());
        setContentView(web);

        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public void onBackPressed() {
        WebView web = (WebView) findViewById(android.R.id.content)
            .getRootView();

        super.onBackPressed();
    }
}`;

      fs.writeFileSync(
        path.join(javaDir, "MainActivity.java"),
        javaCode
      );

      if (iconFile) {
        await run("convert", [
          iconFile.path,
          "-resize", "512x512",
          path.join(resDir, "icon.png")
        ]);
      }

      await run(
        "gradle",
        ["--no-daemon", "assembleDebug"],
        {
          cwd: workDir,
          timeout: 600000,
          maxBuffer: 10 * 1024 * 1024
        }
      );

      const apkPath = path.join(
        appDir,
        "build/outputs/apk/debug/app-debug.apk"
      );

      if (!fs.existsSync(apkPath)) {
        throw new Error("لم يتم العثور على ملف APK بعد البناء");
      }

      res.download(
        apkPath,
        "RASHD-" + (appType === "game" ? "GAME" : "APP") + ".apk",
        () => {
          cleanup();
        }
      );

      function cleanup() {
        try {
          fs.rmSync(workDir, { recursive: true, force: true });
        } catch (e) {}

        try {
          fs.unlinkSync(htmlFile.path);
        } catch (e) {}

        if (iconFile) {
          try {
            fs.unlinkSync(iconFile.path);
          } catch (e) {}
        }
      }

      res.on("close", cleanup);

    } catch (error) {
      console.error("BUILD ERROR:", error);

      if (workDir) {
        fs.rmSync(workDir, { recursive: true, force: true });
      }

      const htmlFile = req.files?.file?.[0];
      const iconFile = req.files?.icon?.[0];

      [htmlFile, iconFile].forEach(file => {
        if (file) {
          try {
            fs.unlinkSync(file.path);
          } catch (e) {}
        }
      });

      if (!res.headersSent) {
        res.status(500).json({
          error: "فشل بناء APK. تحقق من سجلات الخادم في Render."
        });
      }
    }
  }
);

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("RASHD GAME BUILDER running on port " + PORT);
});
