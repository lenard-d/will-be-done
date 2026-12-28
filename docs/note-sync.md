# Tasks from a Markdown note

`wbd note sync FILE` reads the checkboxes of one Markdown note, for example an
Obsidian note, and keeps the matching tasks up to date.

```sh
wbd note sync /notes/Inbox.md --dry-run   # shows what would happen
wbd note sync /notes/Inbox.md
```

| In the note                               | In the app                                         |
| ----------------------------------------- | -------------------------------------------------- |
| New line `- [ ] Sheet 9 Friday 14:00 90m` | New Inbox task "Sheet 9" with day, time and length |
| Line changed                              | The same task changes                              |
| `[ ]` becomes `[x]`                       | Task is done                                       |
| `[x]` becomes `[ ]`                       | Task is open again                                 |
| Line deleted or moved                     | Nothing                                            |

Not read: lines without a checkbox, indented checkboxes, code blocks, and lines
that are already ticked when the command sees them for the first time.

## Rules

- The command does not write to the note. With `--tick-done` it ticks the box
  of a task that you finished in the app. It replaces one character per box,
  and stops if the note changed in the meantime.
- Only a change in the note counts. A title, day or state that you change in
  the app stays.
- Equal lines are one task. It is done when all copies are ticked.
- A line counts as changed when the new text is similar. A very different text
  is a new task, and the old task stays open.
- A removed day, time or length stays in the app. A new one replaces the old.
- "Tomorrow" counts from the day the note was last saved.
- The command waits for the next run if the note changed in the last 10
  seconds, is empty, has conflict markers, or if only its end is missing.
  It refuses conflict copies and a missing file.

The link between lines and tasks is stored on the server in
`$WBD_DB_PATH/note-sync`. It contains the text of the note. If it is lost, or
if you move the note, the next run finds open Inbox tasks by their title.

## Run it with a timer

The container needs access to the folder of the note. Mount the folder, not the
file, because editors replace files when they save. `:ro` makes it read-only.
Leave it out only for `--tick-done`.

```yaml
volumes:
  - /home/me/Vault/Inbox:/notes:ro
```

`~/.config/systemd/user/wbd-note.service`. `TZ` decides what "today" means.

```ini
[Service]
Type=oneshot
ExecStart=docker exec -e TZ=Europe/Berlin will-be-done wbd note sync /notes/Inbox.md
```

`~/.config/systemd/user/wbd-note.timer`

```ini
[Timer]
OnCalendar=*:0/5
[Install]
WantedBy=timers.target
```

Start it with `systemctl --user enable --now wbd-note.timer`. An open app shows
the new tasks within one minute. To stop, disable the timer. The tasks stay.
