const express = require('express');
const app = express();

const htmlPage = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>تطبيقي الجديد</title>
    <style>
        body { background-color: #0f172a; color: white; font-family: sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; text-align: center; }
        .box { background: #1e293b; padding: 30px; border-radius: 15px; box-shadow: 0 10px 20px rgba(0,0,0,0.5); max-width: 350px; }
        h1 { color: #38bdf8; }
        p { color: #94a3b8; }
        button { background: #3b82f6; color: white; border: none; padding: 15px 20px; border-radius: 10px; font-size: 18px; cursor: pointer; width: 100%; margin-top: 15px; }
        #msg { color: #4ade80; font-weight: bold; display: none; margin-top: 15px; }
    </style>
</head>
<body>
    <div class="box">
        <h1>مرحباً بك في تطبيقي!</h1>
        <p>تم إنشاء هذا التطبيق بنجاح.</p>
        <button onclick="document.getElementById('msg').style.display='block'">اضغط هنا للتجربة</button>
        <div id="msg">🎉 رائع! التطبيق يعمل.</div>
    </div>
</body>
</html>
`;

app.get('/', (req, res) => {
    res.send(htmlPage);
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => {
    console.log(`Server is running on port ${port}`);
});
