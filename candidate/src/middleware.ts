import { NextRequest, NextResponse } from 'next/server';

const STUDENT_PREFIX = '/student';
const FACULTY_PREFIX = '/faculty';
const AUTH_PAGES = ['/login', '/register'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const roleCookie = request.cookies.get('mock_candidate_role')?.value;
  const hasSession = Boolean(request.cookies.get('mock_candidate_auth')?.value);

  const isAuthPage = AUTH_PAGES.some((p) => pathname.startsWith(p));
  const isStudentRoute = pathname.startsWith(STUDENT_PREFIX);
  const isFacultyRoute = pathname.startsWith(FACULTY_PREFIX);

  if ((isStudentRoute || isFacultyRoute) && !hasSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isStudentRoute && roleCookie && roleCookie !== 'STUDENT') {
    return NextResponse.redirect(new URL('/faculty/dashboard', request.url));
  }

  if (isFacultyRoute && roleCookie && roleCookie !== 'FACULTY') {
    return NextResponse.redirect(new URL('/student/dashboard', request.url));
  }

  if (isAuthPage && hasSession && roleCookie) {
    const target = roleCookie === 'FACULTY' ? '/faculty/dashboard' : '/student/dashboard';
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/student/:path*', '/faculty/:path*', '/login', '/register'],
};
