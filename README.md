# BHBC Portal (formerly BHBCapp)

For Beacon of Hope Baptist Church, Bangkok.

A small website for a church worship team. It works on a phone (tabs along the bottom) and on a computer (tabs along the top). Its Worship Team section has three pages (the teachers and ushers have their own sections, described below):

- **Sunday.** The worship line-up for one Sunday (worship leader, 2 guitarists, bassist, pianist, cajonist, 3 singers, 1 rehearsal leader). The pianist leads rehearsal, except on Sundays when the person picked under Team → Who leads rehearsal is serving on the Worship Team; then that person leads. The rehearsal leader may also play or sing in the Worship Team that Sunday, but not teach or usher that Sunday. Everyone else has one role per Sunday. Tap a name to replace someone. Share it to a group chat, see an A4 week preview, or save everything to Google Drive.
- **Month.** Every Sunday of a month on one screen, a list of anything to fix, and who serves how often. Build a whole year, and export to PDF, Excel, Google Sheets, or copy and paste.
- **Team.** One card per person, with their roles, limits, away dates, and who they're kept apart from.

And under **Officers › Meetings**: a library of the church's minutes of meetings, uploaded by the person who keeps them.

The schedule never puts anyone in two roles on the same Sunday, on a date they're away, with someone they're kept apart from, or over their limit.

It's a plain static site (HTML, CSS and JavaScript, no build step), so it runs on GitHub Pages for free.

---

## Publish on GitHub Pages

1. Create a new repository on GitHub, for example `worship-team`.
2. Upload every file in this folder, keeping the folders (`css`, `js`, `vendor`) as they are. Include the empty `.nojekyll` file.
3. In the repository, go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then **Save**.
4. After a minute your site is live at `https://YOUR-USERNAME.github.io/worship-team/`.

The site must be opened over `https://` for the microphone to work. GitHub Pages already does this.

To try it on your own computer first, run this in the folder and open `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

---

## The spreadsheet as the data source (log-in)

BHBCapp can use the **BHBC Worship Team** Google Sheet as its data: everyone logs in with their user name (from the Access tab) and own password, is shown everywhere by their Display Name, sees what their access allows, and every change is saved in the sheet (and edits made in the sheet show up in the app). Meeting PDFs, line-up PDFs/JPGs and backups are saved into the church Drive folder. Setup steps: [apps-script/README.md](apps-script/README.md).

- **Me** is where everyone starts (logging in and opening the installed app always land here): **My schedule** shows your next 2 times serving, in Worship Speaker, Worship Team, Teaching, Ushers or Prayer Meeting (the next one opened with **See line-up** and **Can't make it**; tap the other for the same). **View all** opens every date planned for you from this month on, by month, with this month's past days faded; **Show less** folds it back, then any survey to fill in, and a **Coming up** list of Sundays, prayer meetings and church events, with your role marked. The tab bar is **Me**, **Schedules**, **Calendar** and **Officers** (plus **Admin** for the Super User). Schedules holds Worship Speaker, Worship Team, Teaching, Ushers and Prayer Meeting; Officers holds Finance, Surveys and Meetings. On a phone, tapping Schedules or Officers opens a small menu of its sections above the tab bar (each with a line icon like the tab bar) (the section's name sits in an orange bar at the top of the page, and tapping it opens the menu too). In Worship, Teaching, Ushers, Prayer Meeting and Finance that bar stays at the top while you scroll; in Surveys and Meetings it scrolls with the page. On a computer a row of pills at the top picks the section. Each person sees only the sections they can open, and someone with only one goes straight to it (Officers shows only for people who have at least one of its sections).
- **Users** see the whole line-up for the current month only; **admins** see the whole year and change only their own rows (Full Access and Super User change everything).
- **Schedules › Prayer Meeting** (Wednesday prayer meeting) is for the people with *Schedules* in the Access tab's **Extra tabs** column, and the Super User. Every Wednesday of the month is already there (a week that has its meeting on another day, like Good Friday, keeps that day). **One Wednesday** shows one meeting at a time: a note, then each part; tap a part to pick a name, best picks first (who has done it least this year, then longest ago), with a warning when someone already has a part that day or is away. **Month summary** shows every Wednesday of the month at a glance. **Auto assign** fills a month, a quarter or the whole year, only the empty spots or starting over: no one gets two parts on one Wednesday, no one serves two weeks in a row when others can, anyone away (Team list) is skipped, turns in each part are shared evenly, and the prayer focus goes in turn. You see the result, with turns per person, before saving, and can undo it. Notes, parts marked NONE and past Wednesdays are never changed. **Preview & save** makes the picture of the month. Everyone sees their own Wednesdays on the Me tab. **Change date** on a meeting moves it to another day (like Thursday after an outing); its people and note go with it, and Undo moves it back.
- **Officers › Surveys** (make surveys; see the answers) is for the people with *Survey* in **Extra tabs**, and the Super User. An open survey shows on everyone's **Me** tab, with a red dot on the tab, until they answer it or it closes.
  Surveys have the Google Forms tools (no quiz mode). **Question types:** Short answer, Paragraph, Multiple choice, Checkboxes, Dropdown, File upload, Linear scale, Rating (stars), Multiple choice grid, Checkbox grid, Date, Time, and Yes / No. On each question: copy, delete, Required, move up and down, an "Other" choice, and a **⋮** menu with Description, Go to section based on answer, Response check (number, text, length or how many choices) and Shuffle option order. The toolbar under the questions adds a question, imports questions from another survey, or adds a title and description, a picture (uploaded or a link), a YouTube video, or a section (with "after this section, go to…"). The eye button previews the survey. **Settings:** Anonymous, One answer per person, Let people change their answer, Show progress bar, Shuffle question order, See results after answering, Closes on, and a thank-you message. **Answers** shows a summary with charts, each question, or each person, with an **Accepting answers** switch, **Export** (a CSV spreadsheet file) and **Copy**. Files people upload go to the survey uploads folder in Drive (`SURVEY_FOLDER_ID` in Code.gs), one folder per survey, up to 10 MB each; pictures put in a survey go to its **Pictures** folder and can be seen by anyone with the link.
- **Schedules › Teaching** (the Sunday school teachers) is for everyone who teaches, Sunday School Teachers admins, Full Access and the Super User. **Month** lists each Sunday's kids and juniors teachers; **Year** shows every month at a glance and how many turns each teacher has; **Team** is the list of who teaches Kids and Juniors, with their limits and away dates. The Teaching admin (and Full Access) changes a teacher by tapping the name, uses **Auto assign** to fill a month or the whole year with whoever taught least and can make it, keeps the Team list, and uses **Preview & save** to make a picture of the month to post (JPG or PDF).
- **Schedules › Ushers** works the same way for the ushers: Month, Year and Team, kept by the Usher admin (and Full Access). Everyone who ushers sees the whole year.
- **Schedules › Sunday Summary** (last in the Schedules menu) shows every schedule except Prayer Meeting together: Worship Speaker, Worship Team, Teaching and Ushers. **Week** lists every place for one Sunday; **Month** is a table with the roles down the side and the Sundays across. The line under it says how many places are filled. **Preview & save** makes the Sunday or the month as a picture (JPG or PDF), and **Share summary** sends it as text. Everyone can see it; members see the coming Sunday's month, like the Worship Team Month page.
- **Report pictures.** Every Schedules report (the Worship Team Sunday and month, Worship Speaker, Teaching, Ushers, Prayer Meeting and Sunday Summary) uses one modern worship look: deep navy with a warm glow and light rays from the lighthouse corner, clean lettering and rounded cards, the speaker in an orange card, the church logo and a verse at the bottom. One Sunday is a 4:5 portrait picture (good for group chats). The Worship Team pictures show the Worship Team only, in larger text; its month is a row of Sunday cards. Worship Speaker, Teaching and Ushers are a list going down, one row per Sunday with the date in an orange square, sized to read on a phone. The Sunday Summary month is a row of Sunday cards. An open place shows as *Open* in coral.
- **Schedules › Worship Speaker** has two pages, **Month** and **Team**: one speaker each Sunday, from the Speaker list (Ivan, Jeff, Mark Dexter, Jel and DJ to start). Only the people on the Speaker list, Full Access admins and Super Users see it; Full Access and Super Users change it. (Who speaks still shows on the Sunday page, Sunday Summary and Calendar.) **Auto assign…** shares the turns fairly and skips anyone away. Tap a name to change it; **Invited speaker** takes any typed name (it shows an *Invited* tag and isn't on the list). Worship Speaker comes first and the Worship Team follows it, so nobody is booked twice: a speaker can also be on the Worship Team, but never on the same Sunday. Speakers are picked without looking at the Worship Team; if the speaker already plays or sings that Sunday, they come off that part and the best fit takes it (the message says who). The Worship Team, Teaching and Ushers lists don't offer whoever speaks that Sunday. The Worship Team's Sunday page shows who speaks.
- **Schedules › Worship Team** (was Worship) is the worship team only (Sunday, Month, Team). Rebuilding worship line-ups leaves the teachers and ushers as they are, and the auto fill on any section never puts someone in two roles on the same Sunday.
- **Calendar** is for everyone: every Sunday service, the Wednesday prayer meetings, church events and linked calendars, by month. On a phone, swipe the month left or right to go to the next or previous month. **Download Events Summary**, just under the month, makes a picture of the church events for a month or a quarter, in the logo's navy and orange, to save or share. Full Access admins and the Super User add events (one day, several days, or repeating), link calendars from Google, Apple or Outlook by their iCal link, and import .ics files. Anyone can save an event or a whole month to their phone's calendar.
- **Hopefuls › Announcement**: everyone reads the announcements for their groups. Only a Super User, and the people a Super User ticks under **Announcement (can post)** on the Admin tab, can write them. A person who was ticked changes and deletes only their own; a Super User can do so with all. Announcements and Preachers' Corner posts have a **Like** button with a counter. The number is for everyone; who liked is not shown. Likes are kept on the sheet's **Likes** tab. Next to it is **Comment**, also with a counter: it opens the comments over the list. Everyone who gets an announcement can read and write comments on it; a person deletes their own, admins delete any. Comments of both pages are kept on the **Comments** tab.
- **Officers › Finance › Report** has two slide sizes: **Wide 16:9** and **Standard 4:3**, for JPG, PowerPoint and PDF. The app remembers the last choice on that phone.
- **Officers › Meetings** is the minutes library. Full Access admins, the Super User and anyone with an Officers section (Finance, Survey or Meetings) can read it. The person with *Meetings* in the Access tab's **Extra tabs** column (and the Super User) taps **Upload minutes**, picks the meeting date, a title, an optional note and 1 to 5 files (PDF, Word or photos, up to 10 MB each), and can **Change** or **Delete** them later. Minutes are listed newest first, by year, with a search box; tap a file to open it in Drive. The files are saved in the church's minutes folder on Drive (anyone with the link can view them), and each meeting is a row on the sheet's **Minutes** tab. Deleting moves the files to the Drive trash.
- **Phone notices.** A pop-up asks to turn them on each time the app starts, until they are on. After that, the phone gets a notice when something new comes in for that person: new minutes (people who can read minutes, not the person who uploaded them) or a new survey to answer. Tapping the notice opens the Me tab, and opening the Me tab clears the notices. The red dot on Me counts what's new; the home-screen icon shows a dot on Android (with BHBCapp 1.1, see `android/README.md`) and the number on iPhone. On iPhone, add BHBC Portal to the Home Screen first (Safari: Share, Add to Home Screen, iOS 16.4 or newer), then turn notices on from there. Logging out stops that phone's notices. The spreadsheet's script sends them itself, signed with its own key, so there is nothing to set up.
- **Admin** (Super User only) lists everyone on the Access tab. Tap a person to change their display name, user name, access level and extra sections (Prayer Meeting, Surveys, Finance, Meetings), or to **Reset password** (gives a 6-digit code that works once, for 48 hours; they log in with it and make a new password), **Sign out everywhere** or remove them. **Add person** adds a new row. The app won't let you remove yourself, drop your own Super User, or leave the church with no Super User, and every change is written to the Change log.
- **Finance** (income, expenses and reports in Thai Baht) is for the people with *Finance* in **Extra tabs**, and the Super User. An entry can have up to 5 files (a receipt: PDF, photo, Word or Excel, up to 10 MB each), saved in the Finance files folder on Drive (anyone with the link can view them). **Report** gives four choices: **General** (leaves out Missions and Faith Promise), **Missions**, **Faith Promise** and **Total** (every fund together). General, Missions and Faith Promise each have a summary page (Total income, Total expenses, and Surplus/Deficit or Balance, with income and expenses by category), then an income breakdown and an expenses breakdown: each category with its number of entries and subtotal, every entry under it, and a total at the end. **Total** shows the period by fund, then the balance for each month of the year with a year-to-date total. **Opening balance** sets what General, Missions and Faith Promise had on one date (saved on the sheet's **Finance Opening Balance** tab); every balance after it, including each new year, is worked out from the entries, and the reports then show opening and closing balances. Missions and Faith Promise are found by category name.
- Without a web app address in `js/config.js`, the app works on its own and saves in each browser, as before.

## Install the app (BHBCapp)

The site installs like an app, with the Beacon of Hope icon, and opens full screen.

- **iPhone or iPad:** open the site in **Safari**, tap **Share**, then **Add to Home Screen**.
- **Android:** open the site in **Chrome**, tap the **⋮** menu, then **Install app** (or **Add to Home screen**). An APK is also available; see `android/README.md`.
- **Computer (Chrome or Edge):** click the install icon at the right of the address bar.

Your team and schedule are saved on each device separately. Use **Save to Drive** and **Open latest from Drive** to move them between devices.

**Light or dark:** tap the sun/moon button at the top, or choose **Theme** in Settings (Light, Dark, or Same as my phone).

## Using the schedule

**Team tab**
1. The first time, the team holds **sample names**. Press **Start with an empty team** (or **Start empty** on the Sunday tab).
2. Press **+ Add people**, paste names one per line, and tick what they can do. If a name looks like someone already on the team (for example `Ana Torres` and `Anna Torres`), the page asks whether it's the same person.
3. Tap a person to change their **name**, **roles**, **most Sundays a month or a year**, **away dates** (like `Mar 7, Apr 11-25, Jul`; a month on its own means the whole month), and who they're **never on the same Sunday as**.
4. **Team rules** sets one monthly limit for everyone, and a monthly limit for each role.
5. After you change the team, a banner on the Sunday tab asks you to **Rebuild from today**. Past Sundays, and names you picked yourself, don't change.

**Sunday tab**
1. Use the arrows to move between Sundays. The line under the date says whether every place is filled, how many are still open, and anything to check. Each person has their own row; your own name shows as **You**.
2. **Tap a name** to replace that person. The list shows the best fit first, with why (for example "Not serving yet this month · 4 this year"). People who can't serve that day are greyed out with the reason (away, kept apart from someone, already serving, over their limit). Then:
   - your pick stays, marked ✎ as **set by hand**. Both boxes below start unticked, on every schedule:
   - tick **can't make it** to mark the person you replaced as away that Sunday (tap their name in the yellow row to undo that);
   - tick **Re-balance** and the rest of that month is redone **for that role only**, so turns stay fair. The sheet shows what else will change before you confirm. Past Sundays, this Sunday's other slots and names set by hand don't change.
   - A message appears with **Undo** for 20 seconds.
3. **Share line-up** opens your phone's share menu (on a computer it copies the text). The **⋯** button next to it has **Week preview** and **Back up to Drive**. **Week preview** shows the Sunday's speaker and worship team as a picture. Save it as a JPG (1080 pixels wide) or a PDF; both look exactly like the preview.
4. **More** has **Refill this Sunday**, **Clear this Sunday** (with Undo) and **Open latest from Drive**.

**Month tab**
1. Pick a month. **To fix** lists open slots and problems; **Fix** takes you to that slot. Tap a Sunday to open it.
2. **Who serves** shows how often each person serves this month and this year.
3. **Preview & save** shows the month as a picture (one card per Sunday) to copy as text or save as a JPG or PDF. **More** has **Rebuild month**, which redoes the month from today, keeping names set by hand.
4. **Whole year** has **Build a whole year** (it keeps your hand changes unless you untick that), a PDF of the year, an Excel file, a new Google Sheet, and rows to paste.

**Backups**
- **Export team to Excel** (Team tab) saves the team, limits, away dates and keep-apart rules in one file. **Import team from Excel** loads it back.
- **Save to Drive** (Sunday tab) saves everything as a `.json` file in your Drive folder. **Open latest from Drive** loads the newest file in that folder. Set the folder in **Settings** by pasting its link. Without a Google client ID, Save downloads the file to your device instead.
- Data saved by the older version of the site opens as it was; each name in the old lists becomes a person card.

## Optional: save straight to Google Sheets and Google Drive

Without setup, use **Excel / Sheets file** (then in Google Sheets: File → Import → Upload) or **Copy rows**. To create Sheets directly in your Google Drive, make a free Google OAuth client ID once (about five minutes):

1. Go to **console.cloud.google.com** and create a project (any name).
2. **APIs & Services → Library**: enable **Google Sheets API** and **Google Drive API**.
3. **APIs & Services → OAuth consent screen**: choose **External** and fill in the app name and your email. Add the scopes `.../auth/drive.file` and `.../auth/drive`. Under **Test users**, add the Google accounts that will use the site.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins:** add `https://YOUR-USERNAME.github.io`. Add `http://localhost:8000` too if you test locally.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`), paste it into **Settings → Google OAuth client ID** on the site, and save.

The first time you press **Save to Google Sheets**, Google asks you to sign in and allow access. For Sheets the site only asks for permission to create and edit the files it makes (`drive.file`).

**Save to Google Drive** and **Open latest from Drive** ask for wider Drive access (`drive`), because Google only lets a site put files in a folder you already have, like your team folder, with that permission. The site only reads and writes `.json` files in the folder set in Settings. While the consent screen is in "Testing" mode, only the test users you added can sign in, and Google shows an "unverified app" notice you can continue past.

---

## Where your data is kept

Everything (team lists, limits, schedule, settings) is saved in the browser you use, with `localStorage`. Nothing is sent to a server, except exports you send to Google Sheets.

Because the data lives in one browser:
- another computer or phone won't see it;
- clearing the browser's site data erases it.

Use **Settings → Download backup** regularly. **Restore from backup** loads that file on another device.

## Files

```
index.html          page markup
css/style.css       styles (wine and orange, sheet-music theme)
js/common.js        storage, downloads, PDF builder, Google Sheets, settings, tabs
js/schedule.js      Schedules: Worship Speaker, Worship Team, Teaching, Ushers and Sunday Summary (Month, Year, Team, report pictures)
js/home.js          Me tab
js/admin.js         Admin tab (Super User)
js/prayer.js        Schedules › Prayer Meeting
js/survey.js        Officers › Surveys
js/finance.js       Officers › Finance
js/calendar.js      Calendar tab
js/meeting.js       Officers › Meetings (minutes library)
js/sync.js          talks to the Apps Script web app (log-in, load, save)
vendor/             bundled libraries, so the site works without other CDNs
  jspdf.umd.min.js      jsPDF 2.5.1 (MIT)
  xlsx.full.min.js      SheetJS Community Edition 0.18.5 (Apache-2.0)
  anthropic-sdk.mjs     Anthropic TypeScript SDK 1.16.0, bundled for the browser (Apache-2.0)
  fonts/                Plus Jakarta Sans, Figtree and the life-verse fonts (SIL Open Font License 1.1)
  licenses/             license texts for the above
```

The app's font is Plus Jakarta Sans (SIL Open Font License), in `vendor/fonts/`, so it also works offline. Its space was made wider (170 to 250 units of 1000) because words looked squeezed at small sizes; Figtree covers letters it does not have. Outfit (used only in exported pictures and PDFs) and Noto Music load from Google Fonts.

The app's files are kept on each phone by `sw.js`: every open uses the kept copy straight away and fetches the newest files in the background. A release changes `CACHE` in `sw.js`, so phones install it and reload once. The data works the same way: the app opens on the last copy saved on the phone, usable at once, and asks the spreadsheet only whether anything changed. Changes made in the first second or two are saved as soon as the spreadsheet answers.

## Changing the roles

The roles and how many people each needs are at the top of `js/schedule.js`:

```js
const ROLES=[
 {id:'lead',name:'Worship leader',n:1},{id:'guitar',name:'Guitarists',n:2},{id:'bass',name:'Bassist',n:1},
 {id:'piano',name:'Pianist',n:1},{id:'cajon',name:'Cajonist',n:1},{id:'singers',name:'Singers',n:3},{id:'ushers',name:'Ushers',n:2},
 {id:'kids',name:'Kids teachers',n:1},{id:'juniors',name:'Juniors teachers',n:1}];
```

Change `n` to change the number of slots. If you add a role, also add an icon for its `id` in `ICON` just above it.
