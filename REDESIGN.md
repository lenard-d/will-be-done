# Redesign plan (ux-craft)

Goal: Will Be Done should feel as calm, fast and precise as Linear or Things. All features stay. Data and storage do not change.

## What I found (in user words)

Found by use of the real app with demo data: mouse, keyboard only, 1440 px and 390 px windows, empty and broken states.

1. "I cannot find Today." The app opens on the daily list, but no sidebar link leads back to it. The "Tasks" tab goes to All tasks. Today is reachable only through Timeline, then a small "Today" link. (navigation-and-ia: give each place one home and many doors)
2. "The app changes shape when I switch views." Tasks, Habits and Stats have a sidebar with a tab strip inside it. Timeline has no sidebar and puts the same tabs in a top bar. (navigation-and-ia: everything on screen describes the same page; layout: keep the same features at every window size)
3. "Everything shouts." Giant blue uppercase weekday, uppercase column titles set sideways, an orange details panel, blurred color orbs and a noise layer behind the content. Every task is a two-part card with a colored footer. The eye has no place to rest. (visual-hierarchy: rank before you style, let chrome recede; SKILL rule: no decorative layers)
4. "I have to tilt my head." Column titles (days, sections, Tasks, Routines, Stash) are rotated 90 degrees, also when the column is open. (visual-hierarchy: type that reads)
5. "Escape left an empty task behind." Add task, then Escape: an untitled task stays in the list and in the Inbox count. (states-and-errors: the user's own actions own cancel; input-and-forms: protect what the user meant)
6. "This project does not exist, but the app shows 'default project' with 0 tasks." (states-and-errors: different causes need different states)
7. "Habits is blank." A new user sees "HABITS", a sideways "ROUTINES" and a plus sign. Nothing says what a habit or routine is. (onboarding-and-copy: show the setup in place until real data exists)
8. "Cmd+K opens on 'Undo task change'." The first, highlighted row is a risky action, and the palette has no "Go to Today" or "Go to Week". (keyboard: teach shortcuts where the action is; navigation: the palette is a door to every place)
9. "Tab takes 25 stops to reach my tasks." No skip link, an unnamed button in the Today header. (keyboard-and-accessibility)
10. "The '6 | 9' next to each project means nothing to me." Overdue and open counts share one cell with a bar. (data-display: a number on screen must be clear)
11. Narrow window: Timeline columns overlap the floating projects panel; the spaces page title wraps into four lines. (layout-and-responsive)

## New structure

One app shell for every space page, Timeline included:

```
Sidebar                         Main
------------------------------  ---------------------------------------------
[Space name]         [Search]   Page header: title · meta        actions
Today                           ------------------------------------------
Timeline                        Content (list, board or stats)
Inbox                 3
All tasks
Habits
Stats
Projects               +
  Product Development  •6  9
  ...
------------------------------
Settings          [Shortcuts]
```

- The sidebar names places only: Today, Timeline, Inbox, All tasks, Habits, Stats, then Projects. The tab strip goes away. (I kept the name "Timeline": the e2e tests, the command palette and existing users know it.)
- Timeline moves into the same shell. Its in-board projects panel stays, because it is the drag source for planning.
- Every page uses one page header: sidebar toggle, title in sentence case, one quiet meta line, actions on the right.
- Board columns get a horizontal header (title, count, actions). Only a collapsed column stays a narrow vertical strip, because that is its job.
- Cmd+K gets "Go to" commands for every place and opens on navigation, not on Undo.

## Visual direction

- Dark, neutral and quiet. One surface ladder: app background, sidebar, raised rows, popovers. No orbs, no noise, no colored panels.
- One accent (blue) for focus, the current place and the primary action only. Overdue uses amber, as before.
- Type: Inter, five sizes (12, 13, 14, 16, 22). Sentence case everywhere. No uppercase headings.
- Task card: one surface, title row with checkbox, one muted meta line (section · date · project). The task nature color becomes a thin bar on the left edge instead of a full colored footer.
- Focus: one strong accent ring for the keyboard cursor (skill: never a faint gray for the selected row).
- Motion: no new animation. Panels keep their short width transitions.

## Login, sign-up and spaces

These are the public and first-run screens. tasteskill rules that fit a sign-in form apply: plain copy, buttons as verb plus object, one button style, 44 px targets at 390 px, no decorative background. The marketing site (`apps/landing`) is out of scope for this pass.

## Out of scope

Light theme (colors are hard-coded in many components; a token-only light theme would be half done), data model, sync, the desktop shell, the landing site.

## Result (what was built)

Done: findings 1 to 10, and 11 for the spaces page and the narrow headers. Extra fixes found during the work:

- Closed side panels (Details, Stash) kept focusable content. They are now `inert`, so Tab does not go into an invisible panel.
- Empty columns always collapse. Their actions (rename, move, delete, add) now live on the collapsed strip, so an empty column can still be renamed.
- The All tasks filter button is always visible, because it shows the active filter count.
- Routine titles show as typed. The column for habits without a routine is called "No routine" (was "HABITS").
- Deleting a project now goes to Inbox. The confirm text says that the project's tasks are deleted too.

Still open:

- On phones, the Timeline hides its projects list (the board was too narrow). Projects stay reachable from the sidebar.
- The All tasks column header on phones still uses the old small icon row.
- Light theme, see below.
