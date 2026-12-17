import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, AppRole } from '@/contexts/AuthContext';
import { useGuest } from '@/contexts/GuestContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { LoadingAptus } from '@/components/brand/LoadingAptus';
import {
  canViewPage,
  getPagePermissionKey,
  isCompanyAccountAdmin,
  requiresCompanyAccount,
} from '@/lib/access-control';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: AppRole[];
  allowGuest?: boolean;
  /** Páginas institucionais (admin/banco) não são acessíveis em modo visitante. */
  blockGuest?: boolean;
}

function AccessMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-destructive mb-2">{title}</h1>
        <p className="text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children, allowedRoles, allowGuest = false, blockGuest = false }: ProtectedRouteProps) {
  const { user, role, profile, loading, accessSetupError } = useAuth();
  const { isGuest } = useGuest();
  const { activeAccount, loading: accountLoading, error: accountError } = useActiveAccount();
  const location = useLocation();

  if (loading) {
    return <LoadingAptus label="A verificar a tua sessão" />;
  }

  if (!user) {
    if (isGuest && allowGuest && !blockGuest) return <>{children}</>;
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (accessSetupError || !role) {
    return <AccessMessage title="Acesso da conta por configurar">
      A tua sessão está confirmada, mas não foi possível determinar o tipo de conta ou carregar o teu perfil.
      Termina a sessão e entra novamente. Se o problema continuar, contacta a administração para corrigir o perfil e a função de acesso.
    </AccessMessage>;
  }

  if (role !== 'admin' && profile?.is_blocked) {
    return <AccessMessage title="Conta bloqueada">
      Contacta a administração da Aptus para esclarecer o estado da tua conta.
    </AccessMessage>;
  }

  if (role !== 'admin' && profile?.approval_status === 'pending') {
    return <AccessMessage title="Conta em análise">
      A administração está a rever os dados da conta. O acesso às áreas protegidas fica disponível depois da aprovação.
    </AccessMessage>;
  }

  if (role !== 'admin' && profile?.approval_status === 'rejected') {
    return <AccessMessage title="Conta não aprovada">
      Contacta a administração para obteres informação sobre a decisão.
    </AccessMessage>;
  }

  const isPlatformAdmin = role === 'admin';
  if (
    !canViewPage(role, location.pathname) ||
    (allowedRoles && !isPlatformAdmin && (!role || !allowedRoles.includes(role)))
  ) {
    return <AccessMessage title="Acesso não autorizado">
      Não tem permissão para aceder a esta página.
    </AccessMessage>;
  }

  const permissionKey = getPagePermissionKey(location.pathname);
  if (!isPlatformAdmin && permissionKey && profile?.page_permissions?.[permissionKey] === false) {
    return <AccessMessage title="Acesso não autorizado">
      A administração retirou o acesso a esta área da conta.
    </AccessMessage>;
  }

  if (requiresCompanyAccount(location.pathname)) {
    if (accountLoading) return <LoadingAptus label="A carregar a conta da empresa" />;
    if (accountError || !activeAccount) {
      return <AccessMessage title="Conta da empresa indisponível">
        {accountError || 'Não foi encontrada uma conta empresarial associada ao teu utilizador.'}
      </AccessMessage>;
    }
  }

  if (location.pathname === '/empresa/membros' && !isCompanyAccountAdmin(activeAccount)) {
    return <AccessMessage title="Acesso não autorizado">
      Apenas o proprietário ou um gestor da conta pode aceder à gestão de membros.
    </AccessMessage>;
  }

  return <>{children}</>;
}
