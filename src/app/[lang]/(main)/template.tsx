import { PageTransition } from '@/shared/ui/PageTransition';

/** template با هر ناوبری از نو mount می‌شود — جای ورود نرم صفحه تازه */
export default function MainTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
