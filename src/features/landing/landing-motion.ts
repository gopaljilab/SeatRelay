import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export function animateLanding(root: HTMLElement) {
  const media = gsap.matchMedia()

  media.add('(prefers-reduced-motion: no-preference)', () => {
    const revealedCards: HTMLElement[] = []
    for (const group of root.querySelectorAll<HTMLElement>('[data-scroll-reveal]')) {
      if (group.getBoundingClientRect().bottom <= 0) continue
      const cards = Array.from(group.querySelectorAll<HTMLElement>(':scope > *'))
      revealedCards.push(...cards)
      gsap.fromTo(cards, { opacity: 0.55, y: 16 }, {
        opacity: 1,
        y: 0,
        duration: 0.5,
        stagger: 0.09,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'opacity,transform',
        scrollTrigger: { trigger: group, start: 'top 92%', once: true },
      })
    }

    const figures = root.querySelector<HTMLElement>('.problem-numbers')
    const counters = Array.from(figures?.querySelectorAll<HTMLElement>('[data-scroll-count]') ?? [], (element) => ({
      element,
      value: Number(element.textContent),
    }))

    if (figures && figures.getBoundingClientRect().bottom > 0) {
      const count = { progress: 0 }
      gsap.to(count, {
        progress: 1,
        duration: 0.8,
        ease: 'power2.out',
        onUpdate: () => {
          for (const { element, value } of counters) element.textContent = String(Math.round(value * count.progress))
        },
        scrollTrigger: { trigger: figures, start: 'top 86%', once: true },
      })
    }

    const preview = root.querySelector<HTMLElement>('.dashboard-preview')
    const fills = preview?.querySelectorAll<HTMLElement>('[data-scroll-fill]')
    if (preview && fills?.length) {
      gsap.fromTo(fills, { clipPath: 'inset(85% 0% 0% 0%)' }, {
        clipPath: 'inset(0% 0% 0% 0%)',
        ease: 'none',
        immediateRender: false,
        scrollTrigger: { trigger: preview, start: 'top 90%', end: 'top 45%', scrub: true },
      })
    }

    return () => {
      for (const { element, value } of counters) element.textContent = String(value)
      fills?.forEach((fill) => fill.style.removeProperty('clip-path'))
      for (const card of revealedCards) {
        card.style.removeProperty('opacity')
        card.style.removeProperty('transform')
      }
    }
  }, root)

  return () => media.revert()
}
