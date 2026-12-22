import 'server-only'

import fs from 'fs'
import path from 'path'

import { DIRECTORY_ROOT } from './constants'

/*
 * The build renders pages in several processes at once, and every process bundles every post. If they
 * all wrote images straight to public/, one of them could read an image that another one is still
 * writing, and the build would fail. So each bundle gets its own directory, and only finished images
 * move to public/.
 */

export function createBundleDirectory(): string {
  const parent = path.join(DIRECTORY_ROOT, '.next')
  fs.mkdirSync(parent, { recursive: true })

  return fs.mkdtempSync(path.join(parent, 'mdx-'))
}

export function publishBundledImages(bundleDirectory: string, publicDirectory: string) {
  for (const file of fs.readdirSync(bundleDirectory)) {
    const publicFile = path.join(publicDirectory, file)

    // File names contain a hash of the content, so an image that is already there is the same image
    if (!fs.existsSync(publicFile)) {
      fs.mkdirSync(publicDirectory, { recursive: true })
      fs.renameSync(path.join(bundleDirectory, file), publicFile)
    }
  }

  fs.rmSync(bundleDirectory, { recursive: true })
}
