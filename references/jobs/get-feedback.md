# Get feedback on a mockup, a page or a working site

Read `SKILL.md` first. Nothing else is needed for this job, and the page does not need a blueprint.

The person giving feedback gets a **Give feedback** button on the page itself. They highlight words, draw a box round an area, point at a picture or a button, or comment on the whole page. Their comments stay in their own browser. When they press **Finish and send** they save a small feedback file, or copy the same text, and send it back themselves. The tool sends nothing anywhere: there is no server and no account, which is why it works on a file opened from a folder.

## 1. Choose the way

| What there is | Way | Why |
|---|---|---|
| An HTML file, or a folder of them | **One file**: `pack` | The reviewer needs nothing but a browser. Nothing is published. |
| A site that is already running somewhere the reviewer can reach | **One line on the site** and a link | They see the real thing, on every page, with one list of comments. |
| A running site you cannot or may not change | **The bookmark** | A backup. The reviewer has more to do. |

If the page is someone else's and the user does not know them, read its HTML and scripts before opening or packing it, and say if anything looks out of place for a mockup.

## 2a. One file

```bash
python3 "<skill-dir>/scripts/blueprint.py" pack "path/to/page.html"
```

This writes `page-for-feedback.html` beside the page (`--out` to put it elsewhere). The page itself is never changed. Everything the page loads from its own folder goes inside the one file, with the button.

Read all of what `pack` prints, and pass on what matters, because each line is something the reviewer would otherwise trip over:

- **Left out on purpose.** A blueprint's notes and viewer are private and are not packed. Comments in the page's code (`<!-- ... -->`) are taken out too, since they often hold notes not meant for a client; `--keep-comments` leaves them in.
- **Needs the internet.** Anything the page fetches from another site (a font, a library from a CDN) is left as it was. The reviewer must be online, or the page will look wrong. Tell the user which things.
- **Not found.** A file the page names that is not in its folder. Fix the mockup or tell the user; the reviewer would see a gap. If the page uses files from above its own folder, pack with `--root <the mockup's top folder>`.
- **Other pages.** One packed file holds one page. Links to the mockup's other pages will not work from it. See "Several pages" below.
- **Page id and version.** The id is the page's lasting name, made from its folder and file name. It is what lets a later round, and the files that come back, match this page. If the folder or file has been renamed since an earlier round, pack with `--id` and the earlier id.
- **Checked in a browser.** `pack` opens the result from an empty folder and compares it with the original. If it says BROKEN, do not send it. If it says it was not checked (no browser set up, or `--no-check`), ask the user to open the packed file themselves before sending.
- **A secret.** `pack` refuses to write a file holding what looks like a key or a password. Tell the user where it is, without repeating it.

A warning about size means the file will be slow on a phone and may be refused by mail systems; smaller pictures help most.

**What one file cannot hold.** Anything that needs a server: a page that fetches its data, signs people in or submits a form to a real address. Things fetched from the internet. The mockup's other pages. For a page that only works when served, use the live-site way on wherever it runs.

## 2b. A working site

Read `references/feedback-on-a-live-site.md`. In short: two files from `assets/` are copied to the site, one script line goes into every page (the base template), and reviewers open any page with `?feedback=on` on the end. Ordinary visitors see nothing. One feedback file covers every page they commented on.

Changing a live site is the owner's decision. Show them the one line and where it would go, and let them make or approve the change. Never deploy, publish or host anything to make this work without their say-so. That includes putting a mockup on the web "so the client can see it": offer the packed file first.

Before it goes on a real site, ask whether any page shows private details (an address, an order, a balance). Those parts are marked `data-feedback-private` so their words are never copied into a feedback file.

For a site the user cannot change:

```bash
python3 "<skill-dir>/scripts/blueprint.py" feedback-bookmark --out feedback-bookmark.html
```

The same reference says when the bookmark works and when a site's security settings stop it.

## Several pages

- **A few pages**: pack each one the user wants looked at, and send the files together. Each gives its own feedback file. Say in the message which to start with.
- **Many pages, or pages that pass something between them** (a basket, a sign-in): the packed files cannot talk to each other. If the mockup is served somewhere the reviewer can reach, use the one line and the link, and they get one list across all pages. If it is not, do not publish it yourself; tell the user the choice and let them decide.

## 3. What the tool never records

Say this to the user when they ask what a reviewer is handing over, and before the tool goes on a real site.

- It never reads what is typed into a form field, a text box or an editable area.
- It never reads anything inside an element marked `data-feedback-private`.
- It keeps no cookies and nothing about the reviewer but the name they choose to type, which is optional.
- It does record: the words they highlighted with a few words either side, the name of what they pointed at, the page's title and file name or address, the width of their window, and what they wrote. Before saving, **See what will be sent** shows them the whole file.

## 4. Sending it

You make the file. The user sends it, however they usually reach that person. Give them the path and this message to paste, changed to fit:

> Hello,
>
> I would like to know what you think of the attached page. It takes a few minutes.
>
> 1. Save the attached file to your computer, then open it (double-click). It opens in your web browser like any web page.
> 2. Press the "Give feedback" button at the bottom of the page.
> 3. Tell me what you think. You can highlight any words, draw a box round anything, point at a picture or a button, or comment on the whole page. Short comments are fine, and nothing you say is wrong.
> 4. When you have finished, press "Finish and send", then "Save feedback file".
> 5. Send that small file back to me. It will most likely be in your Downloads folder. If that is awkward, press "Copy the text instead" and paste it into your reply.
>
> If you see the page but no "Give feedback" button, your mail app is showing a preview. Save the file first, then open it from your files.
>
> The page sends nothing anywhere by itself. Your comments stay on your own device until you send them to me.
>
> Thank you

For a live site, replace steps 1 and 2 with "Open this link: ... A Give feedback button appears at the bottom of every page", and drop the paragraph about previews.

If the page needs the internet, add a line saying so. If `pack` named things it could not find, fix them first.

## Mail systems and phones

- Some mail systems block HTML attachments, and some mail apps show a preview that runs no scripts, so there is no button. `pack --zip` also writes a zip holding the one file and a read-me in plain words. Use it when the user says an attachment was refused, or when the reviewer is not comfortable with files. A shared folder or a file-transfer link the user already uses works as well.
- The tool is built for touch as well as a mouse and is tested at phone size in a desktop browser. It has not been tried on real phones, where opening an HTML attachment is the hard part. Tell the user this when a reviewer is likely to use a phone, and suggest a computer for the first round.
- Neither has been tried with real mail programs. If a reviewer cannot get the button to appear, that is worth a note in the problem log (`SKILL.md`, "When the skill itself gets in the way").

## 5. Tell the user what happens next

- Where the packed file is, and what `pack` said that matters.
- That comments come back as a file called `feedback-<page>-<name>-<date>.txt`, or as pasted text, and that they hand it to you to read (`references/jobs/read-feedback.md`).
- That several people can be sent the same file. Their feedback files are read together.
- To keep the mockup where it is and not rename it until the feedback is in, so comments can be matched to the page.
