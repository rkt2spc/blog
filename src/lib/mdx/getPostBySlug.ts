import 'server-only'

import fs from 'fs'
import path from 'path'

import { bundleMDX } from 'mdx-bundler'
import readingTime from 'reading-time'

import remarkGfm from 'remark-gfm'
import remarkCodeTitles from './plugins/remark-code-titles'
import remarkImagePaths from './plugins/remark-image-paths'
import remarkMath from 'remark-math'

import rehypeSlug from 'rehype-slug'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeKatex from 'rehype-katex'
import rehypePrismPlus from 'rehype-prism-plus'
import rehypeMdxImportMedia from 'rehype-mdx-import-media'

import { kebabCase, uniq } from '@/lib/util'
import { Post } from '@/types'

import { CACHE_KEY_POSTS } from './constants'
import { cache } from './caches'
import { createBundleDirectory, publishBundledImages } from './bundleDirectory'
import { DIRECTORY_ROOT, DIRECTORY_DATA_POSTS, DIRECTORY_PUBLIC_STATIC } from './constants'

export default async function getPostBySlug(slug: string): Promise<Post> {
  const cacheKey = `${CACHE_KEY_POSTS}[slug:${slug}]`

  const cachedPost = cache.get<Post>(cacheKey)
  if (cachedPost) {
    return cachedPost
  }

  const mdxSourcePath = [
    path.join(DIRECTORY_DATA_POSTS, `${slug}.mdx`),
    path.join(DIRECTORY_DATA_POSTS, `${slug}.md`),
    path.join(DIRECTORY_DATA_POSTS, `${slug}/index.mdx`),
    path.join(DIRECTORY_DATA_POSTS, `${slug}/index.md`),
  ].find(fs.existsSync)

  const mdxSource = mdxSourcePath ? fs.readFileSync(mdxSourcePath, 'utf8') : ''

  // https://github.com/kentcdodds/mdx-bundler#nextjs-esbuild-enoent
  if (process.platform === 'win32') {
    process.env.ESBUILD_BINARY_PATH = path.join(DIRECTORY_ROOT, 'node_modules/esbuild/esbuild.exe')
  } else {
    process.env.ESBUILD_BINARY_PATH = path.join(DIRECTORY_ROOT, 'node_modules/esbuild/bin/esbuild')
  }

  const cwd = mdxSourcePath ? path.dirname(mdxSourcePath) : DIRECTORY_DATA_POSTS
  const bundleDirectory = createBundleDirectory()

  const { code, frontmatter } = await bundleMDX({
    cwd: cwd,
    source: mdxSource,
    mdxOptions: (options) => {
      options.remarkPlugins = [
        ...(options.remarkPlugins ?? []),
        remarkGfm,
        remarkCodeTitles,
        remarkImagePaths,
        remarkMath,
      ]
      options.rehypePlugins = [
        ...(options.rehypePlugins ?? []),
        rehypeSlug,
        rehypeAutolinkHeadings,
        rehypeKatex,
        [rehypePrismPlus, { ignoreMissing: true }],
        rehypeMdxImportMedia,
      ]
      return options
    },
    esbuildOptions: (options) => {
      options.outdir = bundleDirectory
      options.loader = {
        ...options.loader,
        '.svg': 'dataurl',
        '.png': 'file',
        '.jpg': 'file',
        '.webp': 'file',
        '.gif': 'file',
      }
      options.publicPath = path.join(
        process.env.NEXT_PUBLIC_BASE_PATH || '/',
        'static',
        'blog',
        slug,
        'images'
      )
      options.write = true

      return options
    },
  })

  publishBundledImages(bundleDirectory, path.join(DIRECTORY_PUBLIC_STATIC, 'blog', slug, 'images'))

  const { title, date, summary, thumbnail, tags, draft } = frontmatter
  const readingMinutes = readingTime(mdxSource).minutes

  if (!title || !date || !summary) {
    throw new Error(`post[${slug}] is missing metadata`)
  }

  const normalizedTags = uniq((tags || []).map((tag: string) => kebabCase(tag)))

  const post: Post = {
    mdxCode: code,
    metadata: {
      slug: slug,
      title: title,
      date: new Date(date),
      summary: summary,
      thumbnail: thumbnail || '',
      readingMinutes: readingMinutes,
      tags: normalizedTags,
      draft: draft || false,
    },
  }

  cache.set(cacheKey, post)
  return post
}
