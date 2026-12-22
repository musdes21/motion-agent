---
name: Lower third
description: Name and title bar that slides in from the side, holds, and slides out.
name_ar: شريط اسم
description_ar: شريط للاسم والمسمى يدخل من الجانب ويثبت ثم يخرج.
---
1. Work in the active comp (or 1920x1080). Safe area: keep everything 96 px from the bottom and side edges.
2. A rounded rect add_shape bar (accent color) behind two add_text layers: name (bold, 54 px) and title (regular, 34 px, 70% opacity).
3. Parent the texts to a null "LT_CTRL" so the whole block moves as one.
4. In: the bar's width grows from 0 (scale X 0 -> 100, anchor on its left edge) over 0.4 s ease-out, texts fade and slide 30 px in 0.1 s later.
5. Hold 3 s, then reverse in 0.35 s with ease-in.
6. For Arabic, mirror it: anchor on the right edge, slide in from the right, right-justified text.
