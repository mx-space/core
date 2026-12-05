import { FileText } from 'lucide-react'

import { defineMetadata } from '~/lib/route-meta'

export const metadata = defineMetadata({
  titleKey: 'routes.posts.title',
  descriptionKey: 'routes.posts.description',
  icon: FileText,
  order: 1,
  matchPaths: ['/posts/edit', '/posts/category', '/posts/category/:id'],
})

export { PostsRouteView as default } from '~/features/posts/routes/PostsRouteView'
