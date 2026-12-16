# Blueprint basics

Read this after `SKILL.md` and before any job that works on a blueprint: annotate, create, revise, restyle, merge answers, build, make a style. The two feedback jobs (`jobs/get-feedback.md`, `jobs/read-feedback.md`) do not need it.

A blueprint is a mockup with the answers attached that a builder would otherwise guess: what each button does, where data comes from, loading, empty and error states, rules, roles, the data model, login, hosting, accessibility and security. A check says whether enough of them are in place to build. The best source for those answers is what real people said about the mockup, so read any feedback reports and notes kept beside it first (`jobs/read-feedback.md` says where they are kept).

## The pieces

A blueprint is these files, kept in the same folder:

| File | What it is |
|---|---|
| `shop.html` | The mockup. It gains `data-bp` name tags on elements and two `<script>` lines at the bottom. Nothing visible changes. |
| `shop.blueprint.js` | All the context, as one JSON object after `window.__BLUEPRINT__ =`. It is a `.js` file so the viewer can load it when the mockup is opened by double-click (browsers block reading `.json` from disk). Its exact shape is in `references/context-format.md`; read that before writing or editing one. |
| `blueprint-viewer.js` | Adds a "Blueprint" button to the mockup in a browser: notes pinned to elements, notes on any words of the page, questions people can answer, live checks. Same file for every mockup; `init` copies it in and keeps it up to date. It is the builder's view. |
| `carry-storage.js` | Only for mockups of several pages that share something (a basket, who is signed in). Lets those pages share the browser's storage when opened from a folder. Copied from this skill's `assets/`. |
| `htmx-mock.js` | Only for mockups that use HTMX. A pretend server written in the page. Copied from this skill's `assets/`. |

**Two buttons, two readers.** The "Blueprint" button and its notes are for the owner and the builder: they show the whole plan, open questions and all. A client or other reviewer gets the "Give feedback" button, by `pack`, which leaves the blueprint's notes and the viewer out of the file it writes. To share the blueprint itself with another builder, send the folder: the mockup, its context file and the viewer travel together, with the two helpers if the mockup uses them.

All of it except the mockup's own pages is review tooling and never goes live; `audit --launch` fails a page that still carries any.

```bash
python3 "<skill-dir>/scripts/blueprint.py" init "path/to/shop.html"        # create and wire the files
python3 "<skill-dir>/scripts/blueprint.py" inventory "path/to/shop.html"   # every interactive element, covered or not
python3 "<skill-dir>/scripts/blueprint.py" audit "path/to/shop.html"       # accessibility, phone and security lint
python3 "<skill-dir>/scripts/blueprint.py" check "path/to/shop.html"       # ready to build? what is missing?
python3 "<skill-dir>/scripts/blueprint.py" try "path/to/shop.html" "click #buy" "fill #email=a@b.example"   # press things, see what happens
python3 "<skill-dir>/scripts/blueprint.py" extract "path/to/shop.html" -o spec.md   # the context as a build spec
python3 "<skill-dir>/scripts/blueprint.py" library "path/to/shop.html"     # which notes apply to this mockup
python3 "<skill-dir>/scripts/blueprint.py" style                           # the style guides there are
```

Each job file names the other commands it uses (`receive`, `add-question`, `ask`, `study`). `--help` on any of them lists its options. Without the browser checks (see "Setting up" in `SKILL.md`), `check` and `audit` still run but are half blind, and `try`, `study` and `library --test` do not run at all.

When the user only asks "is this ready?" or "what is missing?" of a mockup that already has a blueprint, run `check` and explain the result in plain language.

## Statuses in a blueprint

Every project section, screen and element carries a `status`: confirmed, inferred or open, as `SKILL.md` explains. A label reading "Export" tells you a button exports something; it does not tell you the format, the columns or who is allowed, so those stay inferred or open until someone says. A reviewer's comment confirms something only when that person has the say.

When nobody is there to ask, a question stays open and keeps whatever it `blocks`: a build that depends on a default is still NOT READY, and that is the right verdict to report. A design brief becomes a proposal, written into the site's own guide, with a question asking whether it is right.

## Build from a blueprint

1. Run `check`. If it is not ready, resolve that first with the user. Review inferred items with them before building; `--strict` treats them as blocking.
2. Run `extract -o spec.md` and read the result in full. It is the spec.
3. Read `references/build-and-deploy.md` for how to carry the blueprint through the build, the hosting specifics, and the accessibility and security verification to run on the finished site.

## The library

`library/` in this skill's folder holds two kinds of document. `library/README.md` explains both in full.

**Notes on tools** (the browser's own building blocks, CSS layout, Web Awesome, HTMX, three.js, PixiJS, Django with Postgres, Stripe, Ko-fi, Google Fonts, the hosts): the setup that works, the odd things each tool does, how to spot and fix its usual flaws. `library <mockup>` lists the ones that apply and `check` names them too. Each note is `approved` or `draft`. An approved note has a test behind it that passed, so rely on it. A draft is a lead: verify it before relying on it and tell the user it is unconfirmed. In a long entry, read "Use it properly" and the note titles, and open a note when its title matches what you are doing.

**When the mockup uses a tool the library has no notes on**, `check` and `library` say so (`library/no-notes`). That is normal: the library only knows what has been tested. Tell the user, read the tool's own documentation, try what matters with `try`, and write up what surprises you as a note.

**New notes** get in one way only: you propose the note to the user in plain words, they agree, you write it as a draft with a test page, and passing the test is what approves it. Do not write notes from memory; a tool's behaviour is whatever the test shows, and tests regularly disprove what seemed certain. The user's own notes live in their folder for this skill (`doctor` prints where): `library/<tool>.md` there, with test pages under `library/tests/<tool>/`. They are picked up like the built-in ones and survive updates to the skill.

**Style guides** are about how a mockup should look, whatever it is built with. `library/style-guide.md` explains them and `style` lists them: ten **parts** of a page (colour, background, light, materials, frames, shapes, lettering, density, pictures, motion), each made of layers that can be picked on their own; **recipes**, whole looks written as part picks plus the few things made for them; and guides for what a site is for and what field it is in. `style css` writes a site's starter stylesheet from its picks. They are for the Create and Restyle jobs only; when annotating someone else's mockup the look is theirs. Their rules are approved by the owner's critique of real mockups, not by test pages.

**When the user criticises how a mockup looks**, fix the mockup and record the point in the lowest layer of the style stack where it is still true: the site's own guide if it is about this site, a stacked guide if it is about every site of that kind, the general guide only if it would hold for any site at all. Tell the user which layer you chose and why. Most criticism belongs to the site. `references/jobs/revise.md` has the rest.

## What the checks cannot see

- The placeholder count only knows common conventions. Draft copy that reads like real copy, or an invented statistic, looks finished to the script; list those in `project.content` yourself.
- `check` proves the context is complete and consistent, not that it is correct. Only people can confirm correctness, which is what the statuses track.
- `audit` is a lint. It catches missing labels, alt text, contrast, exposed keys and insecure links. It cannot judge keyboard flow, screen-reader wording, or anything server-side. Say so; do not call something "accessible" or "secure" on the strength of a clean audit.
- Colour contrast, phone layout and controls that a script adds to the page need a real browser. Every verdict has a `Browser:` line saying whether those checks ran. If it says they did not, say so to the user in your report. The viewer's Checks tab measures contrast and coverage live in any browser.
- A page under test is opened in a real browser. The script switches the browser's sandbox on where the system allows it, keeps the page away from this computer's own network services, and runs its own measuring code, not the page's. A hostile page can still mislead measurements made inside it, so for a mockup from someone the user does not know, read the HTML and scripts before opening it.
- A style guide made by the skill is as good as the sites it was shown and what could be seen of them. `study` looks at the top of each home page and one screen below, on one day; it cannot see inner pages, motion, or lettering that is part of a picture, and cookie and newsletter boxes hide parts of many sites. The guide says what was and was not seen, and its rules stay draft until real mockups and the owner's critique have tested them.
