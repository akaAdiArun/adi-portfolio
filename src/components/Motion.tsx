import { useEffect, useLayoutEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import { installScroll } from './scroll'
import { installAtmosphere } from './introSky'

export function Motion({ pageKey }: { pageKey: string }) {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    return installScroll()
  }, [])

  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const motion = gsap.matchMedia()
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      const releaseAtmosphere = installAtmosphere()
      document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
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
      if (document.querySelector('.bio')) {
        gsap.from('.bio .word', {
          yPercent: 76,
          opacity: 0,
          duration: 0.65,
          stagger: 0.025,
          ease: 'power3.out',
          scrollTrigger: { trigger: '.bio', start: 'top 92%', once: true },
        })
      }
      document.querySelectorAll<HTMLElement>('.project figure').forEach((figure) => {
        gsap.fromTo(
          figure,
          { clipPath: 'inset(12% 0% 0% 0% round 16px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            ease: 'none',
            scrollTrigger: { trigger: figure, start: 'top bottom', end: 'center 68%', scrub: true },
          },
        )
      })
      const refresh = () => ScrollTrigger.refresh()
      document.fonts.addEventListener('loadingdone', refresh)
      return () => {
        releaseAtmosphere?.()
        document.fonts.removeEventListener('loadingdone', refresh)
      }
    })
    return () => motion.revert()
  }, [pageKey])
  return null
}
