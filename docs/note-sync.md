# Tasks from a Markdown note

`wbd note sync FILE` reads the open checkboxes of one Markdown note, for example
an Obsidian note. Each new one becomes a task. The command never writes to the
note.

```sh
wbd note sync /notes/Inbox.md --dry-run   # shows what would happen
wbd note sync /notes/Inbox.md
```

`- [ ] Sheet 9 Friday 14:00 90m` becomes the Inbox task "Sheet 9" with day, time
and length. "Tomorrow" counts from the day the note was last saved.

Not read: lines without a checkbox, ticked and indented checkboxes, and code
blocks.

## After that, note and task are independent

- A tick, an edit or a deleted line in the note does not change the task.
- A task that you finish, change or delete in the app does not change the note.
  It also does not come back.
- A line with a new title is a new task. The old task stays.
- Equal lines are one task. An open Inbox task with the same title is used, so a
  new day or time in the line makes no second task.
- A line that was gone or ticked for more than a day, and is open again, is a
  new task. Use this for things that repeat.

The command waits for the next run if the note changed in the last 10 seconds,
is empty or has conflict markers. It refuses conflict copies and a missing file.

The link between lines and tasks is stored on the server in
`$WBD_DB_PATH/note-sync`. It contains the text of the lines. If it is lost, or if
you move the note, lines without an open Inbox task become tasks again.

## Run it with a timer

The container needs access to the folder of the note. Mount the folder, not the
file, because editors replace files when they save. `:ro` makes it read-only.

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
