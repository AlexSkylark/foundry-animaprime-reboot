---
name: judging-cut-corners
description: How to judge thin lines and cut corners fairly; emulated scale misleads, clip-path is not put on whole pixels, borders are
metadata:
  type: feedback
---

Look at lines of 1 px in a browser started with `--force-device-scale-factor`, and with the element at a fraction of a pixel, as it stands in the real panel. Measure by mirroring the picture (left to right, top to bottom) and comparing pixels.

**Why:** the owner saw asymmetrical buttons (2026-12-23) that looked right on a test page at whole pixels. `clip-path` layers are not put on whole pixels, borders are; an emulated scale shows faults that are not there.
**How to apply:** for frames with two lines close together prefer a border with `corner-shape: bevel`. It becomes round in a browser without it: the owner allowed that for buttons only, other frames need his word. See [[static-page-of-foundry]].
