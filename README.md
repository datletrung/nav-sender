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

The Comma JWT is only used on the server and is never returned by the settings
API. The Mapbox public token is used by the browser-side map and place search;
when you change it in Settings, the server sends it to your configured Comma
device before saving it. If Athena or the device does not acknowledge the
command, the token update is not saved. Keep `.env` and `.env.local` private;
both are ignored by git.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
