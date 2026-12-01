// Optimistic route protection (Next 16 "proxy", formerly middleware).
// This only improves UX by redirecting early. Real authorisation is enforced by
// the /api/v1 routes on every request (Supabase RLS blocks direct table access).
import { NextResponse, type NextRequest } from 'next/server'

const SESSION_COOKIE = 'aster_session'

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const live = process.env.NEXT_PUBLIC_DATA_MODE === 'live'
  const session = request.cookies.get(SESSION_COOKIE)?.value
  const hasSupabase = request.cookies.getAll().some(c => c.name.startsWith('sb-') && c.name.includes('auth-token'))

  const isPatientArea = pathname.startsWith('/patient')
  const isStaffArea = pathname.startsWith('/staff') && !pathname.startsWith('/staff/login') && !pathname.startsWith('/staff/set-password')

  const signedIn = live ? hasSupabase && !!session : !!session
  const toLogin = (path: string) => {
    const url = new URL(path, request.url)
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }

  if (isPatientArea) {
    if (!signedIn) return toLogin('/login')
    if (session?.startsWith('staff')) return NextResponse.redirect(new URL('/staff/dashboard', request.url))
  }
  if (isStaffArea) {
    if (!signedIn) return toLogin('/staff/login')
    if (!session?.startsWith('staff')) return NextResponse.redirect(new URL('/patient/dashboard', request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/patient/:path*', '/staff/:path*'],
}
