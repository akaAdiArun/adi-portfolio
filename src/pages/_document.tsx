import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head />
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
              const root = document.documentElement
              root.classList.add('initializing')
              // Only a missing client bundle can trigger this bootstrap escape.
              // Hydration hands recovery over to the animation's activity check.
              const boot = setTimeout(() => root.classList.remove('initializing'), 10000)
              window.addEventListener('intro-start', () => clearTimeout(boot), { once: true })
            }`,
          }}
        />
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
