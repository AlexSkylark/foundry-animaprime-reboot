---
name: status
description: Report the state of the project to the owner in Brazilian Portuguese — what is done, in flight, blocked, and what is needed from them. Use when the owner asks how things are going, and at the start and end of a session.
disable-model-invocation: true
---

Report where the project stands, to the owner, in Brazilian Portuguese.

1. Read `work/BOARD.md`. Run `git status --short` and `git log --oneline -10`. Run `npm run check`.
2. If the board disagrees with what you see (a package marked `in progress` with no open work, results not recorded),
   fix the board first.
3. Write the report. Keep it short enough to read in a minute:
   - **Onde estamos** — the current phase and the next gate, in one or two sentences.
   - **Concluído desde o último relato** — outcomes in play terms ("o rastreador de combate já alterna as facções"),
     not package numbers alone.
   - **Em andamento** — what is running and with whom.
   - **Preciso de você** — the open owner items (O1–O9 and anything newer), most blocking first, each with what it
     unblocks and your recommendation.
   - **Não verificado** — anything claimed but not yet observed in a running Foundry.
4. Do not pad. If nothing changed, say so in one line.
