import { z } from 'zod'

// Static production HTML forbids runtime script compilation.
z.config({ jitless: true })

export { z }
