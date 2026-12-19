import type { MetadataRoute } from 'next'
import { SITE_URL } from '../lib/site-url'

/** /robots.txt: the shop is public; the bag, checkout, account, order and tracking pages are not for search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/checkout', '/account', '/order/', '/track', '/studio'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
