import { domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import type { ReactNode } from 'react'

export default function AnimatedSeat({ className, title, children }: { className: string; title: string; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <m.div className={className} role="img" aria-label={title} title={title} animate={{ opacity: [0.65, 1] }} transition={{ duration: 0.28 }}>{children}</m.div>
      </LazyMotion>
    </MotionConfig>
  )
}
