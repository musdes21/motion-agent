# User guide

**[العربية](#دليل-المستخدم)** · English

## First run

The panel asks for your language, then the engine (Claude Code or Codex), then checks the engine, your sign-in and the connection to After Effects. The checks send no request and use no credit. You can finish with a small example: it is made in a new composition, only if you agree. You can also skip the setup and use the library and quick tools.

## The assistant

![A finished request](marketing/screenshots/en-agent.png)

Write what you want, in Arabic or English, and send. Steps appear as they happen. At the end you get a summary, a before and after picture, and **Undo all**.

**Modes** (left of the message box)

| Mode | What it can do |
|---|---|
| Chat | Reads the project and answers. Cannot change anything. |
| Plan | Writes numbered steps. Edit them, then approve or cancel. Nothing changes before you approve. |
| Agent | Builds directly. |

**Scope** limits what may change: the entire project, the current composition, or the selected layers. "Selected layers" means the layers selected when you send. In the two smaller scopes, scripts are not available, because their reach cannot be limited.

**Good requests** name the layer, the feeling and the timing: "Bring in *Title* word by word, calm, starting at 0.5 s. Exit at 4 s."

**Also useful**
- `@` mentions a layer or composition from the project.
- Attach pictures, video or audio with the clip, or drop them on the panel. Video and audio need FFmpeg.
- The microphone turns speech into text on your computer. It needs whisper.cpp.
- The light bulb keeps your favourite prompts.
- **Stop** ends a request at once. What was already done stays, and you can undo it.
- If a step fails, **Retry** repeats that step only.
- Point at one of your messages to copy it, or to edit and resend it.

**Undo all** takes back the whole request. If you changed the project after it, the panel refuses, because After Effects would undo your work first.

**Approvals.** Deleting, saving and scripts ask first. Scripts always ask. You see the code before it runs.

## Motion library

![The library](marketing/screenshots/en-library-wide.png)

39 motions for text, Arabic, logos, lower thirds, transitions, camera, charts, audio and more. Search or pick a category, open a motion, change its settings and apply it. It works without an engine.

- Motions for a layer need a selected layer. Scenes, such as a lower third, are added at the playhead.
- Most have sliders in **Effect Controls** on the layer, so you can change the speed later.
- Save your settings as a preset. Export presets to a file and import them on another computer. An imported file holds settings only, never code.
- Motions that would separate Arabic letters are refused for Arabic text, or animate by word.

## Quick tools

![Quick tools](marketing/screenshots/en-tools.png)

They work on the selected layers at once, without an engine. Each use is one undo step in After Effects.

Layout: anchor point, align, distribute, fit. Keyframes: easing with an editable curve, stagger, sequence, copy and reverse animation. Expressions: overshoot, bounce, loop, wiggle. Layers: null control, rename, motion blur, trim, organise the project.

Studio tools build ordinary layers, sliders and expressions, so the project also opens without this panel:

- **Interface motion**: a cursor that visits and clicks the selected layers, layers that react when it passes near, a match cut between two scenes, a camera path in a new composition, and a grid, ring or sphere driven by one null.
- **Elements**: a live rectangle, glass, a gradient for text and shapes, background patterns.
- **Logo and design lines**: a selection box, path points and handles, construction lines.
- **Review the scene**: lists common mistakes without changing anything. Click a layer name to select it.

Match cut: put both scenes in one composition, select the layers of the first and press **Use selection**, do the same for the second, move the playhead to the cut and apply.

## History

Conversations stay on this computer. Search, rename, pin or delete them. Deleting asks first and cannot be undone.

## Settings

- **General**: language, appearance, text size, density, send key.
- **AI engines**: engine, model, API key, connection check.
- **Permissions**: allow changes, ask every time, or never. Choose whether deleting and saving ask first.
- **Voice** and **Media**: microphone, dictation language, before and after pictures.
- **Advanced**: program paths, error log, diagnostics.
- **About**: version, licence and updates.

Claude Code shows text while it is written. Codex shows each message when it is finished.

## Shortcuts

| Key | Action |
|---|---|
| Enter, or Ctrl/Cmd+Enter | Send. Choose which in Settings |
| Shift+Enter | New line |
| `@` | Mention a layer or composition |
| Esc | Close, or stop the request |
| Alt+1 to Alt+5 | Switch section |

Shortcuts work while the panel has the focus.

## Limits

- The result depends on the engine and model. Check it before you deliver.
- Usage counts against your own Claude or OpenAI plan.
- Fonts can only be listed in After Effects 2024 or newer. In older versions, write the exact font name.

---

<div dir="rtl">

# دليل المستخدم

## أول تشغيل

تسألك اللوحة عن اللغة، ثم المحرك (Claude Code أو Codex)، ثم تفحص المحرك وتسجيل الدخول والاتصال بـ After Effects. لا يرسل الفحص طلبًا ولا يستهلك رصيدًا. يمكنك في النهاية تجربة مثال صغير يُنشأ في تركيب جديد إذا وافقت. ويمكنك تخطي الإعداد واستخدام المكتبة والأدوات مباشرة.

## المساعد

![خطة للمراجعة](marketing/screenshots/ar-plan.png)

اكتب ما تريد بالعربية أو الإنجليزية ثم أرسل. تظهر الخطوات أثناء تنفيذها، وفي النهاية ملخص وصورة قبل وبعد وزر **التراجع عن الكل**.

**الأوضاع**

| الوضع | ما يفعله |
|---|---|
| محادثة | يقرأ المشروع ويجيب، ولا يستطيع تغيير شيء. |
| خطة | يكتب خطوات مرقمة تعدّلها ثم توافق أو تلغي. لا يتغير شيء قبل موافقتك. |
| تنفيذ | يبني مباشرة. |

**النطاق** يحدد ما يمكن تغييره: المشروع كامل، أو التركيب الحالي، أو الطبقات المحددة. «الطبقات المحددة» هي ما كان محددًا لحظة الإرسال. لا تعمل السكربتات في النطاقين الأصغر لأن أثرها لا يمكن حصره.

**الطلب الجيد** يذكر الطبقة والإحساس والتوقيت: «أدخل طبقة *العنوان* كلمة كلمة بهدوء من 0.5 ث، وأخرجها عند 4 ث».

**مفيد أيضًا**
- اكتب `@` لذكر طبقة أو تركيب من المشروع.
- أرفق صورًا أو فيديو أو صوتًا بزر المشبك أو بالسحب. يحتاج الفيديو والصوت إلى FFmpeg.
- الميكروفون يحوّل كلامك إلى نص على جهازك، ويحتاج إلى whisper.cpp.
- المصباح يحفظ طلباتك المفضلة.
- **إيقاف** ينهي الطلب فورًا، ويبقى ما نُفذ ويمكنك التراجع عنه.
- إذا فشلت خطوة فزر **إعادة المحاولة** يكررها وحدها.
- مرّر المؤشر على رسالتك لنسخها أو تعديلها وإعادة إرسالها.

**التراجع عن الكل** يعيد الطلب كاملًا. إذا عدّلت المشروع بعده فسترفض اللوحة، لأن After Effects سيتراجع عن عملك أنت أولًا.

**الموافقات:** يسألك قبل الحذف والحفظ والسكربتات. السكربتات تسأل دائمًا وتعرض الكود قبل تشغيله.

## مكتبة الحركات

![المكتبة](marketing/screenshots/ar-library-wide.png)

39 حركة للنصوص والعربي والشعارات والأشرطة السفلية والانتقالات والكاميرا والرسوم البيانية والصوت وغيرها. ابحث أو اختر فئة، وافتح الحركة وعدّل إعداداتها ثم طبّقها. تعمل بلا محرك.

- حركات الطبقات تحتاج إلى طبقة محددة. أما المشاهد، كالشريط السفلي، فتضاف عند رأس التشغيل.
- لمعظمها منزلقات في **Effect Controls** لتغيير السرعة لاحقًا.
- احفظ إعداداتك، وصدّرها إلى ملف واستوردها على جهاز آخر. يحتوي الملف على إعدادات فقط، لا كود.
- تُرفض الحركات التي تفصل الحروف العربية، أو تُنفذ بالكلمات.

## الأدوات السريعة

![الأدوات](marketing/screenshots/ar-tools.png)

تعمل على الطبقات المحددة فورًا بلا محرك، وكل استخدام خطوة تراجع واحدة في After Effects: نقطة الارتكاز والمحاذاة والتوزيع والملاءمة، والتسارع بمنحنى قابل للتعديل، والتتابع والتسلسل ونسخ الحركة وعكسها، والتجاوز والارتداد والتكرار والاهتزاز، وطبقة التحكم وإعادة التسمية والقص وتنظيم المشروع.

تبني أدوات الاستوديو طبقات ومنزلقات وتعبيرات عادية، فيفتح المشروع حتى دون اللوحة:

- **حركة الواجهات**: مؤشر يزور الطبقات المحددة وينقرها، وطبقات تتفاعل عند اقترابه، وانتقال متصل بين مشهدين، ومسار كاميرا في تركيب جديد، وشبكة أو حلقة أو كرة يحركها Null واحد.
- **العناصر**: مستطيل حي، وزجاج، وتدرج لوني للنصوص والأشكال، وخلفيات نقشية.
- **الشعار وخطوط التصميم**: إطار تحديد، ونقاط المسار ومقابضه، وخطوط البناء.
- **فحص المشهد**: يعرض الأخطاء الشائعة دون تغيير شيء. انقر اسم الطبقة لتحديدها.

للانتقال بين مشهدين: ضعهما في تركيب واحد، وحدد طبقات الأول واضغط **استخدم المحدد**، ثم كرر ذلك للثاني، وحرّك رأس التشغيل إلى لحظة الانتقال وطبّق.

## السجل

تبقى المحادثات على جهازك. ابحث فيها أو سمّها أو ثبّتها أو احذفها. يسألك الحذف أولًا ولا يمكن التراجع عنه.

## الإعدادات

- **عام**: اللغة والمظهر وحجم النص والكثافة وزر الإرسال.
- **محركات الذكاء**: المحرك والنموذج ومفتاح API وفحص الاتصال.
- **الصلاحيات**: السماح بالتغييرات أو السؤال كل مرة أو المنع، والسؤال قبل الحذف والحفظ.
- **الصوت** و**الوسائط**: الميكروفون ولغة الإملاء وصور قبل وبعد.
- **متقدم**: مسارات البرامج وسجل الأخطاء والتشخيص.
- **حول**: الإصدار والترخيص والتحديثات.

يعرض Claude Code النص أثناء كتابته، ويعرض Codex كل رسالة بعد اكتمالها.

## الاختصارات

| المفتاح | العمل |
|---|---|
| Enter أو Ctrl/Cmd+Enter | إرسال، حسب اختيارك في الإعدادات |
| Shift+Enter | سطر جديد |
| `@` | ذكر طبقة أو تركيب |
| Esc | إغلاق، أو إيقاف الطلب |
| Alt+1 إلى Alt+5 | التنقل بين الأقسام |

## حدود

- تعتمد النتيجة على المحرك والنموذج. راجعها قبل التسليم.
- يُحسب الاستخدام من اشتراكك أنت لدى Claude أو OpenAI.
- عرض قائمة الخطوط يحتاج إلى After Effects 2024 أو أحدث. في الأقدم اكتب اسم الخط بدقة.

</div>
