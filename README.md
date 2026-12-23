# Blog

![NPM Version](https://img.shields.io/github/package-json/v/rkt2spc/blog)

My personal blog

## Tech

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Deploying

Cloudflare serves the blog as a folder of static files, with no server code. It builds every push to `main` and publishes it to [rkt2spc.com](https://rkt2spc.com). Other branches get a preview address.

- `npm run build` writes the site to `out/`. Images and SVGs are in Git LFS, so run `git lfs pull` first.
- `cloudflare.config.ts` describes the Worker that serves the files, and `public/_headers` sets the response headers.
- The commands that Cloudflare runs are in the `blog` Worker's build settings in the Cloudflare dashboard.
- `npm run deploy` builds the site and publishes it from your computer. Sign in once with `npx cf auth login`.

## Analytics

[analytics.rkt2spc.com](https://analytics.rkt2spc.com) shows how many people visit the blog, what they read and where they come from. Anyone can open it.

- `src/components/Analytics` reports each page that someone opens to `rkt2spc.com/api/view`. Previews and local development aren't counted.
- `analytics/` is a second Worker, `blog-analytics`. It receives the reports, keeps them in a [D1](https://developers.cloudflare.com/d1/) database and shows the dashboard. Cloudflare publishes it when that folder changes on `main`. Other branches get a preview address, which shows the real numbers.
- It stores the time, page, source, country, browser, system and device type of each page view, but no IP address. A hash that changes every day tells visitors apart, so someone who comes back on another day counts as a new visitor.

To leave out your own visits, press "Don’t count my visits" at the bottom of the dashboard, once in each browser you use.

To see how many people follow a link that you share, name it with `utm_source`, for example `https://rkt2spc.com/blog/use-encrypted-dns?utm_source=newsletter`. The name can have letters, digits, dots, dashes and underscores.

To remove something from the lists, run SQL on the `blog-analytics` database in the Cloudflare dashboard, for example `DELETE FROM views WHERE source = 'newsletter'`.

In `analytics/`:

- `npm run migrate -- --local` creates a local database, and `npm run dev` starts the dashboard with it.
- `npm run check` checks the types and runs the tests.
- `npm run migrate` applies new files in `migrations/` to the real database. Cloudflare doesn't do this when it publishes the Worker, so do it before you merge code that needs them.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/)
