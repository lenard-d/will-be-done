# Google Calendar

The server can show your tasks in Google Calendar. It is off by default.

Every task with a day **and** a time becomes an event in a calendar of its own,
"Will Be Done". The app sends changes to Google within about one minute. It
never reads your other calendars, and changes made in Google do not come back.

| In the app                     | In Google                                 |
| ------------------------------ | ----------------------------------------- |
| Day and time set               | New event. 30 minutes long without length |
| Title, day, time or length new | The same event changes                    |
| Done                           | "✓" before the title                      |
| Deleted, or time removed       | Event deleted                             |
| Repeating task                 | Events for the next 60 days               |

14:00 stays 14:00 when the clocks change. The time zone is the one of your
browser when you connect. To change it, turn the calendar off and connect again.
Events older than 30 days are not changed any more.

## Set it up

You need a Google Cloud project. It costs nothing.

1. Create a project at <https://console.cloud.google.com/projectcreate>.
2. Turn on the Google Calendar API:
   <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com>.
3. Set up the app at <https://console.cloud.google.com/auth/overview>. Choose
   who can use it. See the next section.
4. Add the scope `https://www.googleapis.com/auth/calendar.app.created` under
   "Data access". It allows access only to calendars that this app created.
5. Create a client under "Clients" with the type "Web application". Add this
   redirect address, with your own domain:

   ```
   https://todo.example.com/api/auth/google/calendar/callback
   ```

   If you also use Google sign-in, add the callback of that too. See
   "Self-hosting" in the user guide.

6. Give the server these settings and start it again. Keep the key stable. With
   a new key you must connect again.

   ```sh
   WBD_GOOGLE_CALENDAR=true
   WBD_GOOGLE_CLIENT_ID=<client id>
   WBD_GOOGLE_CLIENT_SECRET=<client secret>
   WBD_GOOGLE_PUBLIC_APP_URL=https://todo.example.com
   WBD_CALENDAR_ENCRYPTION_KEY=<output of: openssl rand -base64 48>
   ```

   These settings also turn on two other features: Google sign-in on the login
   page, and calendar connections (CalDAV and ICS) on the server.

7. Open the app in a browser at that address. Go to Settings, General, "Google
   Calendar" and choose "Connect". The desktop app cannot connect.

## Who can use the app in Google Cloud

| Choice                  | Effect                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| Personal                | Only the account that created the project. Google lists no seven-day limit. Best for one user |
| External, testing       | Up to 100 test users. **The access ends after seven days**, then you must connect again       |
| External, in production | Everyone. Google may ask for a verification                                                   |

You choose "Personal" once, when you set up a new app, at
<https://console.cloud.google.com/auth/overview/personal>. It cannot be changed
to "External" later. Google also ends an access that was not used for six
months. Sources, read on 29 December 2026:
[audience](https://support.google.com/cloud/answer/15549945),
[token expiry](https://developers.google.com/identity/protocols/oauth2).

## When something stops

Settings shows the reason. Tasks are never changed or lost.

- "Connect again": you took the access back, it expired, or you deleted the
  calendar in Google. Connecting again continues with the same calendar, or
  makes a new one if it is gone.
- "Not up to date": Google is not reachable or slow. The server tries again,
  after 15 minutes at the latest.

"Turn off" gives the access back to Google. The calendar stays there. Delete it
in Google Calendar if you do not want it any more.
