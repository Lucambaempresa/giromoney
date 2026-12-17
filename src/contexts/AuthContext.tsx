import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { APP_URL } from '@/lib/app-url';
import { resolveAppRole } from '@/lib/access-control';

export type AppRole = 'admin' | 'operador' | 'contador' | 'comprador' | 'banco' | 'seguradora';

interface Profile {
  id: string;
  user_id: string;
  nome: string;
  email: string;
  avatar_url?: string;
  nif?: string;
  telefone?: string;
  tipo?: string;
  faktura_id?: string;
  approval_status?: string;
  account_type?: string;
  page_permissions?: Record<string, boolean>;
  is_blocked?: boolean;
  created_at: string;
  updated_at: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  accessSetupError: boolean;
  workspaceRole: AppRole | null;
  setWorkspaceRole: (role: AppRole | null) => void;
  loading: boolean;
  signUp: (email: string, password: string, nome: string, extra?: Record<string, unknown>) => Promise<{ error: Error | null }>;
  resendSignupConfirmation: (email: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  hasRole: (requiredRole: AppRole) => boolean;
  canAccess: (allowedRoles: AppRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [accessSetupError, setAccessSetupError] = useState(false);
  const [workspaceRole, setWorkspaceRoleState] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const authRequest = useRef(0);

  const setWorkspaceRole = (nextRole: AppRole | null) => {
    if (role === 'admin') setWorkspaceRoleState(nextRole === 'admin' ? null : nextRole);
  };

  const fetchProfile = async (userId: string, requestId: number) => {
    try {
      const [profileResult, rolesResult] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', userId).single(),
        supabase.from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
      ]);
      if (requestId !== authRequest.current) return;
      if (profileResult.error || !profileResult.data) {
        console.error(
          'Could not resolve authenticated profile:',
          profileResult.error || new Error('No profile is associated with this authenticated user.'),
        );
        setProfile(null);
        setRole(null);
        setAccessSetupError(true);
        return;
      }

      const resolvedRole = resolveAppRole(
        (rolesResult.data ?? []).map(({ role }) => role as AppRole),
        profileResult.data.account_type,
      );
      if (rolesResult.error || !resolvedRole) {
        console.error(
          'Could not resolve authenticated application role:',
          rolesResult.error || new Error('No application role is assigned to this user.'),
        );
        setProfile(profileResult.data);
        setRole(null);
        setAccessSetupError(true);
        return;
      }

      setProfile(profileResult.data);
      setRole(resolvedRole);
      setAccessSetupError(false);
    } catch (error) {
      if (requestId === authRequest.current) {
        console.error('Error in fetchProfile:', error);
        setProfile(null);
        setRole(null);
        setAccessSetupError(true);
      }
    } finally {
      if (requestId === authRequest.current) setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;
        const requestId = ++authRequest.current;
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          setLoading(true);
          setTimeout(() => {
            if (mounted && requestId === authRequest.current) void fetchProfile(session.user.id, requestId);
          }, 0);
        } else {
          setProfile(null);
          setRole(null);
          setAccessSetupError(false);
          setWorkspaceRoleState(null);
          setLoading(false);
        }

        if (event === 'SIGNED_OUT') {
          setProfile(null);
          setRole(null);
          setAccessSetupError(false);
          setWorkspaceRoleState(null);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (!mounted) return;
      if (error) {
        console.warn('Session restore error:', error.message);
      }
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        setLoading(true);
        const requestId = authRequest.current;
        void fetchProfile(session.user.id, requestId);
      } else {
        setLoading(false);
      }

    }).catch((err) => {
      if (!mounted) return;
      console.warn('Session init failed:', err);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (email: string, password: string, nome: string, extra?: Record<string, unknown>) => {
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: APP_URL,
          data: {
            nome,
            account_type: 'particular',
            ...(extra ?? {}),
          },
        },
      });


      if (error) {
        return { error };
      }

      toast.success('Conta criada! Verifique seu email para confirmar.');
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const resendSignupConfirmation = async (email: string) => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: APP_URL },
      });
      return { error };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Não foi possível solicitar o reenvio.') };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error };
      }

      toast.success('Login efetuado com sucesso!');
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
    setAccessSetupError(false);
    setWorkspaceRoleState(null);
    toast.success('Sessão terminada.');
  };

  const hasRole = (requiredRole: AppRole): boolean => {
    if (!role) return false;
    
    // Admin has access to everything
    if (role === 'admin') return true;
    
    return role === requiredRole;
  };

  const canAccess = (allowedRoles: AppRole[]): boolean => {
    if (!role) return false;

    return role === 'admin' || allowedRoles.includes(role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        role,
        accessSetupError,
        workspaceRole: role === 'admin' ? workspaceRole ?? 'admin' : role,
        setWorkspaceRole,
        loading,
        signUp,
        resendSignupConfirmation,
        signIn,
        signOut,
        hasRole,
        canAccess,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
