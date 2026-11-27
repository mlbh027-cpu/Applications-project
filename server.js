
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;

const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 20 * 1024 * 1024 }
});

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok", name: "RASHD GAME BUILDER" });
});

app.post("/api/build", upload.single("project"), async (req, res) => {
  try {
    const name = String(req.body.name || "MyApp").trim();
    const code = String(req.body.code || "");

    if (!/^[a-zA-Z0-9 _-]{1,40}$/.test(name)) {
      return res.status(400).json({
        error: "اسم التطبيق غير صالح"
      });
    }

    if (!code.trim() && !req.file) {
      return res.status(400).json({
        error: "لم يتم إرسال مشروع"
      });
    }

    if (req.file) {
      fs.unlink(req.file.path, () => {});
    }

    return res.status(501).json({
      error: "خادم البناء لم يُجهز بعد. نحتاج إضافة محرك Android لبناء APK حقيقي."
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "حدث خطأ في الخادم" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("RASHD GAME BUILDER running on port " + PORT);
});
  
