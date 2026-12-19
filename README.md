# BHBC Portal (formerly BHBCapp)

For Beacon of Hope Baptist Church, Bangkok.

A small website for a church worship team. It works on a phone (tabs along the bottom) and on a computer (tabs along the top). Its Worship section has three pages (the teachers and ushers have their own sections, described below):

- **Sunday.** The worship line-up for one Sunday (worship leader, 2 guitarists, bassist, pianist, cajonist, 3 singers, 1 rehearsal leader). The pianist leads rehearsal, except on Sundays when the person picked under Team → Who leads rehearsal is serving on the Worship Team; then that person leads. The rehearsal leader may also play or sing in the Worship Team that Sunday, but not teach or usher that Sunday. Everyone else has one role per Sunday. Tap a name to replace someone. Share it to a group chat, see an A4 week preview, or save everything to Google Drive.
- **Month.** Every Sunday of a month on one screen, a list of anything to fix, and who serves how often. Build a whole year, and export to PDF, Excel, Google Sheets, or copy and paste.
- **Team.** One card per person, with their roles, limits, away dates, and who they're kept apart from.

And under **Officers › Meetings**: record a team meeting with your microphone and get a live transcript. Then get a summary with key points, decisions and action items, and export it to PDF or Google Sheets.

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

- **Me** is where everyone starts: **My schedule** shows your next 2 times serving, in Worship, Teaching, Ushers or Prayer Meeting (the next one opened with **See line-up** and **Can't make it**; tap the other for the same). **View all** opens every date planned for you from this month on, by month, with this month's past days faded; **Show less** folds it back, then any survey to fill in, and a **Coming up** list of Sundays, prayer meetings and church events, with your role marked. The tab bar is **Me**, **Schedules**, **Calendar** and **Officers** (plus **Admin** for the Super User). Schedules holds Worship, Teaching, Ushers and Prayer Meeting; Officers holds Finance, Surveys and Meetings. On a phone, tapping Schedules or Officers opens a small menu of its sections above the tab bar (each with a line icon like the tab bar) (the section's name sits in an orange bar at the top of the page, and tapping it opens the menu too). In Worship, Teaching, Ushers, Prayer Meeting and Finance that bar stays at the top while you scroll; in Surveys and Meetings it scrolls with the page. On a computer a row of pills at the top picks the section. Each person sees only the sections they can open, and someone with only one goes straight to it (Officers shows only for people who have at least one of its sections).
- **Users** see the whole line-up for the current month only; **admins** see the whole year and change only their own rows (Full Access and Super User change everything; only they see Meetings).
- **Schedules › Prayer Meeting** (Wednesday prayer meeting) is for the people with *Schedules* in the Access tab's **Extra tabs** column, and the Super User. Every Wednesday of the month is already there (a week that has its meeting on another day, like Good Friday, keeps that day). **One Wednesday** shows one meeting at a time: a note, then each part; tap a part to pick a name, best picks first (who has done it least this year, then longest ago), with a warning when someone already has a part that day or is away. **Month summary** shows every Wednesday of the month at a glance. **Auto assign** fills a month, a quarter or the whole year, only the empty spots or starting over: no one gets two parts on one Wednesday, no one serves two weeks in a row when others can, anyone away (Team list) is skipped, turns in each part are shared evenly, and the prayer focus goes in turn. You see the result, with turns per person, before saving, and can undo it. Notes, parts marked NONE and past Wednesdays are never changed. **Preview & save** makes the picture of the month. Everyone sees their own Wednesdays on the Me tab.
- **Officers › Surveys** (make surveys; see the answers) is for the people with *Survey* in **Extra tabs**, and the Super User. An open survey shows on everyone's **Me** tab, with a red dot on the tab, until they answer it or it closes.
  Surveys have the Google Forms tools (no quiz mode). **Question types:** Short answer, Paragraph, Multiple choice, Checkboxes, Dropdown, File upload, Linear scale, Rating (stars), Multiple choice grid, Checkbox grid, Date, Time, and Yes / No. On each question: copy, delete, Required, move up and down, an "Other" choice, and a **⋮** menu with Description, Go to section based on answer, Response check (number, text, length or how many choices) and Shuffle option order. The toolbar under the questions adds a question, imports questions from another survey, or adds a title and description, a picture (uploaded or a link), a YouTube video, or a section (with "after this section, go to…"). The eye button previews the survey. **Settings:** Anonymous, One answer per person, Let people change their answer, Show progress bar, Shuffle question order, See results after answering, Closes on, and a thank-you message. **Answers** shows a summary with charts, each question, or each person, with an **Accepting answers** switch, **Export** (a CSV spreadsheet file) and **Copy**. Files people upload go to the survey uploads folder in Drive (`SURVEY_FOLDER_ID` in Code.gs), one folder per survey, up to 10 MB each; pictures put in a survey go to its **Pictures** folder and can be seen by anyone with the link.
- **Schedules › Teaching** (the Sunday school teachers) is for everyone who teaches, Sunday School Teachers admins, Full Access and the Super User. **Month** lists each Sunday's kids and juniors teachers; **Year** shows every month at a glance and how many turns each teacher has; **Team** is the list of who teaches Kids and Juniors, with their limits and away dates. The Teaching admin (and Full Access) changes a teacher by tapping the name, uses **Auto assign** to fill a month or the whole year with whoever taught least and can make it, keeps the Team list, and uses **Preview & save** to make a picture of the month to post (JPG or PDF).
- **Schedules › Ushers** works the same way for the ushers: Month, Year and Team, kept by the Usher admin (and Full Access). Everyone who ushers sees the whole year.
- **Schedules › Worship** is the worship team only (Sunday, Month, Team). Rebuilding worship line-ups leaves the teachers and ushers as they are, and the auto fill on any section never puts someone in two roles on the same Sunday.
- **Calendar** is for everyone: every Sunday service, the Wednesday prayer meetings, church events and linked calendars, by month. On a phone, swipe the month left or right to go to the next or previous month. **Download Events Summary**, just under the month, makes a picture of the church events for a month or a quarter, in the logo's navy and orange, to save or share. Full Access admins and the Super User add events (one day, several days, or repeating), link calendars from Google, Apple or Outlook by their iCal link, and import .ics files. Anyone can save an event or a whole month to their phone's calendar.
- **Admin** (Super User only) lists everyone on the Access tab. Tap a person to change their display name, user name, access level and extra sections (Prayer Meeting, Surveys, Finance), or to **Reset password** (gives a 6-digit code that works once, for 48 hours; they log in with it and make a new password), **Sign out everywhere** or remove them. **Add person** adds a new row. The app won't let you remove yourself, drop your own Super User, or leave the church with no Super User, and every change is written to the Change log.
- **Finance** (income, expenses, weekly and monthly reports in Thai Baht) is for the people with *Finance* in **Extra tabs**, and the Super User.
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
   - your pick stays, marked ✎ as **set by hand**;
   - the person you replaced is marked **can't make it** for that Sunday (tap their name in the yellow row to undo that);
   - with **Re-balance** on, the rest of that month is redone **for that role only**, so turns stay fair. The sheet shows what else will change before you confirm. Past Sundays, this Sunday's other slots and names set by hand don't change.
   - A message appears with **Undo** for 20 seconds.
3. **Share line-up** opens your phone's share menu (on a computer it copies the text). The **⋯** button next to it has **Week preview** and **Back up to Drive**. **Week preview** shows the Sunday's worship team as a picture with the church's colours and a verse, sized to what is on it. Save it as a JPG (1080 pixels wide) or a PDF; both look exactly like the preview.
4. **More** has **Refill this Sunday**, **Clear this Sunday** (with Undo) and **Open latest from Drive**.

**Month tab**
1. Pick a month. **To fix** lists open slots and problems; **Fix** takes you to that slot. Tap a Sunday to open it.
2. **Who serves** shows how often each person serves this month and this year.
3. **Share month** shows a month summary to copy or save as a PDF. **More** has **Rebuild month**, which redoes the month from today, keeping names set by hand.
4. **Whole year** has **Build a whole year** (it keeps your hand changes unless you untick that), a PDF of the year, an Excel file, a new Google Sheet, and rows to paste.

**Backups**
- **Export team to Excel** (Team tab) saves the team, limits, away dates and keep-apart rules in one file. **Import team from Excel** loads it back.
- **Save to Drive** (Sunday tab) saves everything as a `.json` file in your Drive folder. **Open latest from Drive** loads the newest file in that folder. Set the folder in **Settings** by pasting its link. Without a Google client ID, Save downloads the file to your device instead.
- Data saved by the older version of the site opens as it was; each name in the old lists becomes a person card.

## Using the meeting recorder

1. Type a title, and optionally pick **Who is speaking** (it labels the next lines) and the **Transcript language**.
2. Press the round button to record. Use **Pause** if needed, and press the button again to stop.
3. Fix anything in the transcript by clicking on it. You can also type extra lines, or **Paste a transcript** that came from somewhere else.
4. Press **Summarize meeting**, check the summary, then export it.
5. Past meetings are listed at the bottom. The audio file isn't kept, so use **Download recording** if you need it.

**Browser support.**
- **Audio recording** works in Chrome, Edge, Safari and Firefox.
- **Live transcript** uses the browser's built-in speech recognition:
  - **Works:** Chrome and Edge on a computer or Android phone.
  - **Some devices:** Safari.
  - **Not available:** Firefox. You can still record, type notes, or paste a transcript.
- **Privacy:** in Chrome, the live transcript sends audio to Google's speech service.

---

## Optional: summaries by Claude

Without setup, **Summarize meeting** makes a quick summary on its own by picking out sentences with cue words like "will", "please" and "agreed". For a proper summary written by Claude:

1. Create an account at **console.anthropic.com**, add billing, and create an **API key**.
2. On the site, open **Settings**, paste the key into **Claude API key**, and press **Save settings**.

Notes:
- **Model:** each summary is one request to the `claude-opus-5-5` model, billed to your Anthropic account. A one-hour meeting costs roughly ten US cents.
- **Where the key is kept:** only in that browser. It's never in the website's code, so publishing the site doesn't expose it. Tick **Remember the key on this device** only on your own computer or phone.
- **Other leaders:** anyone else who uses the site enters their own key in their own browser.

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

Everything (team lists, limits, schedule, meetings, settings) is saved in the browser you use, with `localStorage`. Nothing is sent to a server, except:
- the transcript, which goes to Claude when you summarize with an API key;
- exports you send to Google Sheets;
- speech recognition audio, which Chrome sends to Google.

Because the data lives in one browser:
- another computer or phone won't see it;
- clearing the browser's site data erases it.

Use **Settings → Download backup** regularly. **Restore from backup** loads that file on another device. The backup leaves out the API key.

## Files

```
index.html          page markup
css/style.css       styles (wine and orange, sheet-music theme)
js/common.js        storage, downloads, PDF builder, Google Sheets, settings, tabs
js/schedule.js      Schedules: Worship, Teaching and Ushers (Month, Year, Team, previews)
js/home.js          Me tab
js/admin.js         Admin tab (Super User)
js/prayer.js        Schedules › Prayer Meeting
js/survey.js        Officers › Surveys
js/finance.js       Officers › Finance
js/calendar.js      Calendar tab
js/meeting.js       meeting recorder tab
js/sync.js          talks to the Apps Script web app (log-in, load, save)
vendor/             bundled libraries, so the site works without other CDNs
  jspdf.umd.min.js      jsPDF 2.5.1 (MIT)
  xlsx.full.min.js      SheetJS Community Edition 0.18.5 (Apache-2.0)
  anthropic-sdk.mjs     Anthropic TypeScript SDK 1.16.0, bundled for the browser (Apache-2.0)
  fonts/                Figtree (SIL Open Font License 1.1)
  licenses/             license texts for the above
```

The app's font is Figtree (SIL Open Font License), in `vendor/fonts/`, so it also works offline. Outfit (used only in exported pictures and PDFs) and Noto Music load from Google Fonts.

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
