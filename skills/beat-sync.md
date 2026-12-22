---
name: Beat sync
description: Cut or pulse animation on the beats of a music track.
name_ar: مزامنة الإيقاع
description_ar: تحريك أو قص المشاهد على ضربات الموسيقى.
---
1. Find the music: list_items type audio, or ask for the file path.
2. detect_beats on the file (mode "grid" for a steady pulse, "onsets" for every hit). Note the BPM.
3. add_beat_markers to put them on the music layer (or the comp) so the user can see them.
4. Pulse: on the target layer, set_keyframes on scale at every beat: 100 -> 106 at the beat, back to 100 two frames later (ease-out).
5. Cuts: split visuals on every 1st beat of a bar (every 4 beats) unless the user asks otherwise.
6. Keep it tasteful: not every beat needs motion; accent the strong ones (strength above 0.7).
