const express = require('express');
const app = express();

// صفحة الموقع كاملة (HTML + CSS + JavaScript)
const htmlContent = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>تطبيق راشد</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #fff; text-align: center; padding: 50px; margin: 0; }
        .container { max-width: 600px; margin: auto; background: #1e293b; padding: 40px; border-radius: 15px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
        h1 { color: #38bdf8; margin-bottom: 20px; }
        p { font-size: 18px; line-height: 1.6; color: #cbd5e1; }
        .btn { display: inline-block; margin-top: 20px; padding: 12px 30px; background: linear-gradient(90deg, #3b82f6, #8b5cf6); color: white; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 18px; transition: 0.3s; }
        .btn:hover { opacity: 0.8; }
        .footer { margin-top: 30px; font-size: 14px; color: #64748b; }
    </style>
</head>
<body>
    <div class="container">
        <h1>مرحباً بك في تطبيق راشد!</h1>
        <p>هذا الموقع يعمل بنجاح على منصة Render. يمكنك الآن ربط هذا الرابط بأداة بناء الـ APK.</p>
        <p>اضغط على الزر أدناه لبدء التحميل أو التفاعل.</p>
        <a href="#" class="btn">ابدأ الآن</a>
        <div class="footer">تم التطوير بواسطة RASHD GAME BUILDER</div>
    </div>
</body>
</html>
`;

// إرسال الصفحة عند فتح الموقع
app.get('/', (req, res) => {
    res.send(htmlContent);
});

// تشغيل السيرفر على المنفذ الصحيح لمنصة Render
const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => {
    console.log(`Server is running on port ${port}`);
});
