# Whoville

Whoville is a mobile-first Secret Santa website. The React client and Node server run together on one origin. SQLite holds accounts, groups, invitations, assignments, wishlists, images, private records, messages and notifications. Server-sent events deliver updates to connected browsers.

## Open on this Mac

Open [Whoville](http://localhost:3000) while the server is running. Double-click `start.command` in Finder to rebuild and start it again after stopping it. Keep the Terminal window open during use. Press Control-C to stop the server.

The launcher uses the bundled Node runtime on this Mac when available. For a fresh install, use Node.js 24 and run the following commands from the project directory.

```sh
npm install
npm run build
npm start
```

A pnpm lockfile is included for pnpm users. Run `npm run dev` to rebuild and launch together. Run `npm test` to run the automated draw and API tests. The tests create their own in-memory databases.

## Play a round

1. Choose **Create a group**. Sign up with your email and save the recovery key. Existing users can log in. Choose the exchange time and time zone, budget and group rules. The reveal time defaults to the exchange time.
2. Use **Members** to copy a 30-day group code or link. **Add person** creates a single-use link limited to the specified account address. Share it directly with the intended person. The app does not email invitations automatically. People enter the draw after joining. Test on one computer with a second browser profile or a private window.
3. Open the group name for settings and the arrow beside it to switch groups. Admins can approve requests and manage participants. The owner must transfer ownership to another admin before leaving.
4. Once at least two people have joined, an admin can draw, regenerate the draft and finalise. The optional draw date controls when an admin may start. Finalisation closes new joins. Everyone receives their own assignment. In very small groups the other assignments may be logically inferable.
5. Tap **+** to add a gift or its name to edit details. Confirming shares the list with the assigned buyer. Edits sync until the deadline, which an admin can clear. Guests can preview the trolley in the current tab and import those gifts once in a group.
6. **My assignment** contains the recipient’s confirmed wishlist, private shopping progress and notes. Chat has separate group, incoming Santa and outgoing recipient conversations. Mystery chat omits sender identifiers. Avoid personal details in messages and photos.
7. When server time reaches the reveal date, open the gift on Home. Individual mode discloses only your Santa. Group mode shows all pairs.

Reopening a final draw or removing a participant from it clears the old assignments, private threads, notes and purchase progress. The app asks for confirmation and alerts the group. Personal wishlists and the group conversation remain. An admin must finalise a fresh draw. A removed member using a general invitation needs approval to rejoin.

## Hosting and optional services

Localhost links work on this computer. To invite people on other devices, run the server on a host with persistent disk and a public HTTPS origin. Use a single Node process. Keep the SQLite directory private and backed up. Forward requests and cookies to the server and disable reverse-proxy buffering on `/events`. Serve the application at the origin root. Static hosting alone cannot run the API.

Copy `.env.example` to `.env` to change settings. Restart the server after editing.

| Setting | Use |
| --- | --- |
| APP_URL | Exact public HTTPS origin, without a trailing slash. Enables secure session cookies. |
| HOST, PORT | Defaults to 127.0.0.1 and 3000. Use the interface required by your host. |
| DATABASE | Defaults to data/whoville.sqlite. Use a persistent volume in a container. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Enable Google login. Register the callback at `APP_URL/auth/callback`. Google and password accounts are kept separate. |
| SMTP_URL, MAIL_FROM | Enable emailed 15-minute recovery keys. The private sign-up key also works without email delivery. |
| VAPID_CONTACT | Set an operator contact for Web Push. The server creates and stores the VAPID key pair. Enable notifications on each supported browser in Settings. |

Password sign-up uses an email address and password without inbox verification. Treat personal links as private. Group admins cannot retrieve other people’s private data through the app. The database operator has access to stored content. Messages are not end-to-end encrypted. The included service is intended for a single small deployment. Before opening registration to the public, review mail verification, abuse limits, backups and retention for your host.

## Project files

- `server.mjs` serves the built site and handles authentication, uploads, sessions, OAuth, recovery, event streams and push subscriptions.
- `backend/store.mjs` defines the schema, draw algorithm, notification delivery and reminders.
- `backend/groups.mjs` enforces membership, permissions, invitation validity, draw state and reveal timing.
- `backend/personal.mjs` scopes wishlist, progress, notebook and conversation access.
- `src/` contains the interface. [Artwork notes](ARTWORK.md) record how the supplied references and logo were used.
- `tests/exchange.test.mjs` covers assignments, roles, privacy, revocation, uploads, chat, deadlines, group isolation and recovery.
