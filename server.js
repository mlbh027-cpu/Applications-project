const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { exec, spawn } = require("child_process");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(os.tmpdir(), "rashd-builder");

if (!fs.existsSync(ROOT)) {
  fs.mkdirSync(ROOT, { recursive: true });
}

const HTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RASHD GAME BUILDER</title>
<style>
*{box-sizing:border-box}
body{
margin:0;
font-family:Arial,sans-serif;
background:linear-gradient(135deg,#07111f,#101b35,#050914);
color:#fff;
min-height:100vh;
padding:20px
}
.container{
max-width:900px;
margin:auto
}
.card{
background:rgba(255,255,255,.08);
border:1px solid rgba(255,255,255,.15);
border-radius:22px;
padding:22px;
margin-bottom:20px;
backdrop-filter:blur(12px)
}
h1{
text-align:center;
font-size:32px;
margin:10px 0
}
.sub{
text-align:center;
color:#b8c4d9;
margin-bottom:25px
}
label{
display:block;
margin:15px 0 7px;
font-weight:bold
}
input,textarea,button{
width:100%;
padding:14px;
border-radius:12px;
border:1px solid #33415c;
background:#0c1425;
color:#fff;
font-size:16px
}
textarea{
height:180px;
resize:vertical
}
button{
border:0;
background:linear-gradient(90deg,#1769ff,#7b2cff);
font-weight:bold;
cursor:pointer;
margin-top:15px
}
button:hover{opacity:.9}
.status{
margin-top:20px;
padding:15px;
border-radius:12px;
background:#07101e;
white-space:pre-wrap;
min-height:50px
}
.logo{
width:90px;
height:90px;
border-radius:20px;
display:block;
margin:10px auto;
object-fit:cover;
border:2px solid #456
}
.small{
font-size:13px;
color:#9eabc0;
margin-top:8px
}
.success{
background:#0c3b27;
border:1px solid #1d9b60
}
.error{
background:#3c1010;
border:1px solid #a33
}
</style>
</head>

<body>

<div class="container">

<div class="card">
<h1>RASHD GAME BUILDER</h1>
<div class="sub">إنشاء تطبيق Android من مشروع HTML</div>
</div>

<div class="card">

<label>اسم التطبيق</label>
<input id="appName" value="RASHD GAME">

<label>اسم الحزمة</label>
<input id="packageName" value="com.rashd.game">

<label>كود اللعبة HTML</label>
<textarea id="html" placeholder="ضع كود HTML الخاص بلعبتك هنا"></textarea>

<label>أيقونة التطبيق</label>
<input id="icon" type="file" accept="image/png,image/jpeg">

<button onclick="build()">إنشاء التطبيق</button>

<div id="status" class="status">
جاهز لاستقبال مشروعك.
</div>

</div>

</div>

<script>

async function build(){

const status=document.getElementById("status");

const appName=document.getElementById("appName").value.trim();
const packageName=document.getElementById("packageName").value.trim();
const html=document.getElementById("html").value;

if(!appName){
status.className="status error";
status.textContent="اكتب اسم التطبيق.";
return;
}

if(!html){
status.className="status error";
status.textContent="ضع كود HTML الخاص باللعبة.";
return;
}

status.className="status";
status.textContent="جاري رفع المشروع وبدء البناء...";

const iconFile=document.getElementById("icon").files[0];

const form=new FormData();

form.append("appName",appName);
form.append("packageName",packageName);
form.append("html",html);

if(iconFile){
form.append("icon",iconFile);
}

try{

const response=await fetch("/build",{
method:"POST",
body:form
});

const data=await response.json();

if(!data.ok){

status.className="status error";
status.textContent=data.error || "حدث خطأ أثناء البناء.";
return;

}

status.className="status success";
status.innerHTML=
"تم إنشاء مشروع التطبيق بنجاح.<br><br>"+
"<a href='"+data.download+"' style='color:#fff;font-weight:bold'>تحميل ملف المشروع</a>";

}catch(e){

status.className="status error";
status.textContent="تعذر الاتصال بخادم البناء.";

}

}

</script>

</body>
</html>`;

function send(res, code, type, data) {
  res.writeHead(code, {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*"
  });
  res.end(data);
}

function parseMultipart(req, callback) {

  let data = [];

  req.on("data", chunk => {
    data.push(chunk);
  });

  req.on("end", () => {

    const buffer = Buffer.concat(data);

    const type = req.headers["content-type"] || "";

    const match = type.match(/boundary=(.+)/);

    if (!match) {
      callback({});
      return;
    }

    const boundary = Buffer.from("--" + match[1]);

    const result = {};

    let start = 0;

    while (true) {

      const begin = buffer.indexOf(boundary, start);

      if (begin === -1) break;

      const next = buffer.indexOf(boundary, begin + boundary.length);

      if (next === -1) break;

      const part = buffer.slice(
        begin + boundary.length,
        next
      );

      const headerEnd = part.indexOf(
        Buffer.from("\r\n\r\n")
      );

      if (headerEnd === -1) {
        start = next;
        continue;
      }

      const headers =
        part.slice(0, headerEnd).toString();

      let body =
        part.slice(headerEnd + 4);

      if (
        body.slice(-2).toString() === "\r\n"
      ) {
        body = body.slice(0, -2);
      }

      const nameMatch =
        headers.match(/name="([^"]+)"/);

      if (!nameMatch) {
        start = next;
        continue;
      }

      const name = nameMatch[1];

      const fileMatch =
        headers.match(/filename="([^"]*)"/);

      if (fileMatch) {

        result[name] = {
          filename: fileMatch[1],
          data: body
        };

      } else {

        result[name] =
          body.toString("utf8");

      }

      start = next;

    }

    callback(result);

  });

}

function safeName(name) {

  return String(name || "RASHD GAME")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 40);

}

function safePackage(pkg) {

  pkg = String(pkg || "com.rashd.game")
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, "");

  if (!pkg.includes(".")) {
    pkg = "com.rashd." + pkg;
  }

  return pkg;

}

function run(command, cwd) {

  return new Promise((resolve, reject) => {

    exec(
      command,
      {
        cwd,
        maxBuffer: 1024 * 1024 * 20
      },
      (error, stdout, stderr) => {

        if (error) {

          reject(
            new Error(
              stderr ||
              stdout ||
              error.message
            )
          );

          return;

        }

        resolve(stdout);

      }
    );

  });

}

function zipFolder(source, output) {

  return new Promise((resolve, reject) => {

    exec(
      `cd "${source}" && zip -qr "${output}" .`,
      (error, stdout, stderr) => {

        if (error) {
          reject(
            new Error(stderr || error.message)
          );
          return;
        }

        resolve();

      }
    );

  });

}

async function buildProject(fields) {

  const id =
    Date.now() +
    "-" +
    crypto.randomBytes(4).toString("hex");

  const project =
    path.join(ROOT, id);

  fs.mkdirSync(project, {
    recursive: true
  });

  const www =
    path.join(project, "www");

  fs.mkdirSync(www, {
    recursive: true
  });

  const appName =
    safeName(fields.appName);

  const packageName =
    safePackage(fields.packageName);

  let html =
    fields.html || "";

  if (!html.includes("<!DOCTYPE")) {

    html =
`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${appName}</title>
</head>
<body>
${html}
</body>
</html>`;

  }

  fs.writeFileSync(
    path.join(www, "index.html"),
    html
  );

  const packageJson = {
    name: appName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
    version: "1.0.0",
    private: true,
    scripts: {
      build: "echo RASHD BUILD"
    },
    dependencies: {
      "@capacitor/core": "^7.4.0",
      "@capacitor/cli": "^7.4.0",
      "@capacitor/android": "^7.4.0"
    }
  };

  fs.writeFileSync(
    path.join(project, "package.json"),
    JSON.stringify(packageJson, null, 2)
  );

  const capacitorConfig = `
const config = {
  appId: "${packageName}",
  appName: "${appName}",
  webDir: "www",
  bundledWebRuntime: false
};

module.exports = config;
`;

  fs.writeFileSync(
    path.join(project, "capacitor.config.js"),
    capacitorConfig
  );

  return project;

}

const server = http.createServer(
  async (req, res) => {

    try {

      if (req.method === "GET" && req.url === "/") {

        send(
          res,
          200,
          "text/html; charset=utf-8",
          HTML
        );

        return;

      }

      if (
        req.method === "POST" &&
        req.url === "/build"
      ) {

        parseMultipart(
          req,
          async fields => {

            try {

              const project =
                await buildProject(fields);

              const output =
                path.join(
                  ROOT,
                  path.basename(project) +
                  ".zip"
                );

              await zipFolder(
                project,
                output
              );

              const fileName =
                path.basename(output);

              send(
                res,
                200,
                "application/json",
                JSON.stringify({
                  ok: true,
                  download:
                    "/download/" +
                    fileName
                })
              );

            } catch (error) {

              send(
                res,
                500,
                "application/json",
                JSON.stringify({
                  ok: false,
                  error:
                    "فشل البناء: " +
                    error.message
                })
              );

            }

          }
        );

        return;

      }

      if (
        req.method === "GET" &&
        req.url.startsWith("/download/")
      ) {

        const file =
          path.basename(
            req.url.substring(
              "/download/".length
            )
          );

        const full =
          path.join(ROOT, file);

        if (!fs.existsSync(full)) {

          send(
            res,
            404,
            "text/plain",
            "الملف غير موجود"
          );

          return;

        }

        res.writeHead(200, {
          "Content-Type":
            "application/zip",
          "Content-Disposition":
            `attachment; filename="${file}"`
        });

        fs.createReadStream(full)
          .pipe(res);

        return;

      }

      send(
        res,
        404,
        "text/plain",
        "Not Found"
      );

    } catch (error) {

      send(
        res,
        500,
        "text/plain",
        error.message
      );

    }

  }
);

server.listen(PORT, () => {

  console.log(
    "RASHD GAME BUILDER running on port " +
    PORT
  );const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { exec, spawn } = require("child_process");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(os.tmpdir(), "rashd-builder");

if (!fs.existsSync(ROOT)) {
  fs.mkdirSync(ROOT, { recursive: true });
}

const HTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RASHD GAME BUILDER</title>
<style>
*{box-sizing:border-box}
body{
margin:0;
font-family:Arial,sans-serif;
background:linear-gradient(135deg,#07111f,#101b35,#050914);
color:#fff;
min-height:100vh;
padding:20px
}
.container{
max-width:900px;
margin:auto
}
.card{
background:rgba(255,255,255,.08);
border:1px solid rgba(255,255,255,.15);
border-radius:22px;
padding:22px;
margin-bottom:20px;
backdrop-filter:blur(12px)
}
h1{
text-align:center;
font-size:32px;
margin:10px 0
}
.sub{
text-align:center;
color:#b8c4d9;
margin-bottom:25px
}
label{
display:block;
margin:15px 0 7px;
font-weight:bold
}
input,textarea,button{
width:100%;
padding:14px;
border-radius:12px;
border:1px solid #33415c;
background:#0c1425;
color:#fff;
font-size:16px
}
textarea{
height:180px;
resize:vertical
}
button{
border:0;
background:linear-gradient(90deg,#1769ff,#7b2cff);
font-weight:bold;
cursor:pointer;
margin-top:15px
}
button:hover{opacity:.9}
.status{
margin-top:20px;
padding:15px;
border-radius:12px;
background:#07101e;
white-space:pre-wrap;
min-height:50px
}
.logo{
width:90px;
height:90px;
border-radius:20px;
display:block;
margin:10px auto;
object-fit:cover;
border:2px solid #456
}
.small{
font-size:13px;
color:#9eabc0;
margin-top:8px
}
.success{
background:#0c3b27;
border:1px solid #1d9b60
}
.error{
background:#3c1010;
border:1px solid #a33
}
</style>
</head>

<body>

<div class="container">

<div class="card">
<h1>RASHD GAME BUILDER</h1>
<div class="sub">إنشاء تطبيق Android من مشروع HTML</div>
</div>

<div class="card">

<label>اسم التطبيق</label>
<input id="appName" value="RASHD GAME">

<label>اسم الحزمة</label>
<input id="packageName" value="com.rashd.game">

<label>كود اللعبة HTML</label>
<textarea id="html" placeholder="ضع كود HTML الخاص بلعبتك هنا"></textarea>

<label>أيقونة التطبيق</label>
<input id="icon" type="file" accept="image/png,image/jpeg">

<button onclick="build()">إنشاء التطبيق</button>

<div id="status" class="status">
جاهز لاستقبال مشروعك.
</div>

</div>

</div>

<script>

async function build(){

const status=document.getElementById("status");

const appName=document.getElementById("appName").value.trim();
const packageName=document.getElementById("packageName").value.trim();
const html=document.getElementById("html").value;

if(!appName){
status.className="status error";
status.textContent="اكتب اسم التطبيق.";
return;
}

if(!html){
status.className="status error";
status.textContent="ضع كود HTML الخاص باللعبة.";
return;
}

status.className="status";
status.textContent="جاري رفع المشروع وبدء البناء...";

const iconFile=document.getElementById("icon").files[0];

const form=new FormData();

form.append("appName",appName);
form.append("packageName",packageName);
form.append("html",html);

if(iconFile){
form.append("icon",iconFile);
}

try{

const response=await fetch("/build",{
method:"POST",
body:form
});

const data=await response.json();

if(!data.ok){

status.className="status error";
status.textContent=data.error || "حدث خطأ أثناء البناء.";
return;

}

status.className="status success";
status.innerHTML=
"تم إنشاء مشروع التطبيق بنجاح.<br><br>"+
"<a href='"+data.download+"' style='color:#fff;font-weight:bold'>تحميل ملف المشروع</a>";

}catch(e){

status.className="status error";
status.textContent="تعذر الاتصال بخادم البناء.";

}

}

</script>

</body>
</html>`;

function send(res, code, type, data) {
  res.writeHead(code, {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*"
  });
  res.end(data);
}

function parseMultipart(req, callback) {

  let data = [];

  req.on("data", chunk => {
    data.push(chunk);
  });

  req.on("end", () => {

    const buffer = Buffer.concat(data);

    const type = req.headers["content-type"] || "";

    const match = type.match(/boundary=(.+)/);

    if (!match) {
      callback({});
      return;
    }

    const boundary = Buffer.from("--" + match[1]);

    const result = {};

    let start = 0;

    while (true) {

      const begin = buffer.indexOf(boundary, start);

      if (begin === -1) break;

      const next = buffer.indexOf(boundary, begin + boundary.length);

      if (next === -1) break;

      const part = buffer.slice(
        begin + boundary.length,
        next
      );

      const headerEnd = part.indexOf(
        Buffer.from("\r\n\r\n")
      );

      if (headerEnd === -1) {
        start = next;
        continue;
      }

      const headers =
        part.slice(0, headerEnd).toString();

      let body =
        part.slice(headerEnd + 4);

      if (
        body.slice(-2).toString() === "\r\n"
      ) {
        body = body.slice(0, -2);
      }

      const nameMatch =
        headers.match(/name="([^"]+)"/);

      if (!nameMatch) {
        start = next;
        continue;
      }

      const name = nameMatch[1];

      const fileMatch =
        headers.match(/filename="([^"]*)"/);

      if (fileMatch) {

        result[name] = {
          filename: fileMatch[1],
          data: body
        };

      } else {

        result[name] =
          body.toString("utf8");

      }

      start = next;

    }

    callback(result);

  });

}

function safeName(name) {

  return String(name || "RASHD GAME")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 40);

}

function safePackage(pkg) {

  pkg = String(pkg || "com.rashd.game")
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, "");

  if (!pkg.includes(".")) {
    pkg = "com.rashd." + pkg;
  }

  return pkg;

}

function run(command, cwd) {

  return new Promise((resolve, reject) => {

    exec(
      command,
      {
        cwd,
        maxBuffer: 1024 * 1024 * 20
      },
      (error, stdout, stderr) => {

        if (error) {

          reject(
            new Error(
              stderr ||
              stdout ||
              error.message
            )
          );

          return;

        }

        resolve(stdout);

      }
    );

  });

}

function zipFolder(source, output) {

  return new Promise((resolve, reject) => {

    exec(
      `cd "${source}" && zip -qr "${output}" .`,
      (error, stdout, stderr) => {

        if (error) {
          reject(
            new Error(stderr || error.message)
          );
          return;
        }

        resolve();

      }
    );

  });

}

async function buildProject(fields) {

  const id =
    Date.now() +
    "-" +
    crypto.randomBytes(4).toString("hex");

  const project =
    path.join(ROOT, id);

  fs.mkdirSync(project, {
    recursive: true
  });

  const www =
    path.join(project, "www");

  fs.mkdirSync(www, {
    recursive: true
  });

  const appName =
    safeName(fields.appName);

  const packageName =
    safePackage(fields.packageName);

  let html =
    fields.html || "";

  if (!html.includes("<!DOCTYPE")) {

    html =
`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${appName}</title>
</head>
<body>
${html}
</body>
</html>`;

  }

  fs.writeFileSync(
    path.join(www, "index.html"),
    html
  );

  const packageJson = {
    name: appName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
    version: "1.0.0",
    private: true,
    scripts: {
      build: "echo RASHD BUILD"
    },
    dependencies: {
      "@capacitor/core": "^7.4.0",
      "@capacitor/cli": "^7.4.0",
      "@capacitor/android": "^7.4.0"
    }
  };

  fs.writeFileSync(
    path.join(project, "package.json"),
    JSON.stringify(packageJson, null, 2)
  );

  const capacitorConfig = `
const config = {
  appId: "${packageName}",
  appName: "${appName}",
  webDir: "www",
  bundledWebRuntime: false
};

module.exports = config;
`;

  fs.writeFileSync(
    path.join(project, "capacitor.config.js"),
    capacitorConfig
  );

  return project;

}

const server = http.createServer(
  async (req, res) => {

    try {

      if (req.method === "GET" && req.url === "/") {

        send(
          res,
          200,
          "text/html; charset=utf-8",
          HTML
        );

        return;

      }

      if (
        req.method === "POST" &&
        req.url === "/build"
      ) {

        parseMultipart(
          req,
          async fields => {

            try {

              const project =
                await buildProject(fields);

              const output =
                path.join(
                  ROOT,
                  path.basename(project) +
                  ".zip"
                );

              await zipFolder(
                project,
                output
              );

              const fileName =
                path.basename(output);

              send(
                res,
                200,
                "application/json",
                JSON.stringify({
                  ok: true,
                  download:
                    "/download/" +
                    fileName
                })
              );

            } catch (error) {

              send(
                res,
                500,
                "application/json",
                JSON.stringify({
                  ok: false,
                  error:
                    "فشل البناء: " +
                    error.message
                })
              );

            }

          }
        );

        return;

      }

      if (
        req.method === "GET" &&
        req.url.startsWith("/download/")
      ) {

        const file =
          path.basename(
            req.url.substring(
              "/download/".length
            )
          );

        const full =
          path.join(ROOT, file);

        if (!fs.existsSync(full)) {

          send(
            res,
            404,
            "text/plain",
            "الملف غير موجود"
          );

          return;

        }

        res.writeHead(200, {
          "Content-Type":
            "application/zip",
          "Content-Disposition":
            `attachment; filename="${file}"`
        });

        fs.createReadStream(full)
          .pipe(res);

        return;

      }

      send(
        res,
        404,
        "text/plain",
        "Not Found"
      );

    } catch (error) {

      send(
        res,
        500,
        "text/plain",
        error.message
      );

    }

  }
);

server.listen(PORT, () => {

  console.log(
    "RASHD GAME BUILDER running on port " +
    PORT
  );

});
