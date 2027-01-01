import { useLayoutEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import { installAtmosphere } from './introSky'
import { withPageLayout } from './scroll'

export function Motion({ pageKey }: { pageKey: string }) {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', installAtmosphere)
    return () => media.revert()
  }, [])

  useLayoutEffect(() => {
    window.dispatchEvent(new Event('page-apertures'))
    const motion = gsap.matchMedia()
    const setup = () => {
      // The closing line finishes even if the reader stops or reverses.
      const closing = document.querySelector<HTMLElement>('.closing h2')
      if (closing) {
        const letters = closing.querySelectorAll<HTMLElement>('i, span')
        // Read the actual balanced lines at entry. Inline positioning keeps
        // kerning, wrapping and the shared ink canvas intact during the reveal.
        gsap.set(letters, { opacity: 0 })
        const reveal = gsap.timeline({
          scrollTrigger: { trigger: closing, start: 'top bottom', once: true },
        })
        let offsets: string[] = []
        reveal.call(() => {
          const box = closing.getBoundingClientRect()
          offsets = Array.from(letters, (letter) => {
            const glyph = letter.getBoundingClientRect()
            const side = (glyph.left + glyph.width / 2 - box.left) / box.width - 0.5
            return side * 2.35 + 'em'
          })
        })
        reveal.fromTo(
          letters,
          {
            left: (index) => offsets[index],
            opacity: 0,
          },
          {
            left: '0em',
            opacity: 1,
            duration: 0.84,
            stagger: { amount: 0.18, from: 'center' },
            ease: 'power2.out',
            immediateRender: false,
            clearProps: 'left,opacity',
          },
          0,
        )
      }
      document.querySelectorAll<HTMLElement>('[data-assemble]').forEach((title) => {
        gsap.fromTo(
          title,
          {
            scale: 0.82,
            y: 12,
            transformOrigin: '50% 40%',
          },
          {
            scale: 1,
            y: 0,
            ease: 'sine.inOut',
            scrollTrigger: {
              trigger: title.classList.contains('bio') ? title.parentElement : title,
              start: 'top 96%',
              end: 'top 55%',
              scrub: 0.32,
              invalidateOnRefresh: true,
            },
          },
        )
      })
      document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        if (el.matches('.chapter')) {
          gsap.from(el, {
            opacity: 0,
            y: 12,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 76%', scrub: true },
          })
          return
        }
        const nodes = el.hasAttribute('data-stagger') ? el.children : el
        gsap.from(nodes, {
          y: 12,
          opacity: 0,
          stagger: 0.045,
          duration: 0.6,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: el, start: 'top 95%', once: true },
        })
      })
      if (document.querySelector('.field'))
        gsap.to('.field', {
          yPercent: 8,
          scale: 1.18,
          ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
        })
      if (document.querySelector('.portrait')) {
        gsap.fromTo(
          '.portrait',
          { yPercent: 10 },
          {
            yPercent: -6,
            ease: 'none',
            scrollTrigger: { trigger: '#about', start: 'top bottom', end: 'bottom top', scrub: true },
          },
        )
        gsap.from('.portrait', {
          opacity: 0,
          scale: 0.92,
          transformOrigin: '50% 100%',
          ease: 'power2.out',
          scrollTrigger: { trigger: '.portrait', start: 'top bottom', end: 'top 65%', scrub: true },
        })
      }
      document.querySelectorAll<HTMLElement>('.project figure').forEach((figure, i) => {
        gsap.fromTo(
          figure,
          { clipPath: 'inset(16% 6% 3% 6% round 28px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            ease: 'power2.out',
            scrollTrigger: {
              trigger: figure,
              start: i % 2 ? 'top 97%' : 'top bottom',
              end: 'center 70%',
              scrub: true,
            },
          },
        )
        // Individual translate composes with the artwork's hover scale.
        gsap.fromTo(
          figure.firstElementChild,
          { '--drift': '5%' },
          {
            '--drift': '-4%',
            ease: 'none',
            scrollTrigger: { trigger: figure, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        )
      })
      const refresh = () => ScrollTrigger.refresh()
      document.fonts.addEventListener('loadingdone', refresh)
      return () => {
        document.fonts.removeEventListener('loadingdone', refresh)
      }
    }
    motion.add('(prefers-reduced-motion: no-preference)', () => withPageLayout(setup))
    return () => motion.revert()
  }, [pageKey])
  return <div className="scrollIndicator" aria-hidden="true" />
}
