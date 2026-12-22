# Design system

Quiet, dense and native to After Effects. One accent colour. Purple marks what is active or what to press next, nothing else.

## Colour

| Token | Dark | Use |
|---|---|---|
| `--bg` | `#171719` | Panel |
| `--surface`, `--raised`, `--hover` | `#202023`, `#29292e`, `#323238` | Cards, controls, hover |
| `--line`, `--line-strong` | `#35353c`, `#4a4a54` | Dividers, input borders |
| `--text`, `--soft` | `#f5f5f7`, `#b0b0ba` | Text, secondary text |
| `--primary`, `--primary-hover` | `#7c4df0`, `#8b5cf6` | Main button. Darker than the brand purple so that white text passes 4.5:1 |
| `--accent` | `#a78bfa` | Icons, links, selected |
| `--ok`, `--warn`, `--error` | `#34d399`, `#fbbf24`, `#f87171` | States, always with an icon or words |

The light theme redefines the same tokens. The UI tests measure at least 4.5:1 for all text in both themes.

## Type

Inter, IBM Plex Sans Arabic and JetBrains Mono, all bundled. 13 px base, 11.5 px small, weights 400, 500 and 600. Text size: small, medium, large.

## Space, shape, motion

- Spacing 4, 8, 12, 16, 24. Radius 6, 8, 12. Controls 32 px high.
- 120 ms for hover, 180 ms for panels. Nothing moves when the system asks for reduced motion.

## Widths

280, 320, 360, 420, 600 and 900 px are tested. Below 460 the extra context goes, below 380 the brand name goes, below 300 margins shrink, and from 600 content is centred with a maximum width.

## Arabic

- Layout mirrors through logical properties. Timelines, curves and before/after do not mirror.
- Paths, code, numbers and names are isolated with `bdi` or `dir="ltr"`, so mixed lines keep their order.
- Western digits in both languages.

## Icons and brand

Lucide, 16 px, 1.75 stroke. No emoji. Every icon button has a name and a tooltip.

The mark is an M drawn as a motion path that ends in a keyframe diamond. Files in `assets/brand/`; rules in [marketing/BRAND_GUIDE.md](../marketing/BRAND_GUIDE.md).

## Words

Short sentences, plain words. A button says what happens: "Approve and build", not "OK". An error says what happened and what to do next.
