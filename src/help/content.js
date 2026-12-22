// Single source for the in-app help panel AND the PDFs (tools/make-help-pdfs.mjs reads this file).
// quick = the cheat-sheet lines. full = the longer explanation. shot = screenshot id used in the full PDF.
// tabs = which app screens this section is shown first for.
export const PARTS = [
  { id: "daily", title: "Part 1 · Daily use", sub: "Everything you need to run a day." },
  { id: "admin", title: "Part 2 · Setup and admin", sub: "Do these once, or when something changes." },
];

export const SECTIONS = [
  {
    id: "start", part: "daily", tabs: ["today"], title: "Start the day", shot: "today", cap: "1 Fill from rotation · 2 on-duty count (green = inside your target) · 3 Float Bullpen · 4 tap any seat",
    quick: ["Open Today. The first time, tell it which unit is on duty.", "Add people from the roster (tap its + or drag), or tap the big 📋 Fill from rotation button in the upper right if you entered a rotation.", "Everyone on duty who has no seat waits in the Float Bullpen. Drag them onto seats."],
    full: [
      "The Today tab shows the unit that is on duty today. The first time you open the app, a card asks which unit is on duty. After that, the app counts the 24/24/24 rotation by itself.",
      "To look at or plan another date, tap the date at the top left of Today and pick one, or use the ◀ ▶ arrows to step a day at a time. A yellow note says it is not today. Any other date is the same saved day you see on the Planner tab, so the two always match, and Fill from rotation uses the rotation entered for that date. Tap Back to today to return to the live board.",
      "The Hide extra tabs button at the right end of the tab bar hides every tab except Today and Planner. Tap More tabs to bring them back. It is remembered on this device only. If you are on a hidden tab, its button stays so you can see where you are.",
      "Add people to the day from the Roster list: tap the + beside a name, or drag the name onto the board. Everyone on duty who is not in a seat waits in the Float Bullpen, and counts toward staffing. Seat them by dragging a name onto a seat, or tap a seat and pick.",
      "The green or red pill at the top shows how many are on duty against your targets. Green means inside the range.",
      "If your rotation is entered on the Rotations tab, tap the big 📋 Fill from rotation button in the upper right of the board to seat the people entered for today. It is gray when nothing is entered for the date. It only runs when you tap it. You can change anything on the board afterwards without changing the rotation.",
    ],
  },
  {
    id: "move", part: "daily", tabs: ["today", "planner"], title: "Move people", shot: "picker",
    quick: ["Drag a name onto a seat. On a touch screen, press and hold the name first.", "Or tap a seat and pick from the list of people who qualify.", "A seat that needs a cert won't take someone without it."],
    full: [
      "Drag a name from the roster list onto a seat. On an iPad, iPhone or Android, press and hold on the name for a moment, then drag. Dropping on a filled seat replaces that person.",
      "While you drag on a touch screen, hold the name near the top or bottom of the screen and the page scrolls by itself. Move back toward the middle to slow down, then drop on the seat.",
      "If dragging is awkward, tap any seat. A list opens showing only the people who qualify for that seat. Tap one. Each name shows where that person already sits (📌) or that they are still waiting for a seat (⏳).",
      "To mark a seat as a trade, overtime or swap, tap the seat and pick Trade, OT or Swap under Mark this seat today. The mark shows beside the name and on the printout. It goes away on its own if someone else takes the seat. Tap the same mark again to remove it.",
      "Seats can require a certification (paramedic, officer, operator, tillerman). The app refuses a drop that doesn't qualify. A paramedic counts as an EMT, and a second FFIC counts as an officer, unless you turn those rules off in Under the Hood.",
      "Mark people out (vacation, sick and so on) on the Roster tab. Absent people cannot be put on duty or seated by hand.",
    ],
  },
  {
    id: "bullpen", part: "daily", tabs: ["today", "planner"], title: "Float Bullpen", shot: null,
    quick: ["The Float Bullpen holds people who are on duty but not in a seat. They count toward staffing.", "⚑ flags a float, ▲▼ sets which float goes first, ½ marks a half shift, ✕ takes someone off duty.", "Seat floats seats the floats in order. It only runs when you tap it."],
    full: [
      "Anyone on duty without a seat waits in the Float Bullpen. The on-duty count is the people in seats plus the people in the bullpen. Nothing else is counted.",
      "Drag a name out of a seat and onto the bullpen, or tap the ✕ on a seat, to take them out of the seat. They stay on duty. Drag a name onto a seat to seat them. Drag a roster name onto the bullpen to put them on duty.",
      "⚑ flags a float. Floats list first, marked F1, F2 and so on. ▲ and ▼ change who is first. Seat floats then seats Float 1 into the first empty seat they qualify for, then Float 2, and so on. It never moves anyone who is already seated.",
      "½ marks someone for half a shift: tap once for the first half, again for the second half, again for a full shift. A half shift counts as 0.5. On bullpen rows the ½ button is for someone who works only part of the shift.",
      "Two riders in one seat: tap ½ on a seated person. The seat splits and shows a second slot. Tap it to pick the second rider, and type in the note box who rides when (it does not have to be an even half). Together the two riders count as one person, so the seat counts 1. If you leave the second slot empty, the first rider counts 0.5 until you fill it. Tap ½ again to go back to one rider, and the second rider moves to the Float Bullpen. The note and both names print on the staffing sheet.",
      "✕ on a bullpen row takes the person off today's duty list. It asks nothing, because it only changes this day's board. The person stays on the Roster. Deleting someone from the Roster tab is separate, and that one asks.",
    ],
  },
  {
    id: "print", part: "daily", tabs: ["today", "planner"], title: "Print the sheet", shot: null,
    quick: ["Tap 🖨 Print. A one-page sheet opens with the logo, the board, duties and notes.", "Use the browser's print dialog, or choose Save as PDF."],
    full: [
      "Print builds a one-page sheet: logo header, who is on each apparatus, unassigned people, a Days Off list (people on this shift marked off on the Roster, shown on today's sheet only), daily and weekly duties and shift notes.",
      "If nothing opens, your browser blocked the pop-up. Allow pop-ups for the site and try again. What prints can be changed under Under the Hood, Logo and printout.",
    ],
  },
  {
    id: "planner", part: "daily", tabs: ["planner"], title: "Plan other days", shot: "planner",
    quick: ["Planner shows the month. Tap a day to build that day's board.", "📋 Copy Previous copies the last planned day forward."],
    full: [
      "The Planner is a month calendar colored by shift unit. Tap a day to open its board, then use the same Fill from rotation, Float Bullpen, drag and print tools as Today.",
      "Copy Previous copies an earlier planned day onto the day you have open.",
      "⚙ Shift Calendar fixes the calendar if it is ever off: pick any date and which unit works it.",
    ],
  },
  {
    id: "rotations", part: "daily", tabs: ["rotations"], title: "Rotations", shot: "rotations", cap: "1 Unit · 2 Station · 3 One row per shift · 4 Pick a person for each seat",
    quick: ["Enter what your rotation already is: pick a unit and a station, then pick who sits where on each shift.", "On Today, tap 📋 Fill from rotation to seat that day's entries. Nothing fills by itself.", "Absent or uncertified people are still seated, with a ⚠ so you can fix it. Only the edit passcode can change rotations."],
    full: [
      "This tab is where you type in your rotation. It does not build or calculate one. Pick a unit (1, 2 or 3) and a station. Each row is a shift when that unit is on duty, every third day. Pick a person in each seat for each row, and leave a seat blank if the rotation does not say.",
      "Rotating crew (above the table) saves typing. Tap the blue ? How to use this page button for the steps. Add the positions that rotate (Add seats from a rig adds a whole rig at once), pick who rides each one on shift 1, pick the date of shift 1 and how many shifts to build, check the 4-shift preview, then tap Build rotation. Every shift after the first, everyone steps down one position, and the last position wraps back to the top. Position names are the seat names from the Today view, picked from a list, so they always match. Seats that do not rotate (battalion, truck officer, squad) are left out and never touched. You can still change any single shift in the table afterward. If seats already hold someone different, it asks before replacing them. Edit the rigs and seats is folded away under the crew box because it is rarely needed.",
      "Rigs and seats are edited on the Apparatus tab, not here. Float A and Float B are positions in the Rotating crew list: Fill from rotation puts those two people on duty in the Float Bullpen, in that order, and takes them out of any seat they held. Hide extra tabs also hides Rotations.",
      "A ⚠ in a cell means that person does not hold the cert the seat asks for, or is entered in two seats on the same date. It is only a heads-up. Show 10 more shifts adds rows further ahead, and Show shifts starting lets you jump to any date.",
      "Copy Table and Export CSV give you the table for other programs. Print makes a one-page sheet. Clear this table removes every entry for that station on that unit's shifts.",
      "On the Today tab or a Planner day, 📋 Fill from rotation seats the people entered for that date. It asks first if it would replace someone already seated. Absent people are seated but not counted on duty, and anyone without the cert is seated, and both get a ⚠ on the seat and in a short report. Seats the rotation does not mention are left alone.",
      "Each station keeps its own rotation. Next to the Fill button is a station chooser: pick one station and the button fills only that station's seats (the numbers show how many seats are entered for each), or leave it on All stations. Station 23 can enter and fill its rotation without Station 22 having to do anything.",
      "When shared data is on, the rotation is a shared, living document: an entry made on one device shows up on the others within about 20 seconds. If two people edit different seats at nearly the same time, both edits are kept. If two people change the SAME seat at the same time, the earlier save wins and the other person is told.",
      "A rotation is a plan to see where people may be on future dates. It does not replace ESO Rosters. When shared data is on, only the edit passcode can change rotations.",
    ],
  },
  {
    id: "roster", part: "daily", tabs: ["roster"], title: "Roster and absences", shot: "roster", cap: "1 Search by name or badge · 2 Import Spreadsheet",
    quick: ["Search by name or badge. Filter by cert, unit or absence.", "Tap the quick buttons to mark someone out. Edit with ✎.", "+ Add Person for anyone new."],
    full: [
      "The Roster lists everyone with their rank, home station, certs and unit. Search by name or badge number, or filter by cert, unit and absence.",
      "Quick buttons mark a person absent with one tap. Edit (✎) changes rank, certs, home station and whether they are a second FFIC. Changing the rank adds the certs that rank implies. Delete always asks first.",
      "Names show as last name only. Two people with the same last name show a first initial.",
    ],
  },
  {
    id: "setup", part: "admin", tabs: ["start"], title: "First-time setup", shot: null,
    quick: ["Open the link. Add it to your home screen (Share, then Add to Home Screen; on Android use the browser menu, Install app).", "Load your roster file: Under the Hood, Data, import.", "Each device keeps its own copy unless you turn on Shared data (see Share across devices)."],
    full: [
      "The first visit needs internet. After that the app also works with no signal.",
      "To install: on iPhone or iPad in Safari, tap Share, then Add to Home Screen. On Android in Chrome, open the menu and choose Install app.",
      "Load your roster file once per device (Under the Hood, Data, import). The roster file holds names and badge numbers, so share it only with people who should have it. It is never part of the public site.",
    ],
  },
  {
    id: "import", part: "admin", tabs: ["roster"], title: "Import a new roster sheet", shot: null,
    quick: ["Roster tab, Import Spreadsheet, choose the .xlsx.", "Pick Replace, Merge or Add only, review the changes, then Apply.", "New people get a cert form. Fill it in before applying."],
    full: [
      "Import reads the colored shift assignment sheet: unit blocks, rank, station and badge number.",
      "Replace swaps in the whole new roster and keeps people it matches. Merge updates matches and adds new people. Add only never changes anyone who already exists. The preview lists every change, and in Replace mode it lets you choose who to remove.",
      "The sheet has no certifications. Existing people keep their certs. New people appear in a form so you can set theirs.",
    ],
  },
  {
    id: "stations", part: "admin", tabs: ["stations"], title: "Stations and apparatus", shot: null,
    quick: ["Add or edit stations, apparatus and seats.", "Each apparatus has seats. Each seat can require a cert."],
    full: [
      "Each station has apparatus, and each apparatus has seats. A seat can require a cert. Use ✎ to rename or change them and ✕ to remove (it asks first).",
      "Each apparatus has a minimum staffing number and a list of seats, and each seat can require a cert.",
    ],
  },
  {
    id: "settings", part: "admin", tabs: ["settings"], title: "Settings", shot: null,
    quick: ["Set the on-duty minimum and maximum.", "Daily duties repeat every day. Weekly duties change by weekday. Both print."],
    full: [
      "Thresholds set the on-duty range that turns the Today pill green.",
      "Daily duties print on every sheet. Weekly duties let you set a different line for each weekday.",
    ],
  },
  {
    id: "hood", part: "admin", tabs: ["hood"], title: "Under the Hood", shot: "hood",
    quick: ["Staffing targets, minimums and required certs per seat.", "Rules: paramedic fills an EMT seat, second FFIC fills an officer seat.", "Rank to cert table, absence types, logo and print options."],
    full: [
      "This is where the rules live. Every change takes effect right away.",
      "Staffing targets and per-apparatus minimums decide when something shows as staffed. Each seat can require a cert.",
      "The rank table decides which certs a rank assumes. Everyone above firefighter is treated as a paramedic. Apply rank rules to the roster updates everyone. It only adds certs and never removes them.",
      "You can rename absence types, upload your logo and choose what prints.",
    ],
  },
  {
    id: "share", part: "admin", tabs: ["hood"], title: "Share across devices (live)", shot: null,
    quick: ["Under the Hood, Shared data: one online copy every device sees and edits.", "Two passcodes (view, edit). Copy join link to add a device.", "Free projects pause after about a week of no use. Press Resume in the dashboard."],
    full: [
      "One person sets this up once: create a free project at supabase.com, open its SQL Editor, paste docs/shared-setup.sql from this app's repository, change the two passcode lines (12+ characters, different) and run it. Copy the Project URL and the publishable key (never the secret key) from the project's API settings.",
      "In the app: Under the Hood, Shared data. Enter the URL, key and edit passcode, Connect, then Upload this device's data. For each other device press Copy join link (type the passcode to put in it) and send it. A link holds a passcode, so treat it like a key.",
      "Edits reach other devices in about 20 seconds. If two people change the same item, whoever saved first wins and the other is told. View-only devices can look, print and copy but not save. With no signal, changes wait on the device and send later.",
      "The roster, badges and boards then live on that online service. Free projects pause after about a week of low use; open the project and press Resume. Save a snapshot to your OneDrive now and then.",
    ],
  },
  {
    id: "backup", part: "admin", tabs: ["hood"], title: "Back up and restore", shot: null,
    quick: ["Under the Hood, Data: Export roster and settings, or Full backup. Import restores it.", "Clearing browser data erases the device's copy."],
    full: [
      "Without Shared data, everything is stored in this browser on this device only. Export roster and settings makes a file for another device. Full backup also includes the day boards and planner. Import restores either.",
      "Clearing the browser's site data erases the device's copy, so keep a recent backup somewhere else.",
    ],
  },
  {
    id: "trouble", part: "admin", tabs: ["start", "today", "planner", "roster", "rotations", "stations", "settings", "hood"], title: "If something looks wrong", shot: null,
    quick: ["Red saving banner: storage is full or blocked. Export a backup, use a normal window.", "After an update, close and reopen the app twice.", "A seat refuses someone: check its required cert."],
    full: [
      "A red banner saying the device could not save means the browser's storage is full or blocked, often by private browsing. Export a backup and switch to a normal window. After an update, close and reopen the app once or twice.",
      "If a seat will not take a person, check the seat's required cert under Under the Hood and the person's certs on the Roster.",
    ],
  },
];

export const TAB_TO_SECTION = { start: "setup", today: "start", planner: "planner", rotations: "rotations", roster: "roster", stations: "stations", settings: "settings", hood: "hood" };
