import { Html, Head, Main, NextScript, type DocumentProps } from 'next/document'

export default function Document({ __NEXT_DATA__ }: DocumentProps) {
  return (
    <Html lang="en">
      <Head />
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `{
              const root = document.documentElement
              // Run before the browser finds anchor targets and before Next
              // reads location.hash to schedule its own scrollIntoView().
              const navigation = performance.getEntriesByType('navigation')[0]
              if (${__NEXT_DATA__.page === '/'} && (navigation ? navigation.type === 'reload' : performance.navigation?.type === 1)) {
                history.scrollRestoration = 'manual'
                if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
                window.scrollTo(0, 0)
                root.dataset.homeReload = ''
              }
              if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                root.classList.add('initializing')
                // Only a missing client bundle can trigger this bootstrap escape.
                // Hydration hands recovery over to the animation's activity check.
                const boot = setTimeout(() => root.classList.remove('initializing'), 10000)
                window.addEventListener('intro-start', () => clearTimeout(boot), { once: true })
              }
            }`,
          }}
        />
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
