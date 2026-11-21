import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { memo, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  FileText,
  ReceiptText,
  CreditCard,
  Building2,
  BarChart3,
  Landmark,
  ShieldCheck,
  UserRound,
  Store,
  Calculator,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const tomadorTabs = [
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: FileText, label: 'SAF-T', href: '/saft' },
  { icon: ReceiptText, label: 'Proforma', href: '/proformas' },
  { icon: FileText, label: 'Fatura', href: '/faturas' },
  { icon: CreditCard, label: 'Crédito', href: '/credito' },
  { icon: Store, label: 'Rede Giro', href: '/rede-giro' },
  { icon: Building2, label: 'Empresa', href: '/empresa' },
] as const;
const particularTabs = [
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: Calculator, label: 'Simulador', href: '/simulador' },
  { icon: Store, label: 'Rede Giro', href: '/rede-giro' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const financiadorTabs = [
  { icon: Landmark, label: 'Pedidos', href: '/banco' },
  { icon: Store, label: 'Rede Giro', href: '/rede-giro' },
  { icon: ShieldCheck, label: 'Acessos', href: '/auditoria' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const seguradoraTabs = [
  { icon: Store, label: 'Rede Giro', href: '/rede-giro' },
  { icon: ShieldCheck, label: 'Coberturas', href: '/seguros' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const adminTabs = [
  { icon: ShieldCheck, label: 'Admin', href: '/admin' },
  { icon: Store, label: 'Rede Giro', href: '/rede-giro' },
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;

export const MobileTabBar = memo(function MobileTabBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { workspaceRole } = useAuth();

  const handleNav = useCallback((href: string) => {
    navigate(href, { replace: false });
  }, [navigate]);
  const tabs = useMemo(() => {
    if (workspaceRole === 'admin') return adminTabs;
    if (workspaceRole === 'banco') return financiadorTabs;
    if (workspaceRole === 'seguradora') return seguradoraTabs;
    if (workspaceRole === 'comprador') return particularTabs;
    return tomadorTabs;
  }, [workspaceRole]);

  return (
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background safe-bottom" aria-label="Navegação principal">
        <div className="flex h-16 items-center justify-around px-1">
          {tabs.map((tab) => {
            const isActive = location.pathname === tab.href ||
              (tab.href !== '/dashboard' && location.pathname.startsWith(tab.href));
            const Icon = tab.icon;

            return (
              <button
                key={tab.href}
                type="button"
                onClick={() => handleNav(tab.href)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={isActive ? 2.25 : 2} aria-hidden="true" />
                <span className="truncate leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
  );
});