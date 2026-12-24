# WP-038d · Notices when a unit is gone, and an option that looked chosen

|                 |                                        |
| --------------- | -------------------------------------- |
| **Lead**        | lead-interface                         |
| **State**       | built, checked without Foundry         |
| **Base commit** | 3ac5b08                                |
| **Branch**      | `wp/038d-notices`, in `.local/wt/038b` |
| **Depends on**  | WP-038c                                |

## Goal

Two notices of the fifth round in Foundry that say the wrong thing, and the dialog of a choice, whose first option seemed chosen.

## Result

1. **"Você não pode agir por este documento."** Nobody owns a unit that is gone, so the GM's client refused its player like a stranger. Who used the card now reads that the unit no longer exists. Everybody else is refused with the same words as before, also of a card they cannot see; nobody may do more than before.
2. **`OwnerGone`** is said before a roll, after one and in place of one, so it no longer speaks of rolling again: "A unidade de onde isto veio não existe mais."
3. **The golden frame** is only the focus. Chrome shows it when the last thing before the dialog was a key (a number of the hotbar, Enter) or a script, not after a click. An option has a hollow diamond beside it; a number had none and did look chosen. Numbers now have the diamond too. The notice for an empty answer spoke of a choice that was wrong; it now says what to do: "Para continuar, escolha como está pedido acima."

**Verified** on 2026-12-23: a test for each that fails with the old code; 3 in headless Chrome with real clicks and keys, on a page with our templates and styles, without Foundry.

**Not verified:** nothing was seen in Foundry. Steps: P30, P36.
