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

[analytics.rkt2spc.com](https://analytics.rkt2spc.com) shows how many visits the blog gets, what people read and where they come from. Anyone can open it.

- `src/components/Analytics` loads [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/), which counts each page that someone opens, without cookies. Previews and local development aren't counted, and neither are readers with an ad blocker that stops it, such as uBlock Origin.
- `analytics/` is a second Worker, `blog-analytics`. It reads the numbers through Cloudflare's [SQL API](https://developers.cloudflare.com/analytics/sql-api/) and shows the dashboard. Cloudflare publishes it when that folder changes on `main`. Other branches get a preview address, which shows the real numbers.
- The dashboard goes back 7 days, because that is all the SQL API has. Older numbers are on the Web Analytics page of the Cloudflare dashboard, as estimates.

To leave out your own visits, press "Don’t count my visits" at the bottom of the dashboard, once in each browser you use.

In `analytics/`:

- `npm run dev` starts the dashboard with the real numbers. It needs a Cloudflare login (`npx cf auth login`).
- `npm run check` checks the types and runs the tests. The tests have made-up numbers, so look at the preview too after you change a query.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/)
