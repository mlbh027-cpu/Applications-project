
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const upload = multer({
  dest: "/tmp/rashd-uploads",
  limits: { fileSize: 20 * 1024 * 1024 }
});

app.use(cors());
app.use(express.json());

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

app.post("/build", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: "لم يتم إرسال ملف اللعبة"
    });
  }

  res.status(501).json({
    error: "خدمة بناء APK لم تجهز بعد",
    received: true,
    filename: req.file.originalname
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("RASHD Build Server running on port " + PORT);
});
    
