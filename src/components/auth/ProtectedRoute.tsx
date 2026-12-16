import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, AppRole } from '@/contexts/AuthContext';
import { useGuest } from '@/contexts/GuestContext';
import { LoadingAptus } from '@/components/brand/LoadingAptus';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: AppRole[];
  /** Páginas institucionais (admin/banco) não são acessíveis em modo visitante. */
  blockGuest?: boolean;
}

export function ProtectedRoute({ children, allowedRoles, blockGuest }: ProtectedRouteProps) {
  const { user, role, profile, loading, canAccess } = useAuth();
  const { isGuest } = useGuest();
  const location = useLocation();

  if (loading) {
    return <LoadingAptus label="A verificar a tua sessão" />;
  }

  // Modo visitante: entra na plataforma real, sem conta, durante 2 horas.
  if (!user && isGuest && !blockGuest) {
    return <>{children}</>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }


  // Nota: o portal de comprador foi descontinuado — todas as contas usam o mesmo dashboard.

  if (role !== 'admin' && profile?.is_blocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Conta bloqueada</h1>
          <p className="text-muted-foreground">Contacta a administração do Giro para esclarecer o estado da tua conta.</p>
        </div>
      </div>
    );
  }

  if (role !== 'admin' && profile?.approval_status === 'pending') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold mb-2">Conta em análise</h1>
          <p className="text-muted-foreground">A administração está a rever os dados da conta. O acesso às áreas protegidas fica disponível depois da aprovação.</p>
        </div>
      </div>
    );
  }

  if (role !== 'admin' && profile?.approval_status === 'rejected') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Conta não aprovada</h1>
          <p className="text-muted-foreground">Contacta a administração para obteres informação sobre a decisão.</p>
        </div>
      </div>
    );
  }

  const permissionForPath = [
    ['/saft', 'saft'],
    ['/credito', 'credito'],
    ['/documentos', 'documentos'],
    ['/empresa', 'empresa'],
    ['/dashboard', 'score'],
  ].find(([path]) => location.pathname === path || location.pathname.startsWith(`${path}/`))?.[1];

  if (role !== 'admin' && permissionForPath && profile?.page_permissions?.[permissionForPath] === false) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Acesso não autorizado</h1>
          <p className="text-muted-foreground">A administração retirou o acesso a esta área da conta.</p>
        </div>
      </div>
    );
  }


  // Redirect sellers trying to access buyer pages
  if (role && role !== 'comprador' && allowedRoles?.includes('comprador') && allowedRoles.length === 1) {
    return <Navigate to="/dashboard" replace />;
  }

  if (allowedRoles && !canAccess(allowedRoles)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Acesso Negado</h1>
          <p className="text-muted-foreground">
            Não tem permissão para aceder a esta página.
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Seu nível de acesso: <span className="font-medium capitalize">{role}</span>
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
