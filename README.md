# Worship team planner

A small website for a church worship team, with two tabs:

- **Schedule.** Paste your members' names, add considerations and limits, and build a full year of Sunday line-ups (worship leader, 2 guitarists, bassist, pianist, cajonist, 3 singers, 2 ushers, 1 kids teacher, 1 juniors teacher). Nobody is put in two roles on the same Sunday, people you want kept apart are never on the same Sunday, and nobody goes over their limit. You can export to PDF, Excel, Google Sheets, or copy and paste.
- **Meeting recorder.** Record a team meeting with your microphone and get a live transcript. Then get a summary with key points, decisions and action items, and export it to PDF or Google Sheets.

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

## Using the schedule

1. The first time, the lists hold **sample names**. Press **Start with empty lists**, or paste over them.
2. Paste each role's names, one per line. Someone who can do two roles goes in both lists.
3. **Considerations:** write one rule per line, for example `Dulce and Mark Anthony`. People named on the same line are never scheduled on the same Sunday. You can name more than two (`Dulce, Mark Anthony, Joy`), and separate names with `and`, `&` or commas.
4. **Limits:** set the most Sundays each person may serve, per month or per year. "Everyone, at most" sets one limit for the whole team. Tap a role to see only its people; there you can also set one monthly limit for everyone in that role.
5. Pick the year and press **Generate full year**.
6. You can change any slot by hand. When you pick someone else for a slot:
   - your pick stays, marked with an orange edge as **set by hand**;
   - the person you replaced is marked **can't make it** for that Sunday (tap their name above the line-up to undo that);
   - the rest of that month is redone **for that role only**, so turns stay fair. Past Sundays and other slots set by hand don't change. A message lists what moved, with an **Undo** button.

   Choosing **Open slot** just empties the slot. A conflict turns red, and **Refill this Sunday** fixes it.
7. **Month summary** shows one month at a glance. From there you can copy it for a group chat or save it as a PDF.
   **Week preview** shows the chosen Sunday on an A4 page. Use the arrows to move between Sundays, then print it, save it as an A4 PDF, or copy it for a group chat.
8. **Export** gives you a PDF of the year (one page per month), an Excel file (with a Team sheet), a new Google Sheet, or rows to paste.
9. **Export team to Excel** (under Generate full year) saves the team lists, considerations and limits in one Excel file. **Import team from Excel** loads that file back, for example after editing names in Excel or on another device.
10. **Save to Google Drive** (under Sunday service line-up) saves everything on the Schedule tab as a `.json` file in your Drive folder. **Open latest from Drive** loads the newest file in that folder. Set the folder in **Settings** by pasting its link. Without a Google client ID, Save downloads the file to your device instead.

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
js/schedule.js      schedule tab
js/meeting.js       meeting recorder tab
vendor/             bundled libraries, so the site works without other CDNs
  jspdf.umd.min.js      jsPDF 2.5.1 (MIT)
  xlsx.full.min.js      SheetJS Community Edition 0.18.5 (Apache-2.0)
  anthropic-sdk.mjs     Anthropic TypeScript SDK 1.16.0, bundled for the browser (Apache-2.0)
  licenses/             license texts for the above
```

Fonts (Outfit and Noto Music) load from Google Fonts.

## Changing the roles

The roles and how many people each needs are at the top of `js/schedule.js`:

```js
const ROLES=[
 {id:'lead',name:'Worship leader',n:1},{id:'guitar',name:'Guitarists',n:2},{id:'bass',name:'Bassist',n:1},
 {id:'piano',name:'Pianist',n:1},{id:'cajon',name:'Cajonist',n:1},{id:'singers',name:'Singers',n:3},{id:'ushers',name:'Ushers',n:2},
 {id:'kids',name:'Kids teachers',n:1},{id:'juniors',name:'Juniors teachers',n:1}];
```

Change `n` to change the number of slots. If you add a role, also add an icon for its `id` in `ICON` just above it.
