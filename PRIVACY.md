# Privacy

**العربية في الأسفل: [الخصوصية](#الخصوصية)**

This describes what the software does. The legal privacy policy is a separate draft: [legal/PRIVACY_POLICY_DRAFT.md](legal/PRIVACY_POLICY_DRAFT.md).

## In short

- Motion Agent has no server and no telemetry. It sends nothing to its maker.
- When you send a message, the engine you chose sends it to its own provider: Anthropic for Claude Code, OpenAI for Codex. This happens on your account and under that provider's terms.
- The library and quick tools send nothing.

## What the AI provider receives

- Your message, the conversation and the pictures you attach.
- What the assistant reads to do the work: names and properties of compositions, layers, effects and fonts, text in layers, and file paths of footage.
- Frames of your composition, when the assistant looks at its result.
- For a reference video: still frames and measurements, not the video file.

Do not send work that your client does not allow you to share with an AI provider.

## What stays on your computer

| What | Where |
|---|---|
| Conversations, favourites, presets, prompts | `Motion Agent` folder in your user data, as plain JSON |
| Settings | The panel's local storage |
| API key (optional) | Windows data protection (DPAPI) or the macOS Keychain |
| Error log | The same folder. Keys, tokens, email addresses and your home folder are removed before writing |
| Frames, voice recordings, attachments | The system's temporary folder. Cleaned after about three days |

Claude Code and Codex keep their own histories and settings. Motion Agent does not change their global settings.

Dictation runs on your computer with whisper.cpp. The recording is not uploaded; the text goes to the provider only when you send it.

## Local connection

The engine reaches the panel through `127.0.0.1` only, on a random port with a random token for each session. Requests from web pages are refused.

## Licence and update checks

Both are off in this build. If a later version turns them on, a licence check sends the key and a one-way hash that identifies the device. An update check downloads a signed text file.

## Delete everything

Delete single conversations in History. The uninstaller can remove all of the panel's files and the API key. Settings in After Effects' CEP storage are not removed by the uninstaller.

---

<div dir="rtl">

## الخصوصية

- لا يملك Motion Agent خادمًا ولا يجمع بيانات استخدام، ولا يرسل شيئًا إلى صانعه.
- عند إرسال رسالة، يرسلها المحرك الذي اخترته إلى مزوّده: Anthropic مع Claude Code، وOpenAI مع Codex، بحسابك ووفق شروط المزوّد.
- لا ترسل المكتبة والأدوات السريعة شيئًا.

**ما يصل إلى المزوّد:** رسالتك والمحادثة والصور المرفقة، وما يقرؤه المساعد لإنجاز العمل: أسماء التراكيب والطبقات والمؤثرات والخطوط وخصائصها، والنصوص، ومسارات الملفات، وإطارات من التركيب عند فحص النتيجة. من الفيديو المرجعي تُرسل إطارات ثابتة وقياسات لا الملف نفسه.

لا ترسل عملًا لا يسمح عميلك بمشاركته مع مزوّد ذكاء اصطناعي.

**ما يبقى على جهازك:** المحادثات والإعدادات والحركات المحفوظة كملفات نصية غير مشفرة، ومفتاح API في التخزين المحمي للنظام، وسجل أخطاء تُحذف منه المفاتيح والعناوين. تُنظّف الملفات المؤقتة بعد نحو ثلاثة أيام. يعمل الإملاء الصوتي على جهازك دون رفع التسجيل.

**الحذف:** احذف المحادثات من السجل، أو اختر حذف البيانات عند إزالة التثبيت.

</div>
