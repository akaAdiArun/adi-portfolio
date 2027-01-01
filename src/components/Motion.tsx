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
      const track = document.querySelector<HTMLElement>('.closingTrack')
      if (track) {
        const heading = track.querySelector<HTMLElement>('h2')!
        const words = heading.querySelectorAll<HTMLElement>('i')
        // Work outwards from the actual balanced lines. Layout offsets
        // ignore the 3D transforms, even on a refresh halfway through.
        const reveal = gsap.fromTo(
          words,
          {
            transformPerspective: 950,
            x: (_, word: HTMLElement) =>
              (word.offsetLeft + (word.offsetWidth - heading.offsetWidth) / 2) * 0.67,
            y: (_, word: HTMLElement) =>
              (word.offsetTop + (word.offsetHeight - heading.offsetHeight) / 2) * 0.58,
            z: (i) => 325 + 72 * Math.cos(i * 2.4),
            rotationX: (i) => 38 * Math.cos(i * 2.1),
            opacity: 0,
          },
          {
            z: 0,
            rotationX: 0,
            x: 0,
            y: 0,
            opacity: 1,
            ease: 'power1.out',
            stagger: { amount: 0.42, from: 'center' },
            duration: 2.15,
            paused: true,
            clearProps: 'transform,opacity',
          },
        )
        // Scroll drives the assembly. When the visitor rests midway, let
        // the same tween finish without ever scrubbing back to hidden type.
        const finish = gsap.delayedCall(0.55, () => reveal.play()).pause()
        const playhead = { value: 0 }
        gsap.to(playhead, {
          value: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: track,
            start: 'top 34%',
            end: 'top -85%',
            scrub: 0.42,
            onRefresh: () => reveal.invalidate().progress(reveal.progress()),
          },
          onUpdate(this: gsap.core.Tween) {
            if (!this.scrollTrigger?.progress || playhead.value <= reveal.progress()) return
            reveal.pause().progress(playhead.value)
            finish.restart(true)
          },
        })
        ScrollTrigger.create({
          trigger: track,
          start: 'top bottom',
          onLeaveBack() {
            finish.pause()
            reveal.pause(0)
          },
        })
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
