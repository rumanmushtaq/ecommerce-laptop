/** The site's public origin, for canonical URLs, Open Graph, robots.txt and the sitemap (NEXT_PUBLIC_SITE_URL). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://ecommerce-laptop-three.vercel.app').replace(/\/+$/, '')
