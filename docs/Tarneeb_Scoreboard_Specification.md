# Tarneeb Scoreboard — Full Functional & Technical Specification

This specification documents the standalone, client-side Tarneeb scoreboard web application (HTML, CSS, and vanilla JavaScript with `localStorage` persistence). It covers all gameplay rules, scoring formulas, the zero-floor rule, player tracking, UI workflows, and edge-case behaviors required to build an equivalent scoreboard from scratch.

---

## 1. Match Structure & Players

* **Player Count:** Fixed 4 players per match. Names are customizable during match setup and editable without losing match structure.
* **Match Length:** Unlimited rounds. Rounds continue until one player leads alone with a cumulative total of **31 points or higher** (see *Match End & Winner*).
* **Dealer Rotation:** Tracks and displays the active dealer for each round (e.g., `Dealer: Player 4`), rotating sequentially across the 4 players each round. In the current round, tapping the dealer's name opens a list to choose another dealer. Rotation continues from the chosen player, and saved rounds are not changed.
* **Tricks Per Round:** Standard 13-trick Tarneeb deck distribution (`Total Tricks Played: X / 13`). A warning indicator (`⚠️`) displays whenever the sum is not equal to 13, and saving may ask for confirmation (see *Save Validation*).

---

## 2. Scoring Rules & Mathematical Formula

### Round 1: No Bids
* Round 1 is played **without bids**. Only the tricks won by each player are entered, and each trick is worth 1 point (e.g. 4 tricks = $+4$).
* `💀`, `❤️`, the zero floor, and the 13-trick alert apply as in any other round.
* Round 1 opens directly on trick entry. The bid entry view, `تعديل الطلبات`, and the `✅` quick-fill button are not shown.
* Bidding starts from Round 2. A Round 1 that was already saved with bids before this rule keeps its bids and scoring.

### Base Bid vs. Tricks Calculation (Round 2 Onward)
Each player's base round score is determined by their bid and the number of tricks they win in that round:

| Bid Type | Condition | Base Score | Example |
| :--- | :--- | :--- | :--- |
| **Bid 0** | `tricks === 0` (Made) | $+5$ | Bid 0, took 0 tricks = $+5$ |
| **Bid 0** | `tricks > 0` (Failed) | $-5$ | Bid 0, took 1 trick = $-5$ |
| **General Bids (2–5)** | `tricks >= bid` (Made) | $+\text{bid}$ | Bid 4, took 4 tricks = $+4$ |
| **General Bids (2–5)** | `tricks < bid` (Failed) | $-\text{bid}$ | Bid 4, took 3 tricks = $-4$ |
| **High Bids (7–13)** | `tricks >= bid` (Made) | $+(\text{bid} \times 2)$ | Bid 7 made = $+14$; Bid 8 made = $+16$ |
| **High Bids (7–13)** | `tricks < bid` (Failed) | $-(\text{bid} \times 2)$ | Bid 7, took 6 tricks = $-14$; Bid 8, took 7 tricks = $-16$ |

### Allowed Bids
* Allowed bids: **0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13**.
* **Bid 1 and Bid 6 are not allowed** for any player in any round.
* There is no minimum for the combined bids of the 4 players.

### Save Validation
A round can be saved once all 4 players have a valid bid (Round 1 needs no bids). The trick total does **not** have to equal 13: any other total shows the `⚠️` indicator but can still be saved.

| Trick Total | No player bid 0 | At least one player bid 0 |
| :--- | :--- | :--- |
| 0 (nothing entered) | Alert before saving | Alert before saving |
| 1 to 12 | Alert before saving | Saved directly |
| Exactly 13 | Saved directly | Saved directly |
| Above 13 | Alert before saving | Alert before saving |

* **Alert Content:** States whether the total is short or over, by how many tricks, and lists the tricks entered for each player.
* **Alert Buttons:** `رجوع` returns to the round with all entries kept. `إكمال الحفظ` saves the round as entered.

### Special Round Modifiers (Available Every Round & Stackable)
Two custom table modifiers can be applied in any round and stack on top of the base score:

1. **Skull Penalty (`💀` — $-5$ Points):**
   * An independent boolean toggle (`hasPenalty: true/false`) per player per round.
   * Multiple players can receive a skull penalty in the same round.
   * Deducts $5$ points from the player's round score regardless of whether they made or failed their bid (used for table mistakes/fouls).
2. **Heart Bonus Transfer (`❤️` — $+5$ / $-5$ Points):**
   * Strictly **one transfer per round** (`heartTransfer: { winnerId, targetId }` or `null`).
   * Pressing `❤️` on a player opens a pop-up listing the other 3 players and asks which player receives $-5$.
   * Selecting a target awards $+5$ to the clicked player (`winnerId`) and $-5$ to the chosen player (`targetId`).
   * **Replacement:** If another player already holds the `❤️` bonus in the current round, selecting a new player and target automatically replaces the previous transfer.
   * **Toggle Off:** Clicking `❤️` on the player who already holds it immediately clears the transfer (`null`) without reopening the pop-up.
   * **Cancel:** Clicking Cancel, the close (`×`) button, the backdrop, or `Escape` closes the pop-up with no state changes.

### Final Round Score & Zero-Floor Rule
For every player in a given round, the raw round delta is calculated first:

$$\text{Round Delta} = \text{Base Score} - (\text{hasPenalty} \;?\; 5 : 0) + (\text{isHeartWinner} \;?\; 5 : 0) - (\text{isHeartTarget} \;?\; 5 : 0)$$

**Zero-Floor Rule (No Negative Total Scores):**
* A player's cumulative total score **cannot go below $0$**.
* After each round, the player's new cumulative total is clamped at $0$:

$$\text{New Total Score} = \max\left(0,\; \text{Previous Total Score} + \text{Round Delta}\right)$$

* Because totals are recalculated sequentially from Round 1 to the latest completed round, if a past round is edited, all subsequent cumulative totals must be recalculated in order with the $\max(0, \dots)$ floor applied after each round.

### Worked Scoring Examples
* **Bid 0 at Zero Points:** Player has $0$ pts and bids 0. If they win 0 tricks, the new total is $0 + 5 = 5$. If they win any trick, the new total is $\max(0, 0 - 5) = 0$.
* **Heart Target at Zero Points:** A player with $0$ pts can be chosen as the `❤️` target. The $-5$ applies to their round delta and the zero floor still holds, while the winner receives the full $+5$.
* **Zero-Floor Example 1 (Start of Match):** Player has $0$ pts, bids 2, wins 2 tricks ($+2$), and gets a `💀` penalty ($-5$). Round delta is $-3$. New total score is $\max(0, 0 - 3) = 0$.
* **Zero-Floor Example 2 (Mid-Match Drop):** Player has $6$ pts, bids 8, wins 7 tricks ($-16$), and gets a `💀` penalty ($-5$). Round delta is $-21$. New total score is $\max(0, 6 - 21) = 0$.
* **Normal Deduction Above Zero:** Player has $25$ pts, bids 8, wins 7 tricks ($-16$), and gets a `💀` penalty ($-5$). Round delta is $-21$. New total score is $\max(0, 25 - 21) = 4$.
* **High Bid Made + Penalty:** Player has $10$ pts, bids 8, wins 8 tricks ($+16$), and gets a `💀` penalty ($-5$). Round delta is $+11$. New total score is $10 + 11 = 21$.

### King Status (`👑`)
* The **👑 King** is the single player with the highest cumulative total, provided that total is **17 points or higher** ($\text{totalScore} \ge 17$).
* There is never more than one King. If several players have 17 or more, only the one with the highest total is King.
* **Tie for King:** If two or more players share the highest total at 17 or above, there is **no King**. Each tied player shows a `⚔️ تعادل` badge beside their name until one of them leads alone.
* King status is recalculated after every round, edit, and undo. It does not affect scoring, and the *Mandatory Minimum Bid* still depends only on each player's own total.

### Mandatory Minimum Bid
A player's cumulative total score **at the start of a round** (before that round is scored) sets the lowest bid they may make in that round:

| Total Score at Start of Round | Minimum Bid | Allowed Bids |
| :--- | :--- | :--- |
| 0–16 | None | All allowed bids |
| 17–21 | **3** | 3, 4, 5, 7–13 |
| 22–26 | **4** | 4, 5, 7–13 |
| 27 or higher (including tie-break rounds) | **5** | 5, 7–13 |

* **Bid 0 is not allowed** once a player reaches 17 points, because it is below the minimum.
* The minimum applies to each player separately and is recalculated every round. If a player's total drops below a threshold, their minimum drops with it.
* The minimum affects only which bids are allowed. Scoring formulas are unchanged.
* **Edited past rounds:** If editing an earlier round raises a player's total so that a bid already saved in a later round falls below the new minimum, the saved bid is kept and scored as played. The app shows a warning (`⚠️`) on that bid and does not force a correction.

### Match End & Winner
* The match ends after the first saved round in which the highest cumulative total is **31 points or higher** and is held by one player only. The check runs after the whole round is scored, including `💀` and `❤️`.
* The player with the highest total wins. If several players reach 31 in the same round, the highest total among them wins.
* **Tie-break:** If two or more players share the highest total at 31 or above (e.g. 33 and 33), the match does not end. All 4 players play an extra round with the normal rules, and this repeats until one player leads alone with 31 or more.
* When the match ends, the app announces the winner and offers `New Game`. No further round can be started.
* Match end is recalculated after an edit or an undo. If the end condition no longer holds, the match continues. If an edit makes a player reach 31 in an earlier round, the match ends at that round, and later saved rounds are kept but not counted.
* **Example:** A player starts Round 8 with $23$ pts, so they must bid 4 or more. If they fail a bid of 4 ($-4$), they start Round 9 with $19$ pts and must bid 3 or more.

---

## 3. UI Architecture & User Flows

The interface is mobile-first (tested down to `375px` viewport width with zero horizontal overflow) and consists of four core components. The whole interface is in Arabic and laid out right-to-left (see *E. Arabic Interface*).

### Start Screen
* Shown when the link is opened: the word `طرنيب` in large type with strawberries for its dots (`img/word-on-red.svg`), and one button. Refreshing the same tab after entering does not show it again.
* The button reads `ابدأ`, or `أكمل المباراة` when a match with saved rounds is in progress.

### A. Vertical Live Standings
* Displays all 4 players ranked by cumulative score in a **vertical list** (`display: flex; flex-direction: column; gap: 8px;`) rather than a horizontal grid so that badges never push the 4th player off-screen.
* Each row is a horizontal flex line (`justify-content: space-between; align-items: center`):
  * **Start side (right in RTL):** Rank badge (`1st`, `2nd`, `3rd`, `4th`), player name (with `text-overflow: ellipsis` for long names), and the `👑 King` badge or the `⚔️` tie badge (`flex-shrink: 0`) as defined in *King Status*.
  * **End side (left in RTL):** Current cumulative total score (never below $0$).

* **Fixed Main Button:** `سجّل الجولة X` stays fixed at the bottom of the main page. After the match ends it becomes `مباراة جديدة`.

### B. Scorecard Matrix (Round History Table)
* Responsive table listing all played rounds and all 4 players. Rows are added as rounds are played.
* Each cell displays the player's round result, then their bid and tricks (`طلب 4 أخذ 3`; Round 1 shows tricks only), then their running total, with inline markers (`💀`, `❤️`, or `❤️ -5`) when modifiers were applied. The undo button sits beside the table title.
* Displays cumulative totals (floored at $0$) at the bottom or alongside standings.
* Selecting any previously saved round reopens it in the **Tricks & Scoring** modal with all saved bids, tricks, `💀` states, and `❤️` transfers restored for editing.

### C. Tricks & Scoring Modal
* **Header:** `Round X Tricks & Scoring` title and close (`×`) button.
* **Round Navigation Bar:** Previous (`←`) and Next (`→`) round buttons flanking `Round X` and `Dealer: [Name]`.
* **Tricks Counter Bar:** `Total Tricks Played: X / 13` pill with a warning icon (`⚠️`) whenever `X !== 13`.
* **Remainder Button:** When only one player's tricks have not been entered and the total is below 13, a button such as `الباقي 4 لـ [الاسم]` gives them the remaining tricks in one tap.
* **Player Rows (4 rows):**
  * **Player Column (right side in RTL):** Player name with two compact icon buttons directly beside it—`💀` (Skull Penalty) and `❤️` (Heart Bonus). Underneath sits the player's bid pill (`No Bid` or `Bid X`) and, if applicable, a `❤️ -5` target badge.
    * Active `💀` state: red border and subtle glow (`#ff4d4f`).
    * Active `❤️` state: rose-red border and glow (`#ff4d6d`).
  * **Center Controls:** Decrement (`-`) button, numeric trick counter (`0`–`13`; tapping it opens a grid of the numbers 0 to 13 under the player's row, and choosing one sets the tricks and closes the grid), Increment (`+`) button, and a **Quick-Fill Checkmark (`✅`)** button that instantly sets the player's tricks equal to their bid.
  * **Points Column (left side in RTL):** Live projected `Points` badge for that round, recalculating immediately on any trick, `💀`, or `❤️` change.
* **Rules Hint Footer:** Compact reference line summarizing `Bid 0 = ±5`, `Bids 2–5 = ±Bid`, `Bids ≥ 7 = +Double Bid (if made) | -Double Bid (if failed)`, `Bids 1 and 6 not allowed`, `Minimum Total Score = 0`, `Match ends at 31`, and `Minimum Bid: 17+ pts = 3, 22+ pts = 4, 27+ pts = 5`.
* **Action Buttons:** `Edit Bids` (opens the bid entry view for the active round, where bids 1 and 6 and bids below a player's mandatory minimum cannot be selected) and `Save & Next Round →` (commits round scores, updates matrix & standings, and opens the standings page). `Save & Next Round` is disabled while *Save Validation* fails.
* **Minimum Bid Hint:** In the bid entry view, a player with 17 points or more has a badge beside their name showing their minimum bid, e.g. `أقل طلب 4`.
* **Total in Bid Entry:** Every player's cumulative total is shown in large type on their row in the bid entry view.
* **Folded Bids:** Once a player's bid is chosen, their row folds to one line with the bid and total. Tapping the line opens it to change the bid. A bid below the minimum stays open until corrected.
* **Standings Button:** `الترتيب` in the modal header opens the standings page over the round without losing any entries.

### D. Heart Transfer Selection Pop-Up (`#modalHeartTransfer`)
* Rendered as a **direct child of `<body>`** with a higher `z-index` (e.g., `10050`) so it always stacks cleanly above the Tricks & Scoring modal.
* Content:
  * **Title:** `Heart Bonus (+5) for [Player Name]`
  * **Prompt:** `Choose which player receives -5 points this round:`
  * **Options:** 3 buttons showing the other 3 players' names (`-5 pts`), plus a `Cancel` button.

### E. Arabic Interface
* Set `<html lang="ar" dir="rtl">`. All labels, buttons, messages, and hints are in Arabic. English labels elsewhere in this document are references only.
* Use logical CSS properties (`margin-inline-start`, `inset-inline-end`) and mirror the round navigation arrows: Previous points right (`→`), Next points left (`←`).
* Wrap signed scores such as `+5` and `-5` in `<bdi dir="ltr">` so the sign stays in front of the number. Wrap player names in `<bdi>`.

| Reference Label | Arabic Text |
| :--- | :--- |
| Round X Tricks & Scoring | الجولة X: الأكلات والنقاط |
| Dealer: [Name] | الموزّع: [الاسم] |
| Total Tricks Played: X / 13 | مجموع الأكلات: X / 13 |
| No Bid / Bid X | بدون طلب / الطلب X |
| Points | النقاط |
| King | الملك |
| Tie for King | تعادل |
| Edit Bids | تعديل الطلبات |
| Save & Next Round | حفظ وعرض الترتيب |
| Standings | الترتيب |
| Standings after Round X | الترتيب بعد الجولة X |
| Start Round X | ابدأ الجولة X |
| Undo Last Round | تراجع عن آخر جولة |
| New Game | مباراة جديدة |
| Cancel | إلغاء |
| Heart Bonus (+5) for [Player Name] | مكافأة القلب (+5) لـ [الاسم] |
| Choose which player receives -5 points this round: | اختر اللاعب الذي يأخذ -5 في هذه الجولة: |
| [Player Name] wins the match | فاز [الاسم] بالمباراة |

### F. Standings Page
* Opens automatically after every newly saved round, and from the `الترتيب` button inside a round.
* Shows all 4 players in rank order with their cumulative total, their points in the last counted round, and the `👑` or `⚔️` badge.
* After a save, its main button starts the next round. When opened from inside a round, it returns to that round.
* **Win Screen:** When the match ends, a full red screen replaces this page, with the winner's name in large type, the final ranking, falling strawberries, and the sharing buttons. It reopens from the winner banner on the main page.

### G. Share Result
* Sharing is available only when the match has ended, on the win screen.
* `مشاركة صورة النتيجة` draws a 1080×1350 picture with the winner, final ranking, and date, and opens the phone's share menu. Where direct sharing is not supported, the picture is shown so it can be saved.
* `نسخ كنص` copies the final result as plain text ready for WhatsApp: the winner, the number of rounds, and all 4 players in rank order with their totals. A short message confirms the copy.
* If the browser blocks copying, the text is shown selected so it can be copied by hand.

### H. Match Log
* Every finished match is saved automatically with its date, number of rounds, and the final totals of all 4 players. The log opens from `سجل المباريات` on the main page and on the names page.
* **Wins:** The top of the log lists each player with their number of wins and matches played. Spelling differences in hamza and vowel marks are ignored, so `أحمد` and `احمد` count as one player.
* The log always follows the current match. If an undo or an edit reopens a finished match, its entry is removed until the match finishes again. Edits and renames update the entry.
* A match can be deleted from the log after confirmation. The newest 300 matches are kept.
* The log is stored only on the phone, under its own `localStorage` key (`tarneeb-scoreboard-log`), and is not affected by `New Game`.

### I. Undo & New Game Confirmation
* **Undo Last Round:** Removes the most recently saved round from the totals and reopens it with its bids, tricks, `💀`, and `❤️` intact, so it can be corrected and saved again. Pressing it again undoes the round before it. The button is disabled when no round is saved.
* **New Game Confirmation:** `New Game` first asks `هل تريد بدء مباراة جديدة؟ ستُحذف نقاط المباراة الحالية.` Data is cleared only after the user confirms. After a finished match, the message says that its result is saved in the log instead. Cancelling changes nothing.

---

## 4. State Schema & Persistence (`localStorage`)

All match data persists locally in the browser via `localStorage` so refreshing or closing the tab never loses an active game:

```json
{
  "players": [
    { "id": 0, "name": "Player 1" },
    { "id": 1, "name": "Player 2" },
    { "id": 2, "name": "Player 3" },
    { "id": 3, "name": "Player 4" }
  ],
  "currentRound": 1,
  "rounds": [
    {
      "roundNumber": 1,
      "dealerId": 0,
      "completed": false,
      "noBids": true,
      "bids": { "0": null, "1": null, "2": null, "3": null },
      "tricks": { "0": 2, "1": 4, "2": 0, "3": 7 },
      "penalties": { "0": true, "1": false, "2": false, "3": false },
      "heartTransfer": { "winnerId": 1, "targetId": 2 }
    }
  ]
}
```

### Key Engineering Requirements
* **Sequential Total Calculation with Zero-Floor:** Always compute cumulative player scores by iterating through completed rounds in order (`Round 1` $\rightarrow$ `Round N`) and clamping each step with `total = Math.max(0, total + roundDelta)`.
* **Minimum Bid Validation:** Derive each player's minimum bid from their computed total before the active round (`total >= 27 ? 5 : total >= 22 ? 4 : total >= 17 ? 3 : 0`, where `0` means no minimum). Do not store it in `localStorage`.
* **Match End:** Derive the finished state and the winner from the computed totals. Do not store them in `localStorage`.
* **Defensive State Hydration:** When loading from `localStorage`, default missing `penalties` flags to `false` and missing `heartTransfer` fields to `null` to prevent crashes from older saved sessions.
* **Clean Round Resets:** Reset all `penalties` to `false` and `heartTransfer` to `null` when advancing to a fresh round, clearing current round scores, or starting a New Game.
* **Mobile Touch & Event Handling:** Bind click handlers cleanly (handling clicks on inner emoji/text nodes without `pointer-events` or `e.target` mismatches).
* **Releases:** The `?v=` number in `index.html` and `VERSION` in `sw.js` must match. A test checks this.
* **Offline Use:** `sw.js` stores the app's files after the first visit, so it opens without internet. Online, the page always loads the newest release, and falls back to the stored one if the network takes over 3 seconds.
* **Several Windows:** Before every tap, and whenever the page becomes visible, the app checks whether the match changed in another window. If so, it shows the latest version instead of overwriting it.
* **Unsaved Edits:** Changes to a saved round survive a page refresh until they are saved or discarded.
* **Repeat Taps:** For 0.4 seconds after a screen change, a second tap in the same place is ignored.
* **Name Entry:** The keyboard's Next key moves to the next name. It never starts the match.

---

## 5. Visual Identity

* **Logo:** A flat strawberry whose leaves form a crown. It is used in the page header, the winner banner, the progress tracks, and the app icon. The start screen shows only the `طرنيب` wordmark.
* **Colors:** Strawberry red for headers, leaf green for primary actions and gains, gold for the King and the winner. Light and dark versions follow the device setting.
* **Player Colors:** Each player has one fixed color, shown with the first letter of their name everywhere they appear.
* **Icons:** Skull, heart, crown, tie, check, and warning are drawn in one style in `index.html`. The emoji in this document are references only, except in the copied result text.
* **Motion:** After a round is saved, players move from their old rank to the new one and strawberries fall when the match is won. All motion is off when the device asks for reduced motion.
