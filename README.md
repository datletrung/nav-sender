# Nav Sender

Nav Sender lets you look up a destination, send it to a Comma device, and keep
home, work, and other frequent places saved.

## Setup

1. Install dependencies with `npm install`.
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection string and set
   `BETTER_AUTH_SECRET` to a private, random secret (at least 32 characters).
   Set `BETTER_AUTH_URL` to your public HTTPS origin in production.
3. Generate the Prisma client and create the database tables:

   ```bash
   npm run db:generate
   npm run db:migrate -- --name init
   ```

4. Start the app with `npm run dev`, then open `http://localhost:3000`.
5. Create an account, then add your dongle ID, Mapbox public token, and Comma
   JWT on the Settings page.

## Accounts and privacy

Each account has separate device settings and saved places. The API checks the
signed-in session and scopes all reads, edits, sends, and deletes to that
account. The PWA never caches API responses.

## Install on your phone

Deploy over HTTPS (or use `localhost` while developing), open Nav Sender in a
supported browser, then choose **Install app**. On iPhone or iPad, open the site
in Safari, tap **Share**, then **Add to Home Screen**. The app shell is cached
for repeat visits; searching and sending destinations still require a network
connection.

Production builds use Webpack so `next-pwa` can generate the service worker:

```bash
npm run build
npm run start
```

The Comma JWT is encrypted in the browser with AES-256-GCM before being sent
for storage. The database stores only the ciphertext and IV. A random
encryption key is kept in this browser's local storage and sent over HTTPS only
when the server needs to validate the JWT or authenticate a Comma request. The
server decrypts it in memory and does not persist the plaintext. The key is not
synced automatically. To link another browser without entering the JWT again,
open **Link another browser with QR** in Settings on a browser that already has
the key, then scan the code with the other device. The QR carries the key in a
URL fragment, which is not sent in the page request; the linked browser still
needs to sign in.

This protects against a database-only disclosure, not a compromised server,
browser, or same-origin script. In particular, local storage is accessible to
JavaScript running on this origin, so protect the site against XSS and never
log request bodies or credential headers. The server validates a newly entered
JWT with Comma's `/v1/me` endpoint. It does not refresh JWTs; replace an expired
or rejected token in Settings. The JWT is used to authenticate with Comma and
Athena, not sent to the vehicle.

The migration to encrypted credentials drops the old plaintext `commaJwt`
column. Existing JWTs must be entered again after migrating; copies in
pre-migration database backups are not changed by this migration. The Mapbox
public token is separate and is used by the browser-side map and place search.
When changed in Settings, the server sends it to your configured Comma device
before saving it. If Athena or the device does not acknowledge the command, the
token update is not saved. Keep `.env` and `.env.local` private; both are
ignored by git.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
