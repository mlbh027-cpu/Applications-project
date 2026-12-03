
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json());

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
    message: "Build server is running"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/build", upload.single("file"), async (req, res) => {
  try {
    const appName = req.body.appName;
    const appType = req.body.appType;

    if (!appName) {
      return res.status(400).json({
        error: "اكتب اسم التطبيق"
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: "لم يتم إرسال ملف HTML"
      });
    }

    const extension = path.extname(req.file.originalname).toLowerCase();

    if (![".html", ".htm"].includes(extension)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({
        error: "ارفع ملف HTML فقط"
      });
    }

    const html = fs.readFileSync(req.file.path, "utf8");

    fs.unlinkSync(req.file.path);

    if (!html.trim()) {
      return res.status(400).json({
        error: "ملف HTML فارغ"
      });
    }

    return res.status(501).json({
      error: "تم استقبال مشروعك بنجاح، لكن محرك إنشاء APK لم يجهز بعد.",
      received: true,
      appName: appName,
      appType: appType || "app",
      htmlSize: html.length
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "حدث خطأ أثناء استقبال المشروع"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("RASHD Build Server running on port " + PORT);
});
