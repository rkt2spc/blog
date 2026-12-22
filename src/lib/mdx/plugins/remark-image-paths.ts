import 'server-only'

import { Image } from 'mdast'
import { visit } from 'unist-util-visit'

/**
 * Keeps image paths as they are written in the post. They would otherwise be percent-encoded
 * ("my image.png" becomes "my%20image.png"), and rehype-mdx-import-media could not find the file.
 */
export default function remarkImagePaths() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (tree: any) =>
    visit(tree, 'image', (node: Image) => {
      node.data = { ...node.data, hProperties: { src: node.url } }
    })
}
