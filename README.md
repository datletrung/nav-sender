# Nav Sender

Nav Sender lets you look up a destination, send it to a Comma device, and keep
home, work, and other frequent places saved.

## Setup

1. Install dependencies with `npm install`.
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection string.
3. Generate the Prisma client and create the database tables:

   ```bash
   npm run db:generate
   npm run db:migrate -- --name init
   ```

4. Start the app with `npm run dev`, then open `http://localhost:3000`.
5. Add your dongle ID, Mapbox public token, and Comma JWT on the Settings page.

If `COMMA_DONGLE_ID`, `NEXT_PUBLIC_MAPBOX_TOKEN`, or `COMMA_JWT` are set in
`.env.local` before the first database setup, they are copied into the initial
settings row. Values can be updated later in Settings. The JWT is only used on
the server and is never returned by the settings API. Keep `.env` and
`.env.local` private; both are ignored by git.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
