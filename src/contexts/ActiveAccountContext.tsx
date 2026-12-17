import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export type CompanyRole = 'owner' | 'gestor' | 'operador' | 'contador' | 'visualizador';

export interface CompanyAccount {
  empresa_user_id: string;
  nome: string;
  email: string;
  faktura_id: string | null;
  role: CompanyRole;
  is_owner: boolean;
}

interface ActiveAccountContextType {
  companies: CompanyAccount[];
  activeAccount: CompanyAccount | null;
  loading: boolean;
  error: string | null;
  needsSelection: boolean;
  setActiveAccount: (acc: CompanyAccount) => void;
  clearActive: () => void;
  refresh: () => Promise<void>;
}

const STORAGE_KEY = 'faktura.activeAccount';
const Ctx = createContext<ActiveAccountContextType | undefined>(undefined);

export function ActiveAccountProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<CompanyAccount[]>([]);
  const [activeAccount, setActiveAccountState] = useState<CompanyAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setCompanies([]);
      setActiveAccountState(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: resultError } = await supabase.rpc('get_user_companies', { _user_id: user.id });
      if (resultError) {
        console.error('Could not load user companies:', resultError);
        setError('Não foi possível carregar as contas da empresa.');
        setCompanies([]);
        setActiveAccountState(null);
        return;
      }

      const list = (data || []) as CompanyAccount[];
      setCompanies(list);

      const stored = localStorage.getItem(STORAGE_KEY);
      let restored: CompanyAccount | null = null;
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as { empresa_user_id?: string };
          restored = list.find(c => c.empresa_user_id === parsed.empresa_user_id) || null;
        } catch {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
      if (restored) {
        setActiveAccountState(restored);
      } else if (list.length === 1) {
        setActiveAccountState(list[0]);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list[0]));
      } else {
        setActiveAccountState(null);
      }
    } catch (loadError) {
      console.error('Unexpected error loading user companies:', loadError);
      setCompanies([]);
      setActiveAccountState(null);
      setError('Ocorreu um erro ao carregar as contas da empresa.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const setActiveAccount = (acc: CompanyAccount) => {
    setActiveAccountState(acc);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(acc));
  };

  const clearActive = () => {
    setActiveAccountState(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const needsSelection = !!user && !loading && companies.length > 1 && !activeAccount;

  return (
    <Ctx.Provider value={{ companies, activeAccount, loading, error, needsSelection, setActiveAccount, clearActive, refresh: load }}>
      {children}
    </Ctx.Provider>
  );
}

export function useActiveAccount() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useActiveAccount must be used within ActiveAccountProvider');
  return ctx;
}
