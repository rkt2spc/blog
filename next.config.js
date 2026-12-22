/** @type {import('next').NextConfig} */
const nextConfig = {
  // Every page is static: `next build` writes the site to out/, and Cloudflare serves it from there.
  // Response headers are in public/_headers.
  output: 'export',
  images: {
    loader: 'custom',
    loaderFile: './src/lib/image/cloudflareLoader.ts',
  },
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
  assetPrefix: process.env.NEXT_PUBLIC_ASSETS_PREFIX,
  reactStrictMode: true,
  turbopack: {
    rules: {
      '*.svg': {
        loaders: ['@svgr/webpack'],
        as: '*.js',
      },
    },
  },
}

module.exports = nextConfig
