---
name: Kinetic title
description: Bold title that builds word by word with overshoot, a light sweep and a clean exit.
name_ar: عنوان حركي
description_ar: عنوان عريض يُبنى كلمة كلمة مع ارتداد ولمعة وخروج نظيف.
---
1. create_comp 1920x1080, 30 fps, 5 s, dark background (unless the user's comp exists).
2. One add_text layer per word (or per line for Arabic: keep Arabic words joined in one layer). Bold font, 140-180 px, centered.
3. Each word: scale 0 -> 108 -> 100 and opacity 0 -> 100 over 0.5 s, ease-out; stagger 0.08-0.12 s between words.
4. Light sweep: a white rectangle shape, rotated 20 deg, blendMode add, opacity 40, moving left -> right across the title over 0.6 s; set the title as its alpha track matte (duplicate the title if needed).
5. Hold, then exit in the last 0.5 s: position up 40 px and opacity to 0, ease-in.
6. motionBlur on for moving layers and the comp. render_frame at the middle and check spacing.
