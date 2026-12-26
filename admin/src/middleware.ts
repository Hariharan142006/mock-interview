import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get('mock_admin_auth')?.value);
  const roleCookie = request.cookies.get('mock_admin_role')?.value;
  const isLoginPage = pathname.startsWith('/login');

  if (!isLoginPage && (!hasSession || roleCookie !== 'SUPER_ADMIN')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (isLoginPage && hasSession && roleCookie === 'SUPER_ADMIN') {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
