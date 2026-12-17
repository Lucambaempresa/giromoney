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
  MessageSquare,
  UserRound,
  Store,
  Calculator,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { canViewPage, getPagePermissionKey } from '@/lib/access-control';

const tomadorTabs = [
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: FileText, label: 'SAF-T', href: '/saft' },
  { icon: ReceiptText, label: 'Proforma', href: '/proformas' },
  { icon: FileText, label: 'Fatura', href: '/faturas' },
  { icon: CreditCard, label: 'Crédito', href: '/credito' },
  { icon: Store, label: 'Rede Aptus', href: '/rede-giro' },
  { icon: Building2, label: 'Empresa', href: '/empresa' },
] as const;
const particularTabs = [
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: Calculator, label: 'Simulador', href: '/simulador' },
  { icon: Store, label: 'Rede Aptus', href: '/rede-giro' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const financiadorTabs = [
  { icon: Landmark, label: 'Pedidos', href: '/banco' },
  { icon: Store, label: 'Rede Aptus', href: '/rede-giro' },
  { icon: ShieldCheck, label: 'Acessos', href: '/auditoria' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const seguradoraTabs = [
  { icon: Store, label: 'Rede Aptus', href: '/rede-giro' },
  { icon: ShieldCheck, label: 'Coberturas', href: '/seguros' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;
const adminTabs = [
  { icon: MessageSquare, label: 'Comunicações', href: '/admin/comunicacoes' },
  { icon: Store, label: 'Rede Aptus', href: '/rede-giro' },
  { icon: LayoutDashboard, label: 'Resumo', href: '/dashboard' },
  { icon: UserRound, label: 'Perfil', href: '/perfil' },
] as const;

export const MobileTabBar = memo(function MobileTabBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, role } = useAuth();
  const activeRole = role;

  const handleNav = useCallback((href: string) => {
    navigate(href, { replace: false });
  }, [navigate]);
  const tabs = useMemo(() => {
    if (activeRole === 'admin') return adminTabs;
    if (activeRole === 'banco') return financiadorTabs;
    if (activeRole === 'seguradora') return seguradoraTabs;
    if (activeRole === 'comprador') return particularTabs;
    return tomadorTabs;
  }, [activeRole]);
  const visibleTabs = tabs.filter(tab => {
    if (!canViewPage(activeRole, tab.href)) return false;
    const permissionKey = getPagePermissionKey(tab.href);
    return activeRole === 'admin' || !permissionKey || profile?.page_permissions?.[permissionKey] !== false;
  });

  return (
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background safe-bottom" aria-label="Navegação principal">
        <div className="flex h-16 items-center justify-around px-1">
          {visibleTabs.map((tab) => {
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
                  isActive ? 'bg-primary/15 text-primary-ink' : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground',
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