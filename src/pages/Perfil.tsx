import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  User, Mail, Shield, Save, Loader2, Key, Check, Circle, Lock, Eye, EyeOff, Building2,
  Settings, ArrowRight, Info,
} from 'lucide-react';
import { useAuth, type AppRole } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

/* Rotas usadas nas ligações rápidas. Ajusta se forem outras. */
const ROTA_EMPRESA = '/empresa';
const ROTA_CONFIGURACOES = '/configuracoes';

const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  operador: 'Empresa (MPME)',
  contador: 'Contabilista',
  comprador: 'Particular',
  banco: 'Financiador',
  seguradora: 'Seguradora',
};

const MIN_PASSWORD = 8;

const REGRAS_PASSWORD = [
  { id: 'tamanho', label: `Pelo menos ${MIN_PASSWORD} caracteres`, ok: (p: string) => p.length >= MIN_PASSWORD },
  { id: 'maiuscula', label: 'Uma letra maiúscula', ok: (p: string) => /[A-Z]/.test(p) },
  { id: 'numero', label: 'Um número', ok: (p: string) => /[0-9]/.test(p) },
] as const;

const iniciais = (nome?: string | null) => {
  const partes = (nome || '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'U';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
};

/* Campo de palavra-passe com botão de mostrar/ocultar.
   Definido fora da página para o campo não perder o foco enquanto se escreve. */
function CampoPassword({
  id, label, value, onChange, autoComplete, invalido,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  autoComplete: string; invalido?: boolean;
}) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visivel ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-invalid={invalido || undefined}
          className={cn('h-10 rounded-xl pr-10', invalido && 'border-destructive focus-visible:ring-destructive')}
        />
        <button
          type="button"
          onClick={() => setVisivel(v => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={visivel ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
        >
          {visivel ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default function Perfil() {
  const { profile, role, workspaceRole, setWorkspaceRole, user } = useAuth();
  const isFinancier = (workspaceRole ?? role) === 'banco';

  const [nome, setNome] = useState(profile?.nome || '');
  const [saving, setSaving] = useState(false);

  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [changing, setChanging] = useState(false);

  const nomeLimpo = nome.trim().replace(/\s+/g, ' ');
  const nomeAlterado = nomeLimpo !== (profile?.nome || '');
  const nomeValido = nomeLimpo.length >= 2;

  const regras = useMemo(() => REGRAS_PASSWORD.map(r => ({ ...r, cumprida: r.ok(nova) })), [nova]);
  const todasCumpridas = regras.every(r => r.cumprida);
  const coincidem = confirmar.length > 0 && nova === confirmar;
  const naoCoincidem = confirmar.length > 0 && nova !== confirmar;
  const podeAlterar = !!atual && todasCumpridas && coincidem && nova !== atual && !changing;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !nomeAlterado || !nomeValido) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ nome: nomeLimpo, updated_at: new Date().toISOString() })
      .eq('user_id', user.id);
    setSaving(false);
    if (error) {
      toast.error('Não foi possível guardar o perfil. Tenta novamente.');
      return;
    }
    setNome(nomeLimpo);
    toast.success('Perfil atualizado.');
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!podeAlterar || !profile?.email) return;
    setChanging(true);
    try {
      /* Confirma a palavra-passe atual antes de aceitar a nova. */
      const { error: erroAtual } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: atual,
      });
      if (erroAtual) {
        toast.error('A palavra-passe atual está incorreta.');
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: nova });
      if (error) {
        toast.error('Não foi possível alterar a palavra-passe. Tenta novamente.');
        return;
      }
      toast.success('Palavra-passe alterada.');
      setAtual('');
      setNova('');
      setConfirmar('');
    } finally {
      setChanging(false);
    }
  };

  const forca = regras.filter(r => r.cumprida).length;
  const corForca = forca <= 1 ? 'bg-destructive' : forca === 2 ? 'bg-primary/50' : 'bg-primary';

  return (
    <MainLayout
      title="O meu perfil"
      description={isFinancier
        ? 'Os teus dados de acesso e a segurança da conta da instituição.'
        : 'Os teus dados de acesso e a segurança da conta.'}
    >
      <div className="mx-auto max-w-3xl space-y-6">

        {/* Identidade */}
        <Card>
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary-ink">
                {iniciais(profile?.nome)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-xl font-semibold tracking-tight">
                {profile?.nome || 'Utilizador'}
              </h2>
              <p className="truncate text-sm text-muted-foreground">{profile?.email}</p>
              {role && (
                <Badge variant="secondary" className="mt-2 gap-1">
                  <Shield className="h-3 w-3" aria-hidden="true" />
                  {ROLE_LABELS[(workspaceRole ?? role) as AppRole] || workspaceRole || role}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
              {isFinancier ? (
                <Button asChild variant="outline" size="sm">
                  <Link to={ROTA_CONFIGURACOES}><Building2 className="mr-1.5 h-4 w-4" aria-hidden="true" />Definições da instituição</Link>
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link to={ROTA_EMPRESA}><Building2 className="mr-1.5 h-4 w-4" aria-hidden="true" />A minha empresa</Link>
                </Button>
              )}
              <Button asChild variant="ghost" size="sm">
                <Link to={ROTA_CONFIGURACOES}><Settings className="mr-1.5 h-4 w-4" aria-hidden="true" />Avisos e privacidade</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Pré-visualização (só administradores) */}
        {role === 'admin' && (
          <Card className="border-primary/25 bg-primary/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Pré-visualizar como outro tipo de utilizador</CardTitle>
              <CardDescription>
                Muda apenas os menus apresentados. A tua conta continua administradora e os dados reais não são alterados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Label htmlFor="preview-role" className="sr-only">Tipo de utilizador</Label>
              <Select
                value={workspaceRole ?? 'admin'}
                onValueChange={value => setWorkspaceRole(value === 'admin' ? null : (value as AppRole))}
              >
                <SelectTrigger id="preview-role" className="max-w-sm bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
        )}

        {/* Dados pessoais */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-primary-ink" aria-hidden="true" />Dados pessoais
            </CardTitle>
            <CardDescription>O nome aparece nos convites, nos pedidos e no registo de atividade.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="nome">Nome completo</Label>
                <Input
                  id="nome"
                  value={nome}
                  onChange={e => setNome(e.target.value)}
                  autoComplete="name"
                  maxLength={120}
                  aria-invalid={!nomeValido || undefined}
                  className="h-10 rounded-xl"
                />
                {!nomeValido && (
                  <p className="text-xs text-destructive">Escreve o teu nome (pelo menos 2 letras).</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />E-mail
                </Label>
                <Input
                  id="email"
                  value={profile?.email || ''}
                  disabled
                  className="h-10 rounded-xl bg-muted text-muted-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  O e-mail identifica a tua conta e não pode ser alterado aqui.
                </p>
              </div>

              <Button type="submit" disabled={saving || !nomeAlterado || !nomeValido} className="rounded-xl">
                {saving
                  ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />A guardar...</>
                  : <><Save className="mr-2 h-4 w-4" aria-hidden="true" />Guardar alterações</>}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Segurança */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-primary-ink" aria-hidden="true" />Segurança
            </CardTitle>
            <CardDescription>
              {isFinancier
                ? 'Protege o acesso aos dados institucionais com uma palavra-passe que não uses noutros sítios.'
                : 'Esta conta pode partilhar dossiers com financiadores. Usa uma palavra-passe que não uses noutros sítios.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <CampoPassword
                id="pw-atual" label="Palavra-passe atual" value={atual} onChange={setAtual}
                autoComplete="current-password"
              />

              <div className="space-y-3">
                <CampoPassword
                  id="pw-nova" label="Nova palavra-passe" value={nova} onChange={setNova}
                  autoComplete="new-password"
                />
                {nova.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex gap-1" aria-hidden="true">
                      {[1, 2, 3].map(i => (
                        <div
                          key={i}
                          className={cn('h-1 flex-1 rounded-full transition-colors', i <= forca ? corForca : 'bg-muted')}
                        />
                      ))}
                    </div>
                    <ul className="grid gap-1 text-xs sm:grid-cols-3" aria-label="Requisitos da palavra-passe">
                      {regras.map(r => (
                        <li
                          key={r.id}
                          className={cn('flex items-center gap-1.5', r.cumprida ? 'text-primary-ink' : 'text-muted-foreground')}
                        >
                          {r.cumprida
                            ? <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            : <Circle className="h-3.5 w-3.5" aria-hidden="true" />}
                          {r.label}
                          <span className="sr-only">{r.cumprida ? ' (cumprido)' : ' (por cumprir)'}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <CampoPassword
                  id="pw-confirmar" label="Confirmar nova palavra-passe" value={confirmar} onChange={setConfirmar}
                  autoComplete="new-password" invalido={naoCoincidem}
                />
                <p className="min-h-4 text-xs" role="status">
                  {coincidem && <span className="text-primary-ink">As palavras-passe coincidem.</span>}
                  {naoCoincidem && <span className="text-destructive">As palavras-passe não coincidem.</span>}
                  {nova && atual && nova === atual && (
                    <span className="text-destructive">A nova palavra-passe tem de ser diferente da atual.</span>
                  )}
                </p>
              </div>

              <Button type="submit" variant="outline" disabled={!podeAlterar} className="rounded-xl">
                {changing
                  ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />A alterar...</>
                  : <><Key className="mr-2 h-4 w-4" aria-hidden="true" />Alterar palavra-passe</>}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div role="note" className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
          {isFinancier ? (
            <p>
              A Aptus regista decisões e alterações de estado. A leitura individual de dossier ainda não é registada. Consulta{' '}
              <Link to="/auditoria" className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
                Acessos e auditoria <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>.
            </p>
          ) : (
            <p>
              Quem recebe o teu dossier escolhes tu, e podes retirar o consentimento quando quiseres em{' '}
              <Link to={ROTA_CONFIGURACOES} className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
                Avisos e privacidade <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>.
            </p>
          )}
        </div>
      </div>
    </MainLayout>
  );
}