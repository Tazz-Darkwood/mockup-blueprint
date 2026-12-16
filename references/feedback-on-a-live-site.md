# Feedback on a working website

Part of the Get feedback job (`jobs/get-feedback.md`). Adding anything to a live site is the owner's decision: show them the line and let them make or approve the change.

The same **Give feedback** button that goes into a packed mockup can sit on a real, working site. Ordinary
visitors never see it. People you ask for feedback open a special link, comment on as many pages as they
like, and send you one file.

Nothing is sent anywhere by the tool. There is no server, no account and no tracking: comments stay in the
reviewer's own browser until they save a file and send it to you themselves.

## Put it on the site

Copy two files from this skill's `assets/` folder to the site, anywhere it serves files from:

- `mockup-feedback.js` (the tool, about 95 KB)
- `mockup-feedback-loader.js` (the loader, 2 KB)

Then add **one line** to every page, just before `</body>`. In a site built from templates that is one line in
the base template.

```html
<script src="/mockup-feedback-loader.js" data-feedback-src="/mockup-feedback.js"></script>
```

With this line an ordinary visitor's browser fetches the 2 KB loader and nothing else. The tool itself is
fetched only for someone who opened the feedback link.

If you would sooner have one file than two, this line does the same job without the loader. Every visitor's
browser then fetches the whole tool, though it still does nothing for them:

```html
<script src="/mockup-feedback.js" data-feedback="invited"></script>
```

## The link to give reviewers

Any page of the site, with `?feedback=on` on the end:

```
https://example.org/?feedback=on
```

If the site throws away what follows a `?`, use `#feedback=on` instead. Either way the word disappears from
the address bar as soon as the page opens, so it is not passed on when someone copies the address.

From then on that browser shows the button on every page of the site, until the reviewer presses **Stop
giving feedback** at the bottom of the panel. `?feedback=off` switches it off too.

## Settings (all optional, all on the same script tag)

| Setting | What it does |
|---|---|
| `data-feedback-key="willow"` | The link must then end `?feedback=willow`. This keeps the button from people who guess the link. **It is a courtesy, not security**: the word is in the page's source for anyone who looks. |
| `data-feedback-site="shop"` | Keeps this site's comments apart from another site served from the same address (two projects under one domain). |
| `data-feedback-keep-query` | Say this when the part of an address after `?` decides which page is shown (`/item?id=7`). Without it, everything after `?` is left out of what is recorded. |
| `data-feedback="on"` | Show the button to everyone, with no link needed. Only for a test copy of a site. |

To keep a part of a page out of feedback altogether, mark it:

```html
<div data-feedback-private> ... an address, an order, a balance ... </div>
```

A reviewer can still point at it and comment, but it is recorded only as "a private part of the page". None of
its words are copied.

## What reviewers see

1. They open your link. A **Give feedback** button appears at the bottom of the page.
2. They highlight words, draw a box round anything, point at a picture or a button, or comment on the whole page.
3. They move round the site as usual. The button's number counts their comments on the whole site. The panel
   lists this page's comments first, then **On other pages**: each of those is a link back to its page, which
   scrolls to the place and marks it.
4. **Finish and send**, then **Save feedback file**. One small text file covers every page. They send it to you
   however they like. (**Copy the text instead** puts the same thing on the clipboard, to paste into a message.)

A site that changes page without loading again (a single-page app, HTMX swaps) is followed: each address
counts as its own page.

## Reading the file that comes back

`jobs/read-feedback.md` says what to do with the report. The command, from the skill's folder:

```
python3 scripts/blueprint.py feedback-read feedback-example-org-maria-2026-12-16.txt --for https://example.org/ --out report.md
```

`--for` takes the site's address. Each page named in the file is opened there and every comment is looked
for again: the report is grouped by page and says which comments were **found**, which **moved** and which
are **no longer on the page**. To check against a copy on your own computer, give that instead:
`--for http://localhost:8000/`. Pages are matched by their path.

Only the site you name with `--for` is ever opened. Addresses written inside a feedback file are shown in the
report and never visited.

Leave `--for` out to get the report without checking the pages.

## What it never records

- Anything typed into a form: text boxes, passwords, search boxes, editable areas, the choice made in a list.
  For a form field it records the field's label, name and kind only.
- Anything inside an element marked `data-feedback-private`.
- What follows `?` or `#` in an address (unless you set `data-feedback-keep-query`; a route such as `#/orders`
  is kept without anything after a `?`).
- Cookies, who is signed in, or anything about the reviewer except the name they choose to type.

What it does record: the words the reviewer highlighted and a few words either side, the name of what they
pointed at (a button's label, a picture's description, a heading), the page's address and title, the width of
their window, and what they wrote. Before saving, the reviewer is told that the file quotes words from the
pages, and **See what will be sent** shows them the whole file.

If the reviewer highlights words that show private details the site did not mark private, those words are in
the file. Mark such parts `data-feedback-private`.

## Sites with a Content-Security-Policy

The tool runs under a strict policy as long as the policy lets the script itself load:

- `script-src` must allow where the two files are served from (`'self'` when they are on the site). With a
  nonce-based policy, put the page's nonce on the script tag; the loader hands it on.
- No `'unsafe-inline'` and no `'unsafe-eval'` are needed. The tool has no inline handlers and never runs text
  as code.
- Styles need nothing in current browsers. Only a browser too old for constructed stylesheets (Safari before
  16.4, from 2023) falls back to a `<style>` element, which needs `style-src 'unsafe-inline'` or the nonce.
- Saving the file uses a `blob:` address made in the browser. That is a download, which a policy does not block.
- With `require-trusted-types-for 'script'`, allow the policy name `mockup-feedback` if you use the loader.

## The bookmark: for a site you cannot or will not change

```
python3 scripts/blueprint.py feedback-bookmark --out feedback-bookmark.html
python3 scripts/blueprint.py feedback-bookmark --script-url https://example.org/mockup-feedback.js
```

This writes a small page with a button to drag to the bookmarks bar. Pressed on any page, the bookmark brings
up the Give feedback button there; pressed again it opens and closes the panel. The first kind carries the
whole tool inside the bookmark, which Chrome and Edge keep but Firefox does not (it is too long for Firefox).
The second kind is tiny and works in every browser, and needs the tool hosted at that address.

It is a backup, for two reasons. The reviewer has to press it again on each new page. And a site whose
security settings forbid inline scripts blocks bookmarks like this in Chrome and Edge: nothing happens when
it is pressed. For such a site, add the one line instead.

## Taking it off again

Delete the one line and the two files. Nothing else was changed, on the site or on its server. Comments
already made stay in each reviewer's browser, under names beginning `mockup-feedback:`, until they clear
their browsing data; they are no use to anyone without the tool.
