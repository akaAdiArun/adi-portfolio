import type { AppProps } from 'next/app'
import Head from 'next/head'
import localFont from 'next/font/local'
import { asset, profile } from '@/content'
import { Navigation, Footer } from '@/components/Structure'
import { Intro } from '@/components/Intro'
import { Fluid } from '@/components/Fluid'
import { PageTransitions } from '@/components/TransitionLink'
import { Motion } from '@/components/Motion'
import 'lenis/dist/lenis.css'
import '@/styles/global.css'

const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',
  weight: '100 900',
  display: 'swap',
})

export default function App({ Component, pageProps, router }: AppProps) {
  const pageKey = pageProps.project?.slug || router.pathname
  const title = (pageProps.project?.title ?? 'Adi Portfolio') + ' — ' + profile.name
  const canonical =
    'https://akaadiarun.github.io' + asset(pageProps.project ? 'projects/' + pageKey + '/' : '')
  return (
    <div className={inter.className}>
      <Head>
        <title>{title}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content={pageProps.project?.summary ?? profile.intro} />
        <meta name="theme-color" content="#f6f6f3" />
        <meta property="og:site_name" content="Adi Portfolio" />
        <meta property="og:title" content={title} />
        {router.pathname !== '/404' && <meta property="og:url" content={canonical} />}
        {router.pathname !== '/404' && <link rel="canonical" href={canonical} />}
        <meta property="og:description" content={pageProps.project?.summary ?? profile.intro} />
        <meta property="og:image" content={'https://akaadiarun.github.io' + asset('social.png')} />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="icon" href={asset('mark.svg?v=2')} />
      </Head>
      <Intro />
      <div id="top">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Fluid />
        <Motion pageKey={pageKey} />
        <PageTransitions>
          <Navigation />
          <main id="main" tabIndex={-1} key={pageKey}>
            <Component {...pageProps} />
          </main>
          <Footer />
        </PageTransitions>
      </div>
    </div>
  )
}
