import { useLayoutEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import { installAtmosphere } from './introSky'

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
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      // The closing line finishes even if the reader stops or reverses.
      const closing = document.querySelector<HTMLElement>('.closing h2')
      if (closing) {
        gsap.from(closing, {
          y: 32,
          opacity: 0,
          duration: 0.85,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: closing, start: 'top bottom', once: true },
        })
      }
      document.querySelectorAll<HTMLElement>('[data-assemble]').forEach((title) => {
        const words = title.querySelectorAll('.word')
        // Bring neighboring words together over a short, bounded stagger.
        // Preserve the text layout and the stationary ink aperture.
        gsap.from(words, {
          x: (i) => (words.length === 1 ? 0 : (i % 2 ? 1 : -1) * 14),
          yPercent: (i) => 32 + (i % 3) * 6,
          rotationX: -26,
          transformPerspective: 620,
          opacity: 0,
          duration: 0.82,
          stagger: Math.min(0.095, 0.48 / words.length),
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: title, start: 'top 93%', once: true },
        })
      })
      document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        if (el.matches('.chapter')) {
          gsap.from(el, {
            opacity: 0,
            y: 24,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 76%', scrub: true },
          })
          return
        }
        const nodes = el.hasAttribute('data-stagger') ? el.children : el
        gsap.from(nodes, {
          y: 38,
          opacity: 0,
          stagger: 0.07,
          duration: 0.8,
          ease: 'power3.out',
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
    })
    return () => motion.revert()
  }, [pageKey])
  return <div className="scrollIndicator" aria-hidden="true" />
}
