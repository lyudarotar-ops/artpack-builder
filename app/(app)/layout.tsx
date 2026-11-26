import { redirect } from 'next/navigation';
import { NavBar } from '@/components/NavBar';
import { getCurrentUser } from '@/lib/session';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = getCurrentUser();
  if (!user) redirect('/login');
  return (
    <>
      <NavBar />
      <main className="page">{children}</main>
    </>
  );
}
