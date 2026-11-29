# P02-US06 Test sheet: raise-to-complete journey

Site: your Netlify address.  Tester: ____________  Date: ____________

Result column shows the outcome of the automated runs on 29 Nov 2026: 56 checks against the live backend, 41 checks driving the real screens in a browser (guest on a phone-sized window, supervisor, staff, manager and a signed-in non-staff account, including decoding a printed QR code), and a separate overdue and late-completion check. Please also run each case by hand on a phone before the Sprint Review and overwrite the result if it differs.

| # | Test case | Steps | Expected result | Result | Jira bug |
|---|---|---|---|---|---|
| 1 | Catalogue | Open the guest app | 22 services in 5 categories (Housekeeping, Food and Beverage, Maintenance, Front Office, Laundry), each with a target time | Pass | |
| 2 | Request from the QR link | Open `/?room=204`, tap Fresh towels, add note, press Send | Room 204 already filled; confirmation shows ID like R-0001 and status Open | Pass | |
| 3 | Missing room number | Open `/` with no room, tap a service, press Send with room empty | Not sent; app asks for the room number (a room box also shows at the top of the home screen) | Pass | |
| 4 | Double tap on Send | Press Send twice quickly | Only one request is created; same ID returned | Pass | |
| 5 | Guest tracks status | Open My Requests, press Refresh after staff acts | Only this guest's requests; status and "Expected by" time shown; another phone sees none of them | Pass | |
| 6 | Staff list order | Staff sign in with 3 requests raised at different times | Open and in-progress requests, oldest at the top, with ID, room, service, time raised, due time, assignee | Pass | |
| 7 | Guest opens staff view | Open `/staff.html` without signing in | Only the sign-in form; no requests visible | Pass | |
| 8 | Assign and My Tasks | Supervisor assigns a request to a named staff member | Assignee shown; that person sees it in My Tasks; a different staff member cannot start it | Pass | |
| 9 | Start and Complete | Assigned staff taps Start then Complete | In Progress then Completed, with time and name recorded for each step; cannot complete twice | Pass | |
| 10 | Overdue, rating and report | Leave a request past its target time, complete it late, guest rates it, manager opens Daily report | Red Overdue flag, then counted as a late completion; rating visible to the manager; report shows totals, overdue, late completions, average response time, average rating and per-category figures | Pass | |

Defects: log each in Jira as a Bug linked to P02-US06. Two fixes from the brief are already built in: a request cannot be sent without a valid room number (HGSR-21), and the "Request sent" confirmation opens on top of the screen (HGSR-49).
