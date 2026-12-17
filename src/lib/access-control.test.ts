import { describe, expect, it } from 'vitest';
import { canViewPage, isCompanyAccountAdmin, requiresCompanyAccount, resolveAppRole } from './access-control';
import type { CompanyAccount } from '@/contexts/ActiveAccountContext';

describe('page access rules', () => {
  it('isolates company, financier, and platform-admin routes', () => {
    expect(canViewPage('operador', '/banco')).toBe(false);
    expect(canViewPage('banco', '/empresa/membros')).toBe(false);
    expect(canViewPage('admin', '/financiador/pedidos/123')).toBe(false);
    expect(canViewPage('admin', '/admin/comunicacoes')).toBe(true);
    expect(canViewPage('admin', '/admin?section=financiadores')).toBe(true);
    expect(canViewPage('admin', '/dashboard')).toBe(true);
    expect(canViewPage('admin', '/saft')).toBe(false);
    expect(canViewPage('admin', '/perfil')).toBe(true);
    expect(canViewPage('contador', '/rota-inexistente')).toBe(false);
  });

  it('prioritizes the platform-admin role when an account has multiple role rows', () => {
    expect(resolveAppRole(['operador', 'admin'])).toBe('admin');
    expect(resolveAppRole(['operador', 'contador'])).toBe('operador');
    expect(resolveAppRole([])).toBeNull();
  });

  it('prefers the account type only when its matching role is already assigned', () => {
    expect(resolveAppRole(['operador', 'banco'], 'banco')).toBe('banco');
    expect(resolveAppRole(['operador'], 'banco')).toBe('operador');
    expect(resolveAppRole(['operador', 'admin'], 'banco')).toBe('admin');
  });

  it('requires an active company account for company workspace routes', () => {
    expect(requiresCompanyAccount('/empresa/membros')).toBe(true);
    expect(requiresCompanyAccount('/rede-giro')).toBe(false);
  });

  it('allows only owners and managers to administer company members', () => {
    const account = (role: CompanyAccount['role'], is_owner = false): CompanyAccount => ({
      empresa_user_id: 'company-id',
      nome: 'Empresa',
      email: 'empresa@example.com',
      faktura_id: null,
      role,
      is_owner,
    });

    expect(isCompanyAccountAdmin(account('owner', true))).toBe(true);
    expect(isCompanyAccountAdmin(account('gestor'))).toBe(true);
    expect(isCompanyAccountAdmin(account('operador'))).toBe(false);
    expect(isCompanyAccountAdmin(null)).toBe(false);
  });
});
