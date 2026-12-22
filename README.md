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

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/)
