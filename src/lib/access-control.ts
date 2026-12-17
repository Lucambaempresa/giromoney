import type { CompanyAccount, CompanyRole } from '@/contexts/ActiveAccountContext';
import type { AppRole } from '@/contexts/AuthContext';

const companyRoles = ['operador', 'contador'] as const satisfies readonly AppRole[];
const allRoles = ['admin', 'operador', 'contador', 'comprador', 'banco', 'seguradora'] as const satisfies readonly AppRole[];

export const PAGE_ACCESS = {
  '/dashboard': ['admin', 'operador', 'contador', 'comprador'],
  '/saft': companyRoles,
  '/proformas': companyRoles,
  '/faturas': companyRoles,
  '/credito': companyRoles,
  '/documentos': companyRoles,
  '/empresa': companyRoles,
  '/empresa/membros': companyRoles,
  '/dinheiro': companyRoles,
  '/sazonalidade': companyRoles,
  '/rede-giro': allRoles,
  '/seguros': ['operador', 'contador', 'seguradora'],
  '/banco': ['banco'],
  '/auditoria': ['banco'],
  '/financiador/*': ['banco'],
  '/notificacoes': allRoles,
  '/perfil': allRoles,
  '/configuracoes': allRoles,
  '/simulador': allRoles,
  '/admin': ['admin'],
  '/admin/landing-analytics': ['admin'],
  '/admin/comunicacoes': ['admin'],
} as const satisfies Record<string, readonly AppRole[]>;

export function resolveAppRole(roles: readonly AppRole[], accountType?: string | null): AppRole | null {
  if (roles.includes('admin')) return 'admin';

  const accountRole: Partial<Record<string, AppRole>> = {
    mpme: 'operador',
    empresa: 'operador',
    vendedor: 'operador',
    particular: 'comprador',
    comprador: 'comprador',
    banco: 'banco',
    financiador: 'banco',
    seguradora: 'seguradora',
    contador: 'contador',
  };
  const preferredRole = accountType ? accountRole[accountType.trim().toLowerCase()] : undefined;
  if (preferredRole && roles.includes(preferredRole)) return preferredRole;

  return roles[0] ?? null;
}

export const COMPANY_ADMIN_ROLES: readonly CompanyRole[] = ['owner', 'gestor'];

const COMPANY_ACCOUNT_PATHS = [
  '/saft',
  '/proformas',
  '/faturas',
  '/credito',
  '/documentos',
  '/empresa',
  '/dinheiro',
  '/sazonalidade',
] as const;

const PAGE_PERMISSION_PATHS: Record<string, string> = {
  '/saft': 'saft',
  '/credito': 'credito',
  '/documentos': 'documentos',
  '/empresa': 'empresa',
  '/dashboard': 'score',
};

function normalizePath(path: string): string {
  const pathname = path.split(/[?#]/, 1)[0];
  const normalized = pathname.replace(/\/+$/, '');
  return normalized || '/';
}

export function canViewPage(role: AppRole | null | undefined, path: string): boolean {
  if (!role) return false;
  const normalizedPath = normalizePath(path);
  const matchedEntry = Object.entries(PAGE_ACCESS).find(([pattern]) => {
    if (pattern.endsWith('/*')) {
      const basePath = pattern.slice(0, -2);
      return normalizedPath === basePath || normalizedPath.startsWith(`${basePath}/`);
    }
    return normalizedPath === pattern;
  });
  return !!matchedEntry && matchedEntry[1].some(allowedRole => allowedRole === role);
}

export function requiresCompanyAccount(path: string): boolean {
  const normalizedPath = normalizePath(path);
  return COMPANY_ACCOUNT_PATHS.some(
    companyPath => normalizedPath === companyPath || normalizedPath.startsWith(`${companyPath}/`),
  );
}

export function getPagePermissionKey(path: string): string | undefined {
  const normalizedPath = normalizePath(path);
  const matchedPath = Object.keys(PAGE_PERMISSION_PATHS).find(
    pagePath => normalizedPath === pagePath || normalizedPath.startsWith(`${pagePath}/`),
  );
  return matchedPath ? PAGE_PERMISSION_PATHS[matchedPath] : undefined;
}

export function isCompanyAccountAdmin(account: CompanyAccount | null): boolean {
  return !!account && (account.is_owner || COMPANY_ADMIN_ROLES.includes(account.role));
}
