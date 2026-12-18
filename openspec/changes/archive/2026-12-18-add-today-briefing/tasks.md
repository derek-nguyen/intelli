# Tasks

## 1. Offline Daily Briefing

- [x] 1.1 Extend `scripts/build.py` with a separate Today entry point and synthetic examples. Run `python3 scripts/build.py` and confirm that `today.html` opens offline and the generated `filing-desk.html` stays byte-for-byte unchanged.
- [x] 1.2 Display the sample label, local date, ranked priorities and today's remaining events. Add a browser test for event order and day boundaries with a fixed clock where UTC and local dates differ.
- [x] 1.3 Show each source's refresh time and state. Test that an empty, unavailable or outdated source produces its own message without disabling the other source.
- [x] 1.4 Document how to open the sample in the README. Follow those steps offline and check that the browser makes no external requests or storage writes on Today.

## 2. Access to SEC Filing Analysis

- [x] 2.1 Link **SEC Filing Analysis** to `./filing-desk.html`. Add a keyboard navigation test that saves a shortlist, visits Today, follows the link and verifies the same shortlist.
- [x] 2.2 Run `npm run test:browser` at desktop and phone sizes and verify both entry points remain usable without horizontal overflow. Run the existing Python and Node regression checks in the README.
