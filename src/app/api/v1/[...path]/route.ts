// Clinic API (all non-AI operations). Business rules live in src/server/routes.
// The AI chat model is a separate FastAPI service, called from /chat/messages.
import { createRouter } from '@/server/router'
import { adminRoutes } from '@/server/routes/admin'
import { appointmentRoutes } from '@/server/routes/appointments'
import { chatRoutes } from '@/server/routes/chat'
import { doctorRoutes } from '@/server/routes/doctors'
import { peopleRoutes } from '@/server/routes/people'

export const dynamic = 'force-dynamic'

const handle = createRouter([...doctorRoutes, ...appointmentRoutes, ...peopleRoutes, ...chatRoutes, ...adminRoutes])

type Ctx = { params: Promise<{ path: string[] }> }
const route = async (req: Request, { params }: Ctx) => handle(req, '/' + (await params).path.join('/'))

export { route as GET, route as POST, route as PATCH, route as PUT, route as DELETE }
