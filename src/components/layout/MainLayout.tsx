import { ReactNode, useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { MobileTabBar } from './MobileTabBar';
import { GuestBanner } from '@/components/guest/GuestBanner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowUp, Menu } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ReadingProgress } from './ReadingProgress';


interface MainLayoutProps {
  children: ReactNode;
  className?: string;
  title?: string;
  description?: string;
  maxWidth?: 'default' | 'full' | 'xl' | '2xl' | '4xl' | '6xl';
  padding?: 'default' | 'none' | 'sm' | 'lg' | 'xl';
  loading?: boolean;
}

export function MainLayout({ 
  children, 
  className,
  title,
  description,
  maxWidth = 'default',
  padding = 'default',
  loading = false,
}: MainLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    const checkSidebarWidth = () => {
      const sidebar = document.querySelector('aside');
      if (sidebar) {
        setSidebarCollapsed(sidebar.clientWidth < 100);
      }
    };
    const observer = new ResizeObserver(checkSidebarWidth);
    const sidebar = document.querySelector('aside');
    if (sidebar) {
      observer.observe(sidebar);
      checkSidebarWidth();
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop((window.pageYOffset || document.documentElement.scrollTop) > 400);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => { setIsMobileSidebarOpen(false); }, [children]);

  useEffect(() => {
    document.body.style.overflow = isMobileSidebarOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [isMobileSidebarOpen]);

  const scrollToTop = () => window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });

  const maxWidthClass = {
    full: 'max-w-full', xl: 'max-w-screen-xl', '2xl': 'max-w-screen-2xl',
    '4xl': 'max-w-[1600px]', '6xl': 'max-w-[1800px]', default: 'max-w-6xl',
  }[maxWidth];

  const paddingClass = {
    none: 'p-0', sm: 'p-4 sm:p-6', lg: 'p-6 sm:p-8',
    xl: 'p-8 sm:p-10 lg:p-12', default: 'p-6 sm:p-8 lg:p-10',
  }[padding];

  const layout = (
    <div className="relative min-h-screen bg-background">
      <ReadingProgress />
      {/* Desktop sidebar */}
      {!isMobile && <Sidebar />}

      {/* Mobile sidebar overlay */}
      {isMobile && isMobileSidebarOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-foreground/30"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-label="Fechar menu de navegação"
          />
          <div
            className="fixed left-0 top-0 z-50 h-full"
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação"
          >
            <Sidebar />
          </div>
        </>
      )}

      {/* Main content area */}
      <div className={cn(
        'relative transition-all duration-300 ease-brand min-h-screen flex flex-col',
        !isMobile && (sidebarCollapsed ? 'lg:ml-[72px]' : 'lg:ml-64'),
        isMobile && 'pb-20' // space for tabbar
      )}>
        {/* Header */}
        <div className="sticky top-0 z-40">
          <GuestBanner />
          <Header />
        </div>


        {/* Floating sidebar toggle (mobile only) — amber FAB right side */}
        {isMobile && !isMobileSidebarOpen && (
          <Button
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={isMobileSidebarOpen}
            variant="default"
            size="icon"
            className="fixed right-4 top-1/2 z-50 h-12 w-12 -translate-y-1/2 shadow-lg"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>
        )}

        <main className="flex-1 relative">
          {(title || description) && (
            <div className="border-b bg-background">
              <div className={cn('mx-auto px-4 sm:px-6 lg:px-8 py-8', maxWidthClass)}>
                <div className="space-y-2">
                  {title && (
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                      {title}
                    </h1>
                  )}
                  {description && (
                    <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{description}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className={cn('mx-auto', maxWidthClass, paddingClass)}>
            {loading ? (
              <div className="space-y-6" role="status" aria-label="A carregar os teus dados" aria-busy="true">
                <span className="sr-only">A carregar os teus dados</span>
                <Skeleton className="h-8 w-56" />
                <div className="grid gap-6 md:grid-cols-2">
                  <Skeleton className="h-40 rounded-xl" />
                  <Skeleton className="h-40 rounded-xl" />
                </div>
                <Skeleton className="h-64 rounded-xl" />
              </div>
            ) : (
              <div className={cn('animate-page-enter', className)}>
                {children}
              </div>
            )}
          </div>
        </main>

        {/* Footer - hidden on mobile */}
        {!isMobile && (
          <footer className="mt-auto border-t bg-muted/30">
            <div className={cn('mx-auto px-4 sm:px-6 lg:px-8 py-6', maxWidthClass)}>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-left">
                  <p className="text-sm text-muted-foreground">
                    © {new Date().getFullYear()} Aptus. Informação clara, com prova em cada passo.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Desenvolvido em Angola</p>
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <a href="#" className="transition-colors hover:text-primary-ink hover:underline dark:hover:text-primary-ink">Documentação</a>
                  <span className="text-muted-foreground/50">•</span>
                  <a href="#" className="transition-colors hover:text-primary-ink hover:underline dark:hover:text-primary-ink">Suporte</a>
                  <span className="text-muted-foreground/50">•</span>
                  <a href="#" className="transition-colors hover:text-primary-ink hover:underline dark:hover:text-primary-ink">Privacidade</a>
                </div>
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* Mobile Tab Bar */}
      {isMobile && <MobileTabBar />}

      {/* Scroll to top */}
      {showScrollTop && (
        <Button
          onClick={scrollToTop}
          size="icon"
          className={cn(
            'fixed z-50 shadow-lg',
            isMobile ? 'bottom-24 right-4' : 'bottom-6 right-6'
          )}
          aria-label="Voltar ao topo"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </Button>
      )}

    </div>
  );

  return <TooltipProvider>{layout}</TooltipProvider>;
}