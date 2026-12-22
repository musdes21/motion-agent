# Troubleshooting

**العربية في الأسفل: [حل المشكلات](#حل-المشكلات)**

| Problem | What to do |
|---|---|
| The panel is not in Window > Extensions | Restart After Effects completely. Check that you have 2020 or newer. Run the installer again and agree to the debug setting: this beta is unsigned. |
| The panel opens empty | Remove other copies of the panel from `Adobe\CEP\extensions`, for example an old `MotionAgent` folder, then restart. |
| "After Effects is not answering" | Close any open dialog in After Effects. Then use **Settings > Advanced > Reload the After Effects tools**. |
| The engine is not found | Install Claude Code or Codex. If it is installed, set its path in **Settings > Advanced**. |
| Not signed in | Use the sign-in button in the panel, or run `claude auth login` or `codex login`, then **Check connection**. |
| Changes are refused | Look at the scope under the message box. "Selected layers" uses the layers that were selected when you sent the message. |
| Undo is refused | You edited the project after the request. Use Edit > Undo in After Effects, step by step. |
| Files cannot be read or written | In After Effects: **Edit > Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network**. |
| Arabic letters are disconnected | **Preferences > Type > Text Engine > South Asian and Middle Eastern**, then restart After Effects. |
| Beat detection or reference video does not work | Install FFmpeg, or set its path in **Settings > Advanced**. |
| Dictation does not work | It needs whisper.cpp and a model file. Set both in **Settings > Advanced**. |
| Install says the panel is in use | Close After Effects and install again. |

## Asking for help

**Settings > Advanced > Copy diagnostics** copies versions, engine state and the latest errors. Keys, tokens, email addresses and your home folder are removed first. Read it before you send it: names of layers or files can appear in error messages.

---

<div dir="rtl">

## حل المشكلات

| المشكلة | الحل |
|---|---|
| لا تظهر اللوحة في Window > Extensions | أعد تشغيل After Effects بالكامل، وتأكد أن الإصدار 2020 أو أحدث. شغّل المثبّت مرة أخرى ووافق على إعداد التشغيل، لأن النسخة التجريبية غير موقعة. |
| تفتح اللوحة فارغة | احذف النسخ الأخرى من مجلد `Adobe\CEP\extensions`، مثل مجلد `MotionAgent` القديم، ثم أعد التشغيل. |
| لا يستجيب After Effects | أغلق أي نافذة مفتوحة فيه، ثم أعد تحميل أدواته من الإعدادات > متقدم. |
| لم يُعثر على المحرك | ثبّت Claude Code أو Codex. إن كان مثبتًا فحدد مساره من الإعدادات > متقدم. |
| لم تسجّل الدخول | استخدم زر الدخول في اللوحة، أو `claude auth login` أو `codex login`، ثم افحص الاتصال. |
| تُرفض التغييرات | راجع النطاق أسفل مربع الكتابة. نطاق «الطبقات المحددة» يعني ما كان محددًا لحظة الإرسال. |
| يُرفض التراجع | عدّلت المشروع بعد الطلب. تراجع خطوة خطوة من After Effects. |
| تعذر قراءة الملفات أو كتابتها | فعّل في After Effects خيار Allow Scripts to Write Files and Access Network من Preferences > Scripting & Expressions. |
| الحروف العربية منفصلة | اختر South Asian and Middle Eastern من Preferences > Type > Text Engine ثم أعد تشغيل After Effects. |
| لا يعمل كشف الإيقاع أو الفيديو المرجعي | ثبّت FFmpeg أو حدد مساره من الإعدادات > متقدم. |
| لا يعمل الإملاء الصوتي | يحتاج إلى whisper.cpp وملف نموذج. حددهما من الإعدادات > متقدم. |

</div>
