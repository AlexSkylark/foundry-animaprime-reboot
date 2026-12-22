---
name: proofs-are-vector
description: The owner's visual proofs PDF is vector at 1 unit = 1 CSS px; measure by decoding its content streams, never by sampling the PNG pages
metadata:
  type: reference
---

The owner's proofs (`.local/provas/*.pdf`, made with ReportLab) hold exact colours, gradients, boxes and font sizes as drawing instructions, 1 unit = 1 CSS px. A short Python script (zlib + ASCII85, standard library only) lists them all; the PNG pages are 1.567 times larger and only good for looking.

**Why:** sampling gives wrong values where there are gradients and anti-aliasing; the decoded list settled every size and contrast question of WP-030. **How to apply:** if new proofs arrive as PDF, decode them first and give the visual-designer the list. Text widths can be checked with Pillow, which opens the `.woff2` files of `assets/fonts/`; in Inter and Cormorant they equal the proofs, so Portuguese label fits can be measured without a browser.
