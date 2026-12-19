# Connect BHBCapp to the BHBC Worship Team spreadsheet

Once this is set up, everyone logs in to BHBCapp, and the spreadsheet is the one place the team, the line-ups, "can't make it" notes and meeting summaries live. You do it once, in about 10 minutes, on a computer.

Your spreadsheet: **BHBC Worship Team**. Files go into your Drive folder (Meetings, Line-ups and Backups subfolders are made for you).

## 1. Paste the script

1. Open the **BHBC Worship Team** spreadsheet.
2. Click **Extensions → Apps Script**. A new tab opens. Click **Untitled project** at the top and rename it **BHBCapp**.
3. Click the gear (**Project Settings**) on the left. Under **Time zone**, choose **(GMT+07:00) Bangkok**. Tick **Show "appsscript.json" manifest file in editor**.
4. Click **Editor** (the `< >` icon) on the left.
5. Click **Code.gs**, select everything in it and delete it. Open [Code.gs](https://raw.githubusercontent.com/macgonz/worship-team-planner/main/apps-script/Code.gs), select everything, copy it, and paste it into the empty **Code.gs**.
6. Click **appsscript.json**, replace everything with the contents of [appsscript.json](https://raw.githubusercontent.com/macgonz/worship-team-planner/main/apps-script/appsscript.json).
7. Click the **Save** icon (the disk).

## 2. Set up the sheet

1. In the toolbar, choose **setupSheet** from the function list, then click **Run**.
2. Google asks for permission: **Review permissions** → choose your account → **Advanced** → **Go to BHBCapp (unsafe)** → **Allow**. ("Unsafe" only means Google hasn't reviewed your own script.)
3. Go back to the spreadsheet. You now have these tabs:
   - **Start here**: how the sheet works.
   - **Team**: one row per person, a checkbox for each role.
   - **Access**: who can log in: **User Name** (what they type to log in), **Display Name** (the name shown in the app and on the Schedule), Role, Admin access, Last log-in, Password (hidden).
   - **Schedule**: one row per Sunday, a dropdown in each cell.
   - **Can't make it**, **Rules**, **Change log**, **Meetings**.
   - Your old tabs are kept as **Old Team** and **Old Data**. Delete them once you're happy.
4. On the **Team** tab, tick **Rehearsal leader** for anyone who can lead rehearsal. (The pianist leads by default, set on the **Rules** tab.)

## 3. Publish it as a web app

1. In Apps Script, click **Deploy → New deployment**.
2. Click the gear next to **Select type** and choose **Web app**.
3. Description: `BHBCapp`. **Execute as: Me**. **Who has access: Anyone**.
4. Click **Deploy**, then copy the **Web app URL** (it starts with `https://script.google.com/macros/s/` and ends with `/exec`).

"Anyone" lets the app reach the script without a Google sign-in. People still need their BHBCapp password, and the script checks what each person may see and change. The spreadsheet itself stays private.

## 4. Connect the app

Send the web app URL to Claude, who puts it in `js/config.js`. From then on everyone who opens BHBCapp gets the log-in screen.

To try it on your own phone first: in BHBCapp, open **Settings → Spreadsheet connection**, paste the URL and save. Only that phone connects.

The first time you log in as Mark, the app offers to copy the line-ups saved on your phone into the spreadsheet. Choose **OK** to keep your current line-ups, or **Cancel** to build a new year from the Team tab.

## Everyday use

- **User names**: people log in by typing their **User Name** from the **Access** tab (capitals and extra spaces don't matter). Each user name must be on the Access tab only once. The Team tab's User Name column is just for reference; the two tabs are linked by **Display Name**, so keep Display Names the same on both tabs and on the Schedule.
- **Columns**: the script finds columns by their header, so you can move columns or add new ones. Don't rename the headers it uses (User Name, Display Name, Role, Admin access, Last log-in, Password, the role names, Max a month, Max a year, Away dates, Notes).
- **Passwords**: open the **Access** tab and show the hidden column E (**Password**). Either type a password in a person's cell (it works at once, and the app scrambles it after their first log-in), or leave it empty so they make their own the first time. To reset one, type a new one or clear the cell, or use the app's **Admin** tab (Super User): **Reset password** gives a 6-digit code that works once within 48 hours, and the person makes a new password after logging in with it. Setting or clearing a password here also ends a 10-minute lock-out. Tip: format column E as plain text so passwords like 0123 keep their leading zero.
- **Adding someone**: add a row on the **Team** tab (tick their roles) and on the **Access** tab (Role and Admin access). The Super User can also add, change and remove Access rows from the app's **Admin** tab; the Team tab is still edited in the sheet.
- **Editing in the sheet**: names you type on the **Schedule** tab count as "set by hand", so rebuilding in the app keeps them. The app picks up sheet edits within a minute, or when someone reopens it.
- **Backups**: a JSON copy of everything goes into the Backups folder every night.
- **When the script is updated**: paste the new Code.gs, save, then **Deploy → Manage deployments → ✎ (Edit) → Version: New version → Deploy**. The URL stays the same.

## Keeping the app fast

The script keeps a copy of the app's data in Google's cache, so opening the app doesn't read the sheet each time. Any change (in the app, or typed into the sheet, including adding or deleting rows) makes the next opening read the sheet again, once, and keep a fresh copy.

Run **finishSetup** once after pasting a new Code.gs: in the Apps Script editor, pick **finishSetup** in the function list at the top, press **▶ Run**, and allow it if asked (**Review permissions** → your account → **Advanced** → **Go to BHBCapp** → **Allow**). It allows calendar links and turns on four timers (see **Triggers**, the clock icon on the left):
- **onSheetEdit** and **onSheetChange**: tell the app when someone edits the sheet, or adds or deletes rows;
- **dailyBackup**: the nightly backup;
- **refreshFeeds**: re-reads linked calendars every 30 minutes.

Each phone also keeps its own copy. When the app opens it asks the script whether anything changed since that copy (the data, a linked calendar, the date, or the person's access). If nothing did, the answer is tiny and the phone keeps its copy; otherwise it gets everything.

Running it again is safe: it only adds timers that are missing. To see how long requests take, open **Executions** (the list icon on the left).

## Who can do what

| | Sunday and Month | My Sundays | Can't make it | Change line-ups | Team and Rules | Meetings | Settings |
|---|---|---|---|---|---|---|---|
| **Super User** | All year | ✓ | ✓ | Everything | Change | ✓ | All |
| **Full Access** | All year | ✓ | ✓ | Everything | Change | ✓ | Theme, password |
| **Worship Team admin** | All year | ✓ | ✓ | Worship Team rows | View | – | Theme, password |
| **Sunday School Teachers admin** | All year | ✓ | ✓ | Kids and juniors | View | – | Theme, password |

The kids and juniors teachers are in the app's **Schedules › Teaching** section, and the ushers in **Schedules › Ushers**. Everyone on those lists sees the whole year there. The Sunday School Teachers admin keeps the Teaching list (who teaches Kids or Juniors, their limits and away dates) and the Usher admin keeps the Ushers list; the script takes only their own roles from those changes, and limits or away dates only for people who serve nowhere else. Full Access and the Super User change everything.
| **Usher admin** | All year | ✓ | ✓ | Ushers | View | – | Theme, password |
| **User** | This month only | ✓ | For themselves | – | – | – | Theme, password |

Super User: set **Admin access** to *Super User* on the Access tab (Role: Admin). Only a Super User sees the church name, service time and spreadsheet connection in Settings. The church name and service time are saved on the **Rules** tab for everyone. Minutes of meetings (Officers › Meetings) are uploaded by whoever has *Meetings* in the **Extra tabs** column; the files go into the minutes folder on Drive and each meeting is a row on the **Minutes** tab. Phone notices are sent by the script itself: it makes its own signing key the first time and keeps it (with each phone's notice address) in the script properties, so there is nothing to set up. Everyone logs out from the bottom of the **Me** tab.

An Admin with no Admin access set is treated as a User.

## Extra tabs (Schedules, Survey, Finance)

The **Access** tab has an **Extra tabs** column (the script adds it, after the last column, the first time it runs). Type the extra tabs a person gets, separated by commas: **Schedules**, **Survey**, **Finance**. It starts with Ivan on *Schedules, Survey* and Melcris on *Finance*. A Super User gets them all.

## Wednesday prayer meeting (Schedules › Prayer Meeting)

- **Prayer Meeting** tab: the people who can do each part, one column each: *Prayer Focus*, *Song Leader*, *Prayer Leaders*, *PM Speaker*. "Fill empty spots" in the app picks from these lists. Nicknames are read as the app's names (Emmie → Emme, Yvon → Yvonne, Cha Cha → Chacha, Anthony → Mark Anthony, Neng → Neneng, Mac → Macel, Nay Tita → Tita, Mel → Melcris, Mec → Melcah), but it's best to use each person's Display Name.
- **Prayer Meeting Schedule** tab: one row per meeting: Date, Note (e.g. Good Friday), PM Speaker, Prayer Focus, Song Leader, Prayer Leader 1, 2, 3… The app writes it; you can edit it too. January to March 2027 were added once, from the printed schedules.
- **NONE** means a part isn't needed that day.
- Everyone sees their own Wednesdays on the **Me** tab. The whole schedule is only in Schedules › Prayer Meeting.

## Surveys (the Survey Setup and Surveys tabs)

- People with *Survey* in **Extra tabs** (Ivan), and the Super User, make surveys in the app. Question types: short answer, long answer, choose one, choose any, rating 1–5, yes / no.
- **Survey Setup** tab: one row per survey: Survey, Description, Status (Open or Closed), Anonymous, Closes on, Made by, Made on, and two hidden columns the app reads (the questions, and an ID). You can type *Closed* in Status or change Closes on by hand.
- **Surveys** tab: the answers, one row per answer: Survey, Answered on, Name, Question, Answer. Three hidden columns (Survey ID, Response ID, Key) stop anyone answering twice.
- Answers carry the person's Display Name. For an **anonymous** survey the Name is left empty, only the day is kept (not the time), and the answer is not in the Change log.
- Deleting a survey in the app removes its Survey Setup row; its answers stay on the Surveys tab.

## Calendar (the Calendar and Calendar Links tabs)

- Everyone sees the Calendar in the app: every Sunday (service time from Settings), the dates on the **Prayer Meeting Schedule** tab, church events, and linked calendars. Full Access admins and the Super User change it.
- **Calendar** tab: one row per church event: Date, End date (for events over several days), Start time, End time (empty for all-day events), Event, Place, Notes, Repeats (*Weekly*, *Every 2 weeks*, *Monthly*, *Monthly (same weekday)* or *Yearly*), Repeat until, Added by, and a hidden ID. You can type rows by hand too (Date and Event are enough).
- **Calendar Links** tab: Name and Link of calendars to show (iCal / .ics links, `https://` or `webcal://`). The script re-reads each link every 30 minutes in the background, so opening the app never waits for a linked calendar. Linked events are not copied into the sheet; importing an .ics file in the app copies its events onto the Calendar tab, for the next 12 months or through the end of next year, whichever is later (so a whole next-year plan imported in December fits).
- Reading links needs the script's permission to "connect to an external service". Running **finishSetup** once allows it (see *Keeping the app fast* below). Until then, linked calendars show an error and everything else works.

## Finance (Officers › Finance)

- For people with *Finance* in **Extra tabs** (Melcris), and the Super User. No one else can read or change it.
- **Finance** tab: one row per entry: Date, Type (Income or Expense), Category, Description, Amount (THB), Added by, Changed on, a hidden ID, **Files** (links to the attached files) and a hidden **Files (for the app)** column. The app writes it; you can add rows by hand too (Date, Type and Amount are enough). Older sheets get the two Files columns the first time an entry is saved.
- **Finance Categories** tab: the income and expense categories to pick from. They can also be changed in the app. Income or expenses in a category named **Missions** or **Faith Promise** go in their own reports, not the monthly one.
- Attached files are saved in the Finance files folder (`FIN_FILES_FOLDER_ID` in Code.gs), shared as view-only by link. Removing a file from an entry, or deleting the entry, moves the file to the Drive trash (Undo brings it back).
- **Finance Opening Balance** tab (made the first time someone saves an opening balance in the app): one row per fund (General, Missions, Faith Promise) with the amount and the **As of** date. Balances after that date come from the entries.
- Reports (for a month, or a week from Sunday to Saturday): **General** leaves out Missions and Faith Promise; **Missions** and **Faith Promise** show only their fund. Each has a summary, then an income and an expenses breakdown by category with totals. **Total** covers every fund: the period by fund, then the balance per month and the year to date (with opening and closing balances once an opening balance is set). Save as PDF, JPG (one per slide) or PowerPoint, or to the **Finance** folder in Drive.

## Worship Speaker

- The **Schedule** tab has a **Speaker** column after the Usher columns, and the **Team** tab a **Speaker** checkbox column. On a sheet set up before Worship Speaker, the script adds both the first time it runs after the redeploy, ticks Ivan, Jeff, Mark Dexter, Jel and DJ (adding a Team row for anyone not there yet), and leaves every existing line-up as it was.
- Any name can go in the Speaker column (an invited speaker); the dropdown lists the ticked speakers.

## Prayer Meeting, January to March 2027

The first time the script runs after the redeploy, it writes the January to March 2027 meetings from the printed schedules into the **Prayer Meeting Schedule** tab, replacing what was there for those months (a meeting on another date in those months, such as March 24, is removed; March 26 is Good Friday). A PM speaker already set for that week stays. It runs only once, so later changes made in the app or the sheet are kept.
- Full Access, the Super User and the Worship Team admin can change speakers from the app. Everyone sees every speaker.

