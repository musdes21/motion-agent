# Installation

**العربية في الأسفل: [التثبيت](#التثبيت)**

## Before you start

- After Effects 2020 (17.0) to 2026. One package for all of them.
- This beta has **no digital signature**. After Effects loads an unsigned panel only when Adobe's `PlayerDebugMode` setting is on. The installer explains this and asks before it turns the setting on. It applies to every CEP panel of your user account. The uninstaller turns it off again, but only where the installer turned it on.

## Windows

1. Extract the whole `MotionAgent-<version>-windows-unsigned.zip`.
2. Open `Install.cmd`. No administrator rights are needed. Windows may warn about an unknown publisher, because the package is not signed.
3. Restart After Effects and open **Window > Extensions > Motion Agent**.

To remove it: **Settings > Apps > Motion Agent for After Effects**, or `Uninstall.cmd`. Your chats and presets stay unless you choose to delete them.

For managed computers: `install.ps1 -Quiet -AllowUnsigned` and `uninstall.ps1 -Quiet [-RemoveData]`. Exit codes: 0 done, 1 failed, 2 cancelled.

## macOS

Not tested on a Mac yet. The scripts were tested on Windows with stand-ins for the macOS commands.

1. Extract `MotionAgent-<version>-macos-unsigned.zip`.
2. Open `Install.command`. If macOS blocks it, right-click it and choose **Open**.
3. Restart After Effects and open **Window > Extensions > Motion Agent**.

To remove it, open `Uninstall.command`.

## Update

Install the new version the same way. It replaces the old one and keeps your data. If copying fails, the previous version is put back.

## Where things are

| | Windows | macOS |
|---|---|---|
| Panel | `%APPDATA%\Adobe\CEP\extensions\com.motionagent.panel` | `~/Library/Application Support/Adobe/CEP/extensions/com.motionagent.panel` |
| Chats, presets | `%APPDATA%\Motion Agent` | `~/Library/Application Support/Motion Agent` |

## Check the download

Compare the file with `SHA256SUMS.txt`:

```powershell
Get-FileHash .\MotionAgent-1.0.0-windows-unsigned.zip
```

## Set up an engine

The library and quick tools work without one. The assistant needs **one** of these, installed from its official page and signed in with your own account:

- **Claude Code**: sign in from the panel, or with `claude auth login`. An Anthropic API key also works.
- **Codex**: sign in with `codex login`.

The panel checks both during the first run. The check sends no request and uses no credit.

---

<div dir="rtl">

## التثبيت

### قبل البدء
- After Effects من 2020 (17.0) إلى 2026، بحزمة واحدة لكل الإصدارات.
- هذه النسخة التجريبية **بلا توقيع رقمي**. لا يفتح After Effects لوحة غير موقعة إلا عند تفعيل إعداد `PlayerDebugMode` من Adobe. يشرح المثبّت ذلك ويسألك قبل تفعيله. يشمل الإعداد كل لوحات CEP في حسابك، وتعيده إزالة التثبيت كما كان إن كان المثبّت هو من فعّله.

### Windows
1. فك ضغط ملف Windows كاملًا.
2. افتح `Install.cmd`. لا يحتاج إلى صلاحيات المسؤول. قد يظهر تحذير «ناشر غير معروف» لأن الحزمة غير موقعة.
3. أعد تشغيل After Effects وافتح **Window > Extensions > Motion Agent**.

للإزالة: من تطبيقات Windows، أو عبر `Uninstall.cmd`. تبقى محادثاتك وإعداداتك المحفوظة ما لم تختر حذفها.

### macOS
لم يُختبر على جهاز Mac بعد. فك الضغط، ثم افتح `Install.command`. إذا منعه النظام فانقر عليه بالزر الأيمن واختر **Open**. للإزالة افتح `Uninstall.command`.

### المحرك
تعمل المكتبة والأدوات السريعة بلا محرك. يحتاج المساعد إلى **واحد** من هذين، مثبتًا من صفحته الرسمية ومسجلًا بحسابك:
- **Claude Code**: سجّل الدخول من اللوحة أو بالأمر `claude auth login`. يمكن أيضًا استخدام مفتاح Anthropic API.
- **Codex**: سجّل الدخول بالأمر `codex login`.

</div>
