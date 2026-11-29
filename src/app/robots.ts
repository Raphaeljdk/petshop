import type { MetadataRoute } from 'next'
import { storeOrigin } from '@/lib/storefront-seo'
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV === 'preview') return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/login', '/cadastro', '/ativar-conta', '/ativar-equipe'],
    },
    sitemap: storeOrigin + '/sitemap.xml',
  }
}
