# SETTER OS

A mobile-first, tap-to-log tracker for TikTok DM appointment setting (JeroAgency). It covers daily inbound and outbound counters, reactivation, a lead follow-up mini-CRM, booked calls and sales, a dated history, conversion analytics and a Monday-to-Sunday scorecard for the weekly review with Waseem.

It runs as a Claude Artifact, so there is no server to host. Data is stored in your private Claude storage.

## Where the data lives

* **Claude Artifact (normal use).** The page uses the Artifact runtime's `db` capability. Everything is saved under your own private path, `data/users/<your id>/app/…`, which only your signed-in account can read or write. Anyone else who opens the link sees an empty tracker. Data syncs to every device where you open the page while signed in to claude.ai.
  * `app`: settings (daily targets, preferences)
  * `app/days/<YYYY-MM-DD>`: one document per UK calendar date (counts and daily notes)
  * `app/leads/<id>`: one document per follow-up lead
  * `app/calls/<id>`: one document per booked call
* **Fallback.** If the page is opened somewhere without Claude storage (signed out, or a downloaded copy), it switches to browser-only storage and shows a warning banner. A full JSON backup and CSV exports are available in Settings either way.

Supabase isn't needed: the Artifact storage already gives you private, persistent, cross-device data with sign-in handled by claude.ai.

## Counting rules

* **Dates.** Every tap is filed under the Europe/London date at the moment it happens. This includes the GMT/BST clock changes. At midnight UK time the dashboard shows a fresh day at zero. Past days are never reset or deleted.
* **Two devices.** Each page load writes only its own counter slot inside the day document, and the day's total is the sum of all slots. Your phone and laptop therefore can't overwrite each other, and retries can't double count.
* **Saving.** Each change is queued and kept in a local journal until the store confirms it. Failed saves are retried with backoff. Taps made offline survive a refresh and save when the connection returns.
* **Booked calls** are never typed in as a number. They are counted from the Booked Calls table, so each appointment counts once, on its *booking date*, under its original source. Tapping +1 on a "calls booked" counter creates a quick appointment record that you can add details to later. Editing a call never adds a booking, and cancelling or rescheduling keeps it counted as booked.
* **Reactivation-assisted** calls keep their original inbound or outbound source and also appear in the reactivation count. Totals (total activity, unique calls booked) count each call once.
* **Attendance and sales** (showed, no-show, cancelled, won, deal value, cash) are attributed to the *appointment date*. Cash collected is tracked separately from deal value.
* **Estimated and unknown figures.** A day record can carry labels from an import: `meta.estimated` lists metrics entered as estimates, and `meta.unknown` lists metrics that weren't supplied. Unknown is different from a confirmed zero. Those metrics show as "est." or "Unknown", totals that include unknown days are marked "partial", and ratios that need unknown inputs aren't calculated. Typing or tapping a number for that day confirms it and removes the label. Bookings reported without prospect details are stored as call records marked `reported`, with no invented names, times or outcomes. They count once, and you can add details later.
* **Analytics.** Funnel percentages are labelled *period activity ratios*, because replies and bookings often come days after the first DM. Show-up rate, closing rate and revenue per call follow individual call records and are labelled *true cohort*. Any ratio with a zero denominator shows N/A.

## Project layout

```
setter-os/
  src/            page source: HTML, CSS and JS modules, concatenated in filename order
  build.js        builds dist/setter-os.html (the Artifact page) and dist/setter-os-standalone.html
  tests/          mock of the Artifact runtime + end-to-end Playwright tests
```

Build and test:

```bash
node setter-os/build.js
```

```bash
node setter-os/tests/run-tests.js
```

The tests run the real page in Chromium against a mock of the runtime (`tests/mock-claude.js`), with a controlled clock. They cover tapping, +5/+10, undo, manual correction, refresh, the midnight rollover, opening the next morning, BST/GMT boundaries, editing past days, adding and editing booked calls without double counting, changing a call's source, no-shows, won deals with partial cash, rescheduling, reactivation-assisted bookings, lead follow-ups, offline saves, two devices tapping at once, the weekly report and CSV/JSON exports, and a clean first start. Sample data exists only inside these throwaway test browsers.

## Known limits

* Old days are folded into one compact counter slot once they are two days old, so history stays fast to load. The store comfortably handles several years of days and a few thousand leads. If the lead list grows past about 1,500, a banner suggests clearing old completed leads (Settings → Housekeeping) after downloading a backup.
* Downloads use the Artifact runtime's file save. Where that's unavailable, exports open as text you can copy.
