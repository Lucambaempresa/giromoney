import { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { isCompanyAccountAdmin } from '@/lib/access-control';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Users, UserPlus, Trash2, Loader2, Crown, Shield, ShieldCheck, Eye, Calculator, Info,
} from 'lucide-react';

interface Membro {
  id: string;
  empresa_user_id: string;
  membro_user_id: string | null;
  membro_email: string;
  membro_nome: string | null;
  role: 'gestor' | 'operador' | 'contador' | 'visualizador';
  status: 'pending' | 'active' | 'removed';
  invited_at: string;
  accepted_at: string | null;
  created_at?: string;
}

/* As chaves das funções mantêm-se para não partir a base de dados. Só mudam os textos. */
const ROLE_META = {
  gestor: {
    label: 'Gestor',
    desc: 'Coordena as tarefas da empresa',
    icon: ShieldCheck,
    color: 'text-primary-ink',
  },
  operador: {
    label: 'Operador',
    desc: 'Trata das tarefas e documentos do dia a dia',
    icon: Shield,
    color: 'text-blue-500',
  },
  contador: {
    label: 'Contador',
    desc: 'Acompanha a faturação e os documentos fiscais',
    icon: Calculator,
    color: 'text-primary-ink',
  },
  visualizador: {
    label: 'Visualizador',
    desc: 'Função destinada a consulta; a restrição de alterações não está aplicada',
    icon: Eye,
    color: 'text-muted-foreground',
  },
} as const;

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const data = (d?: string | null) => (d ? new Date(d).toLocaleDateString('pt-AO') : '');

export default function EmpresaMembros() {
  const { user } = useAuth();
  const { activeAccount } = useActiveAccount();
  const [membros, setMembros] = useState<Membro[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);

  // formulário
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const [role, setRole] = useState<Membro['role']>('operador');

  const empresaUserId = activeAccount?.empresa_user_id;
  const canManageMembers = isCompanyAccountAdmin(activeAccount);
  const nomeEmpresa = activeAccount?.nome || 'esta empresa';

  const load = async () => {
    if (!empresaUserId) return;
    setLoading(true);
    const { data: rows, error } = await supabase
      .from('empresa_membros')
      .select('*')
      .eq('empresa_user_id', empresaUserId)
      .neq('status', 'removed')
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Erro ao carregar membros');
    } else {
      setMembros((rows || []) as Membro[]);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [empresaUserId]);

  const invite = async () => {
    if (!user || !empresaUserId) return;

    const resolvedEmail = email.trim().toLowerCase();
    if (!EMAIL_VALIDO.test(resolvedEmail)) { toast.error('Indica um e-mail válido'); return; }

    const emailDono = (activeAccount?.email || user.email || '').toLowerCase();
    if (resolvedEmail === emailDono) { toast.error('Este e-mail é o do proprietário da empresa'); return; }
    if (membros.some(m => m.membro_email.toLowerCase() === resolvedEmail)) {
      toast.error('Esta pessoa já é membro ou tem um convite pendente');
      return;
    }

    setInviting(true);

    // Se já existir uma conta com este e-mail, a pessoa fica ativa de imediato
    const { data: found } = await supabase
      .from('profiles')
      .select('user_id, nome')
      .eq('email', resolvedEmail)
      .maybeSingle();
    const existing = found as { user_id: string; nome: string | null } | null;

    const { error } = await supabase.from('empresa_membros').insert({
      empresa_user_id: empresaUserId,
      membro_email: resolvedEmail,
      membro_nome: nome.trim() || existing?.nome || null,
      membro_user_id: existing?.user_id ?? null,
      role,
      status: existing ? 'active' : 'pending',
      accepted_at: existing ? new Date().toISOString() : null,
      invite_token: crypto.randomUUID().replace(/-/g, ''),
      created_by: user.id,
    });

    if (error) {
      toast.error('Erro: ' + error.message);
    } else {
      toast.success(
        existing
          ? 'Membro adicionado e ativado.'
          : 'Membro adicionado. Terá acesso quando se registar na Aptus com este e-mail.',
      );
      setEmail(''); setNome(''); setRole('operador');
      load();
    }
    setInviting(false);
  };

  const remove = async (m: Membro) => {
    if (!confirm(`Remover ${m.membro_nome || m.membro_email}? A pessoa perde o acesso aos dados da empresa.`)) return;
    const { error } = await supabase
      .from('empresa_membros')
      .update({ status: 'removed' })
      .eq('id', m.id);
    if (error) toast.error('Erro ao remover');
    else { toast.success('Membro removido'); load(); }
  };

  const updateRole = async (id: string, newRole: Membro['role']) => {
    const { error } = await supabase
      .from('empresa_membros')
      .update({ role: newRole })
      .eq('id', id);
    if (error) toast.error('Erro ao atualizar a função');
    else { toast.success('Função atualizada'); load(); }
  };

  return (
    <MainLayout
      title="Membros da empresa"
      description={`Convida colegas e o teu contador para trabalharem na Aptus em nome de ${nomeEmpresa}.`}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Aviso: estes dados são sensíveis */}
        <div role="note" className="space-y-3 rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
          <div className="space-y-2">
            <p><strong>Função da equipa não é perfil de utilizador da Aptus.</strong> Aqui escolhes uma função interna da empresa: gestor, operador, contador ou visualizador.</p>
            <p>Os perfis da plataforma são diferentes: administração, empresa/operador, contador, particular/comprador, financiador/banco e seguradora. São definidos no registo ou pela administração, não nesta lista.</p>
            <p>Nota: a função fica registada no membro, mas as permissões por função ainda não estão aplicadas individualmente. Não uses “Visualizador” como controlo de acesso a informação confidencial.</p>
          </div>
        </div>

        {!canManageMembers && (
          <Card className="border-warning/30 bg-warning/10">
            <CardContent className="p-4 text-sm">
              Só o proprietário ou um gestor da empresa pode gerir membros.
            </CardContent>
          </Card>
        )}

        {/* Adicionar membro */}
        {canManageMembers && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-primary-ink" aria-hidden="true" /> Adicionar membro
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="membro-email" className="text-xs">E-mail *</Label>
                  <Input
                    id="membro-email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="colega@empresa.ao"
                    className="h-10 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="membro-nome" className="text-xs">Nome (opcional)</Label>
                  <Input
                    id="membro-nome"
                    value={nome}
                    onChange={e => setNome(e.target.value)}
                    placeholder="Ex.: João Silva"
                    className="h-10 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="membro-funcao" className="text-xs">Função na empresa</Label>
                <Select value={role} onValueChange={v => setRole(v as Membro['role'])}>
                  <SelectTrigger id="membro-funcao" className="h-10 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(ROLE_META).map(([k, m]) => (
                      <SelectItem key={k} value={k}>
                        <div>
                          <p className="text-sm font-semibold">{m.label}</p>
                          <p className="text-[10px] text-muted-foreground">{m.desc}</p>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{ROLE_META[role].desc}.</p>
              </div>

              <Button onClick={invite} disabled={inviting || !email.trim()} className="w-full gap-2 font-semibold">
                {inviting
                  ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> A adicionar…</>
                  : <><UserPlus className="h-4 w-4" aria-hidden="true" /> Adicionar membro</>}
              </Button>
              <p className="text-xs text-muted-foreground">
                Não enviamos nenhum e-mail. Se a pessoa já tem conta na Aptus, fica ativa de imediato. Se não tem, o acesso
                começa quando se registar com este e-mail.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Lista */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Membros atuais</CardTitle>
            <Badge variant="secondary">{membros.length + 1} {membros.length === 0 ? 'pessoa' : 'pessoas'}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {/* Proprietário */}
            <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15">
                <Crown className="h-4 w-4 text-primary-ink" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {activeAccount?.nome || 'Tu'}
                  <Badge variant="outline" className="ml-2 text-[10px]">Proprietário</Badge>
                </p>
                <p className="truncate text-xs text-muted-foreground">{activeAccount?.email || user?.email}</p>
              </div>
            </div>

            {loading ? (
              <div className="py-8 text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" aria-label="A carregar" />
              </div>
            ) : membros.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Ainda sem membros adicionais.</p>
            ) : membros.map(m => {
              const meta = ROLE_META[m.role];
              const Icon = meta.icon;
              const desde = data(m.invited_at || m.created_at);
              return (
                <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Icon className={`h-4 w-4 ${meta.color}`} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {m.membro_nome || m.membro_email}
                      {m.status === 'pending' && <Badge variant="outline" className="ml-2 border-warning/40 text-[10px] text-warning-foreground">Pendente</Badge>}
                      {m.status === 'active' && <Badge variant="outline" className="ml-2 border-emerald-500 text-[10px] text-emerald-600">Ativo</Badge>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.membro_email}{desde ? ` · desde ${desde}` : ''}
                    </p>
                  </div>
                  {canManageMembers ? (
                    <div className="flex items-center gap-1">
                      <Select value={m.role} onValueChange={v => updateRole(m.id, v as Membro['role'])}>
                        <SelectTrigger className="h-8 w-[130px] text-xs" aria-label={`Função de ${m.membro_nome || m.membro_email}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(ROLE_META).map(([k, mm]) => (
                            <SelectItem key={k} value={k} className="text-xs">{mm.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(m)}
                        aria-label={`Remover ${m.membro_nome || m.membro_email}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">{meta.label}</Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}