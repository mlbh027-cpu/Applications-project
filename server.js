
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");

const app = express();
const execute = promisify(execFile);

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const BUILDS = path.join(ROOT, "builds");

fs.mkdirSync(BUILDS, { recursive: true });

app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(ROOT, "public")));
app.use("/downloads", express.static(BUILDS));

function escapeXML(value) {
  return String(value).replace(/[<>&"']/g, char => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;"
  }[char]));
}

function saveImage(data, destination) {
  if (!data) return null;

  const match = data.match(
    /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match) {
    throw new Error("صيغة الصورة غير مدعومة");
  }

  const extension = match[1] === "jpeg" ? "jpg" : match[1];
  const file = destination + "." + extension;

  fs.writeFileSync(
    file,
    Buffer.from(match[2], "base64")
  );

  return file;
}

app.get("/health", (req, res) => {
  res.json({
    status: "RASHD server is running",
    success: true
  });
});

app.post("/api/build", async (req, res) => {
  let project = null;

  try {
    const { name, code, background, icon } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof code !== "string" ||
      !code.trim()
    ) {
      return res.status(400).json({
        error: "أدخل اسم التطبيق وكود HTML"
      });
    }

    if (name.length > 60 || code.length > 3000000) {
      return res.status(413).json({
        error: "حجم المشروع أكبر من الحد المسموح"
      });
    }

    const id = crypto.randomBytes(10).toString("hex");

    project = path.join(BUILDS, "project-" + id);

    const appDir = path.join(project, "app");
    const main = path.join(appDir, "src/main");
    const assets = path.join(main, "assets");
    const javaDir = path.join(
      main,
      "java/com/rashd/game"
    );
    const drawable = path.join(main, "res/drawable");

    fs.mkdirSync(assets, { recursive: true });
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(drawable, { recursive: true });

    let finalCode = code;

    if (background) {
      const bgFile = saveImage(
        background,
        path.join(assets, "background")
      );

      const bgName = path.basename(bgFile);

      const css = `
<style>
html,body {
 background-image:url('${bgName}') !important;
 background-size:cover !important;
 background-position:center !important;
 background-attachment:fixed !important;
}
</style>`;

      if (/<\/head>/i.test(finalCode)) {
        finalCode = finalCode.replace(
          /<\/head>/i,
          css + "</head>"
        );
      } else {
        finalCode = css + finalCode;
      }
    }

    fs.writeFileSync(
      path.join(assets, "index.html"),
      finalCode
    );

    let iconReference = "";

    if (icon) {
      const iconFile = saveImage(
        icon,
        path.join(drawable, "ic_launcher")
      );

      const extension = path.extname(iconFile);

      fs.renameSync(
        iconFile,
        path.join(drawable, "ic_launcher" + extension)
      );

      iconReference = '@drawable/ic_launcher';
    }

    const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
<application
 android:label="${escapeXML(name.trim())}"
 android:theme="@android:style/Theme.Material.Light.NoActionBar"
 ${iconReference ? `android:icon="${iconReference}"` : ""}>
<activity
 android:name=".MainActivity"
 android:exported="true">
<intent-filter>
<action android:name="android.intent.action.MAIN"/>
<category android:name="android.intent.category.LAUNCHER"/>
</intent-filter>
</activity>
</application>
</manifest>`;

    fs.writeFileSync(
      path.join(main, "AndroidManifest.xml"),
      manifest
    );

    const java = `package com.rashd.game;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;

public class MainActivity extends Activity {

 @Override
 protected void onCreate(Bundle state) {
  super.onCreate(state);

  WebView web = new WebView(this);

  WebSettings settings = web.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(true);

  web.setWebViewClient(new WebViewClient());
  web.setWebChromeClient(new WebChromeClient());

  setContentView(web);

  web.loadUrl("file:///android_asset/index.html");
 }
}`;

    fs.writeFileSync(
      path.join(javaDir, "MainActivity.java"),
      java
    );

    fs.writeFileSync(
      path.join(project, "settings.gradle"),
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
rootProject.name = "RashdGame"
include(":app")
`
    );

    fs.writeFileSync(
      path.join(project, "build.gradle"),
      `plugins {
 id 'com.android.application' version '8.5.2' apply false
}`
    );

    fs.writeFileSync(
      path.join(appDir, "build.gradle"),
      `plugins {
 id 'com.android.application'
}

android {
 namespace 'com.rashd.game'
 compileSdk 35

 defaultConfig {
  applicationId 'com.rashd.game'
  minSdk 23
  targetSdk 35
  versionCode 1
  versionName '1.0'
 }
}`
    );

    await execute(
      process.env.GRADLE_PATH || "gradle",
      ["--no-daemon", "assembleDebug"],
      {
        cwd: project,
        timeout: 300000,
        maxBuffer: 5 * 1024 * 1024
      }
    );

    const apk = path.join(
      appDir,
      "build/outputs/apk/debug/app-debug.apk"
    );

    if (!fs.existsSync(apk)) {
      throw new Error("لم يتم العثور على ملف APK");
    }

    const output = id + ".apk";

    fs.copyFileSync(
      apk,
      path.join(BUILDS, output)
    );

    res.json({
      success: true,
      url: "/downloads/" + output
    });

  } catch (error) {
    console.error(error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "فشل البناء. راجع سجل الخادم."
      });
    }

  } finally {
    if (project) {
      fs.rmSync(project, {
        recursive: true,
        force: true
      });
    }
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    "RASHD GAME BUILDER running on port " + PORT
  );
});
