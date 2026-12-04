const express = require('express');
const app = express();

// مسار تجريبي للتأكد من أن الموقع يعمل
app.get('/', (req, res) => {
  res.send('الموقع يعمل بنجاح!');
});

// هذا هو السطر الصحيح لتشغيل السيرفر على منصة Render
const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => {
  console.log(`Server is running on port ${port}`);
});
