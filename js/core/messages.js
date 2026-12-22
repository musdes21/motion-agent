/* Motion Agent: messages that come from After Effects and the local tools, in the user's words.
   The tools answer in English because the assistant reads them too. App.say turns them into the panel's language and
   drops advice meant for the assistant. A message without an entry is shown as it came. */
(function (App) {
  'use strict';
  // [pattern, Arabic, English when the original is written for the assistant]. $1, $2 are the names in the message.
  var M = App.MESSAGES = [
    [/^No active composition\..*$/, 'افتح تركيبًا أولًا.', 'Open a composition first.'],
    [/^Composition not found: (.+?)\..*$/, 'لم يُعثر على التركيب "$1".', 'The composition "$1" was not found.'],
    [/^Open a composition first, or set the scope.*$/, 'افتح تركيبًا أولًا، أو غيّر النطاق إلى المشروع كامل.'],
    [/^No layers are selected\. Select layers, or change the scope\.$/, 'لا توجد طبقات محددة. حدد طبقات أو غيّر النطاق.'],
    [/^Select at least one layer first\.$/, 'حدد طبقة واحدة على الأقل أولًا.'],
    [/^Select at least (\d+) layers first\.$/, 'عدد الطبقات المحددة غير كافٍ. الحد الأدنى: $1.'],
    [/^"(.+)" is locked\. Unlock it first\.$/, 'الطبقة "$1" مقفلة. افتح قفلها أولًا.'],
    [/^Select visible layers\..*$/, 'حدد طبقات مرئية. لا تعمل هذه الأداة على الكاميرات والإضاءة والصوت.'],
    [/^"(.+)" is a 3D layer\. This tool.*$/, 'الطبقة "$1" ثلاثية الأبعاد. تعمل هذه الأداة على الطبقات ثنائية الأبعاد.'],
    [/^"(.+)" already has an expression on (.+)\.$/, 'على الطبقة "$1" تعبير سابق في $2.'],
    [/^"(.+)" cannot take effects\.$/, 'لا تقبل الطبقة "$1" المؤثرات.'],
    [/^"(.+)" cannot take masks\.$/, 'لا تقبل الطبقة "$1" الأقنعة.'],
    [/^"(.+)" cannot be a 3D layer\.$/, 'لا يمكن جعل الطبقة "$1" ثلاثية الأبعاد.'],
    [/^"(.+)" has Arabic text\. Letter spacing.*$/, 'في الطبقة "$1" نص عربي. تباعد الحروف يفصل الحروف العربية، لذلك هذه الحركة للنص اللاتيني فقط.'],
    [/^"(.+)" has a parent\..*$/, 'الطبقة "$1" مرتبطة بطبقة أخرى. ألغِ الارتباط أولًا.'],
    [/^"(.+)" has an animated anchor point\..*$/, 'نقطة ارتكاز الطبقة "$1" متحركة، فتُركت كما هي.'],
    [/^"(.+)" has an animated scale\..*$/, 'حجم الطبقة "$1" متحرك، فتُرك كما هو.'],
    [/^"(.+)" has no keyframes on.*$/, 'لا توجد إطارات مفتاحية للحفظ في الطبقة "$1" على الموضع أو الحجم أو الدوران أو الشفافية.'],
    [/^"(.+)" has no size\.$/, 'الطبقة "$1" بلا أبعاد.'],
    [/^"(.+)" has no transform animation to copy\.$/, 'لا توجد حركة لنسخها في الطبقة "$1".'],
    [/^"(.+)" has separate position dimensions\..*$/, 'أبعاد الموضع مفصولة في الطبقة "$1". ادمجها أولًا.'],
    [/^This layer has separate position dimensions\..*$/, 'أبعاد الموضع مفصولة في هذه الطبقة. ادمجها أولًا ثم احفظ الحركة.'],
    [/^"(.+)" is completely outside that range\.$/, 'الطبقة "$1" خارج هذا المدى كليًا.'],
    [/^"(.+)" is not a shape layer\..*$/, 'الطبقة "$1" ليست شكلًا. تحتاج هذه الحركة إلى شكل له حد.'],
    [/^"(.+)" is not a text layer\..*$/, 'الطبقة "$1" ليست نصًا. تحتاج هذه الحركة إلى نص.'],
    [/^Copy an animation first\.$/, 'انسخ حركة أولًا.'],
    [/^Looping needs at least two keyframes.*$/, 'يحتاج التكرار إلى إطارين مفتاحيين على الأقل في الخاصية.'],
    [/^Reversing needs at least two keyframes.*$/, 'يحتاج العكس إلى إطارين مفتاحيين على الأقل في الخاصية.'],
    [/^This needs at least two keyframes on.*$/, 'يحتاج هذا إلى إطارين مفتاحيين على الأقل على الموضع أو الحجم أو الدوران أو الشفافية.'],
    [/^No audio layer was found.*$/, 'لا توجد طبقة صوت في هذا التركيب.'],
    [/^No keyframes found\..*$/, 'لا توجد إطارات مفتاحية. حدد طبقات متحركة، أو حدد الإطارات نفسها.'],
    [/^That would leave "(.+)" without a name\.$/, 'هذا يترك الطبقة "$1" بلا اسم.'],
    [/^Type the new name\.$/, 'اكتب الاسم الجديد.'],
    [/^The expression did not work on ([^:]+): (.+)$/, 'لم يعمل التعبير على $1: $2'],
    [/^The playhead is after "(.+)" ends\.$/, 'رأس التشغيل بعد نهاية الطبقة "$1".'],
    [/^The playhead is before "(.+)" starts\.$/, 'رأس التشغيل قبل بداية الطبقة "$1".'],
    [/^The playhead is at the end of the composition\..*$/, 'رأس التشغيل في نهاية التركيب. انقله إلى موضع بداية المشهد.'],
    [/^This animation has too many keyframes.*$/, 'في هذه الحركة إطارات مفتاحية أكثر من الحد المسموح لحفظها.'],
    [/^The composition ends before this scene does\.$/, 'ينتهي التركيب قبل نهاية هذا المشهد.'],
    [/^This comp already had a camera\..*$/, 'في التركيب كاميرا سابقة. الجديدة فوقها، فهي المستخدمة الآن.'],
    [/^"(.+)": Arabic text was animated by word.*$/, 'تحرّك النص العربي في "$1" بالكلمات حتى تبقى حروفه متصلة.'],
    [/^Arabic text: if letters look disconnected.*$/, 'إذا ظهرت الحروف العربية منفصلة، فاختر South Asian and Middle Eastern من Preferences > Type > Text Engine ثم أعد تشغيل After Effects.'],
    [/^Scripts are not available in this scope.*$/, 'لا تعمل السكربتات في هذا النطاق لأن أثرها لا يمكن حصره.', 'Scripts are not available in this scope because their reach cannot be limited.'],
    [/^Out of scope: organizing the project.*$/, 'خارج النطاق: تنظيم المشروع يحتاج إلى نطاق المشروع كامل.'],
    [/^Out of scope: "(.+)" was not selected\..*$/, 'خارج النطاق: لم تكن الطبقة "$1" محددة.', 'Out of scope: "$1" was not selected.'],
    [/^Out of scope: the user limited this request to .*?\. "(.+)" cannot be changed\.$/, 'خارج النطاق: لا يمكن تغيير "$1" في هذا الطلب.', 'Out of scope: "$1" cannot be changed in this request.'],
    [/^Out of scope: composition settings.*$/, 'خارج النطاق: لا تتغير إعدادات التركيب عندما يكون النطاق الطبقات المحددة.'],
    [/^Out of scope: add markers.*$/, 'خارج النطاق: تضاف العلامات إلى طبقة محددة لا إلى التركيب.'],
    [/^This request has ended\. Nothing was changed\.$/, 'انتهى هذا الطلب، ولم يتغير شيء.'],
    [/^File not found: (.+)$/, 'لم يُعثر على الملف: $1'],
    [/^The audio is too short or has no sound\.$/, 'المقطع قصير جدًا أو بلا صوت.'],
    [/^This file has no video stream\.$/, 'لا يحتوي هذا الملف على فيديو.'],
    [/^Voice input needs whisper\.cpp\..*$/, 'يحتاج الإملاء الصوتي إلى whisper.cpp. حدد مساره وملف النموذج من الإعدادات.'],
    [/^No whisper model found\. Put a ggml-\*\.bin model in (.+) or choose.*$/, 'لا يوجد ملف نموذج لـ whisper. ضع ملف ‎ggml-*.bin‎ في $1 أو حدده من الإعدادات.'],
    [/^After Effects did not finish the frame in time\.$/, 'لم يُنهِ After Effects الإطار في الوقت المناسب.'],
    [/^The user turned off changes to the project.*$/, 'تعديل المشروع موقوف من الإعدادات > الصلاحيات.', 'Changes to the project are off in Settings > Permissions.'],
    [/^Claude Code was not found\..*$/, 'لم يُعثر على Claude Code. ثبّته، أو حدد مساره من الإعدادات.', 'Claude Code was not found. Install it, or set its path in Settings.'],
    [/^Codex CLI was not found\..*$/, 'لم يُعثر على Codex. ثبّته، أو حدد مساره من الإعدادات.', 'Codex was not found. Install it, or set its path in Settings.'],
    [/^Codex is not signed in\..*$/, 'لم تسجّل الدخول إلى Codex. شغّل codex في الطرفية وسجّل الدخول، ثم حاول مرة أخرى.'],
    [/^(Claude Code|Codex) stopped \(exit (-?\w+)\)\.\s*$/, 'توقف $1 قبل أن يكمل (الرمز $2). حاول مرة أخرى.', '$1 stopped before it finished (code $2). Try again.']
  ];
  App.say = function (text) {
    var s = String(text === undefined || text === null ? '' : text).replace(/ \[line \d+\]$/, ''), ar = App.settings.lang === 'ar';
    for (var i = 0; i < M.length; i++) if (M[i][0].test(s)) return ar ? s.replace(M[i][0], M[i][1]) : M[i][2] ? s.replace(M[i][0], M[i][2]) : s;
    return s;
  };
})(window.App);
