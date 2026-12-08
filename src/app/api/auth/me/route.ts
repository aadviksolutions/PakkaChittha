import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/auth/session';
import { getRestaurantPlatformControl } from '@/lib/admin/settings';

export async function GET() {
  try {
    const [session, restaurantControl] = await Promise.all([
      getCurrentSession(),
      getRestaurantPlatformControl(),
    ]);

    if (!session) {
      return NextResponse.json(
        { authenticated: false, user: null, activeBusiness: null, memberships: [] },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: session.user,
      activeBusiness: session.activeBusiness,
      memberships: session.memberships,
      restaurantControl,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to retrieve session';
    return NextResponse.json({ authenticated: false, error: message }, { status: 500 });
  }
}
