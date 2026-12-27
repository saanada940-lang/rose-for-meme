# وردة لميمي 🌹

وردة متحركة معمولة من جملة "بحبك" بـ 117 لغة، مكتوبة بـ HTML و CSS و JavaScript (WebGL2) من غير أي مكتبات ومن غير تثبيت.

## تفتحيها على اللاب

1. فكّي الملف المضغوط (كليك يمين ثم Extract All).
2. في VS Code: **File ← Open Folder** واختاري فولدر `rose-for-mamy` (اللي جواه `index.html` على طول).
3. افتحي `index.html` من الفولدر بدبل كليك، هتشتغل في المتصفح.
   - أو نزّلي إضافة **Live Server** ودوسي **Go Live**، فتتحدّث الصفحة مع كل Save.

## ترفعيها على GitHub وتعمليها موقع

الأسهل من الموقع نفسه:

1. اعملي حساب على github.com.
2. دوسي **+** ثم **New repository**، سمّيه `rose-for-mamy`، خليه **Public**، ثم **Create repository**.
3. دوسي **uploading an existing file**.
4. اسحبي **محتويات** الفولدر (`index.html` و`css` و`js` و`assets` و`README.md`) وسيبيهم لحد ما يترفعوا، ثم **Commit changes**.
5. ادخلي **Settings ← Pages**.
6. تحت **Branch** اختاري `main` و `/ (root)` ثم **Save**.
7. استني دقيقة أو اتنين، واللينك هيظهر في نفس الصفحة، وبيبقى بالشكل ده:
   `https://USERNAME.github.io/rose-for-mamy/`

ابعتي اللينك ده لميمي ❤️

> الريبو Public يعني أي حد معاه اللينك يقدر يشوف الملفات، فماتحطيش فيه حاجة خاصة.

## تغيّري الكلام أو تضيفي أغنية

كله في ملف `js/config.js`:

- `startButton`: الكلام اللي على زرار البداية
- `quote`: الجملة اللي في الآخر
- `dedication`: الإهداء
- `music`: حطي الأغنية في فولدر `assets` باسم `music.mp3` واكتبي `"assets/music.mp3"`

بعد أي تعديل على GitHub، ارفعي الملف المعدّل تاني.

## ترتيب الملفات

| الملف | وظيفته |
|---|---|
| `index.html` | هيكل الصفحة |
| `css/style.css` | الشكل |
| `js/config.js` | النصوص والأغنية (ده اللي هتعدّلي فيه) |
| `js/languages.js` | "بحبك" بـ 117 لغة |
| `js/shaders.js` | شكل الوردة وتفتّحها |
| `js/rose.js` | توزيع الجمل على البتلات والورق والساق |
| `js/camera.js` | حركة الكاميرا |
| `js/renderer.js` | الرسم والتوهّج |
| `js/audio.js` | الصوت |
| `js/gl.js` | أدوات WebGL |
| `js/main.js` | تشغيل كل ده |
