# mockup-blueprint

A skill for Claude Code. It gets you feedback on a mockup, a page or a working website from the people it is for, and builds from what they say.

A mockup shows what a screen looks like. It does not say what a button does, who is allowed in or what happens when something goes wrong. The people who know are your client and the people who will use it, and they will tell you if they can point at the page and comment. The skill puts a **Give feedback** button on any page. Whoever opens it can highlight words, draw a box round anything, point at a picture or a button, or comment on the whole page, then save a small feedback file and send it back to you. Nothing is sent anywhere by the button: no server, no account, no tracking.

You do not run anything in this folder yourself. Claude does, when you ask it.

## Three things you can do

1. **Send one file.** "My client needs to comment on this mockup." Claude packs the page into a single HTML file with the button inside, and gives you a short message to send with it. The client opens it in a browser. The mockup needs no preparation.
2. **Add it to a working site.** "Let people give feedback on the live site." One line in the site's pages. Ordinary visitors see nothing; people you give a special link to get the button on every page, and send you one file covering all of them.
3. **Read what comes back.** "They sent this back", with the file or the pasted text. Claude reads every reviewer's file together, tells you who said what about which part of the page, checks whether each place is still there on the page as it is now, makes the changes you agree to, and keeps a note of anything that says what the real thing must do.

When it is time to build, the skill turns the mockup and what was said about it into a blueprint: the mockup, plus everything a builder needs that a mockup never shows, plus a check that says whether enough is in place to build and to launch. It can also make mockups and reusable style guides.

**What has not been tried yet.** The button is tested in desktop browsers, and at phone size in a desktop browser. It has not been tried on real phones or through real mail programs, some of which block HTML attachments or show a preview with no button. Claude can pack a zip with a read-me for those cases. If something does not work for one of your reviewers, please say so (see "Your own folder" below).

## Installing

The easy way: tell Claude Code "install the skill from https://github.com/Tazz-Darkwood/mockup-blueprint". What it should do is put a copy of this repository in your skills folder:

```bash
git clone https://github.com/Tazz-Darkwood/mockup-blueprint ~/.claude/skills/mockup-blueprint
```

On Windows the folder is `%USERPROFILE%\.claude\skills\mockup-blueprint`. To have the skill in one project only, clone it into that project's `.claude/skills/` instead. The folder must be called `mockup-blueprint`.

Then start a new Claude Code session in your project.

## Using it

Ask in your own words. For example:

- "My client needs to comment on this mockup. Here it is."
- "They sent this back: feedback-ruth-2026-12-16.txt."
- "I want a mockup for a page where people can book a place at my open evening."
- "Here is a mockup someone sent me. What is it missing before it can be built?"
- "Make this mockup look better."
- "Make me a style guide for bakery sites that I can reuse."
- "Build the real site from this mockup."

The first time, Claude will check what is set up on your computer. Some of the checks need a browser it can drive, and it will ask before downloading one (about 300 MB, kept in a folder of the skill's own; nothing else on your computer changes).

Claude asks questions as it goes. Short answers are fine, and "I don't know, ask the client" is a real answer: it gets written down as an open question for that person.

A mockup that has a blueprint also has a "Blueprint" button when you open it from its folder. That one is for you and whoever builds: it shows the notes and the open questions, and you can type answers there. It is left out of any file packed for a client.

## Your own folder

Things that are yours are kept outside the skill, in `~/.claude/mockup-blueprint/`, so updating the skill never touches them:

- `styles/`: style guides you made
- `library/`: notes on tools the skill did not know about
- `feedback.md`: problems Claude met while using the skill

The skill is still being tested. If something went wrong or seemed odd, send that folder (or just `feedback.md`) to whoever gave you the skill. It records the names of the folders you worked in, not their full paths, and nothing is ever sent anywhere by itself.

## Updating

Ask Claude to update the skill, or run `git pull` inside the skill's folder. Your own folder stays as it is.
