# WP-038c · Chat cards, windows and editor after the fourth round in Foundry

|                 |                                           |
| --------------- | ----------------------------------------- |
| **Lead**        | lead-interface                            |
| **State**       | built, checked without Foundry            |
| **Base commit** | 01003bd                                   |
| **Branch**      | `wp/038c-round-four`, in `.local/wt/038b` |
| **Depends on**  | WP-038b, WP-042                           |

## Goal

Four findings: a button that cannot work and a wrong notice once the item of a waiting card is deleted; ten seconds of waiting for a closed window; the head of a tall card pushed off the page; problems of a script visited from the inside out.

## Result

1. **Item or unit gone.** A card that waits for its choice then says so to everybody ("Não dá mais para escolher os dados…"), a player has no button and the GM keeps "Encerrar sem rolar". From an open dialog only the true notice comes, whether it is rolled or closed.
2. **Closed windows.** Styles are not put into a popped-out window that is closed. One that closes while they load is not waited for, and the load it breaks off is no failure: Chrome reports it as one, so opening failed at once with the same message. Styles that fail in an open window fail as before.
3. **Head of a tall card.** Beside a closed sidebar newer messages pushed it up by their own height. Head and × now stay at the top of the page as long as any of the card is there; the row with its name goes below them until one scrolls up. Shrinking the card instead was tried: it squeezed a player's own result whenever other messages stood beside it.
4. **"Ir ao próximo problema"** goes down the page: the lines of a block stand below all that is in it, and their order was taken for that of the controls.

**Verified** on 2026-12-23: a test for 1, 2 and 4 that fails with the old code; for 3 only that its shorter selector finds no other button. 2 in headless Chrome with real browser windows, without Foundry: old 10,006 ms and a failure, new 5 ms; closed while loading: old a failure, new none. 3 before and after on a page that imitates Foundry's markup.

**Not verified:** nothing was seen in Foundry. Steps: P30, P33, P35, Q30.
