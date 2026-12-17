import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa } from '@/hooks/useCredito';
import { useMeuBanco, useRequisitosBanco } from '@/hooks/useBanco';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  Building2, Bell, ShieldCheck, Scale, Loader2, Save, Info, Lock, Landmark, FileText,
  CalendarClock, CheckCircle2, ArrowRight, Mail, Hash, MapPin, Briefcase, Phone,
  ExternalLink,
} from 'lucide-react';

/* Tabelas usadas por esta página. Ajusta os nomes se o teu esquema for diferente. */
const TABELAS = { preferencias: 'preferencias_utilizador', consentimentos: 'consentimentos' } as const;

const EMAIL_CONTACTO = 'geral@faktura.ao';

const AVISOS = [
  {
    key: 'saft_validado',
    label: 'Resultado da validação do SAF-T',
    desc: 'Quando um ficheiro é validado ou precisa de ser revisto.',
    icon: FileText,
  },
  {
    key: 'pedido_atualizado',
    label: 'Atualizações dos pedidos',
    desc: 'Quando um financiador responde ou o estado de um pedido muda.',
    icon: Landmark,
  },
  {
    key: 'lembrete_mensal',
    label: 'Lembrete mensal de SAF-T',
    desc: 'Um aviso para enviares o SAF-T do último mês e manteres o dossier atualizado.',
    icon: CalendarClock,
  },
] as const;

type ChaveAviso = (typeof AVISOS)[number]['key'];
type Avisos = Record<ChaveAviso, boolean>;

const AVISOS_POR_DEFEITO: Avisos = { saft_validado: true, pedido_atualizado: true, lembrete_mensal: true };

/* Diplomas relevantes para a Aptus (os mesmos da landing page) */
const BASE_LEGAL = [
  {
    ref: 'Lei n.º 22/11',
    titulo: 'Protecção de Dados Pessoais',
    texto: 'Regula o tratamento de dados pessoais. A Aptus só trata os teus dados com o teu consentimento.',
    url: 'https://lex.ao/docs/assembleia-nacional/2011/lei-n-o-22-11-de-17-de-junho/',
  },
  {
    ref: 'Decreto Presidencial n.º 71/25',
    titulo: 'Regime Jurídico das Facturas',
    texto: 'Define o SAF-T (AO) e a facturação electrónica validada pela AGT. O ficheiro de contabilidade entrega-se até 10 de Abril de cada ano.',
    url: 'https://lex.ao/docs/presidente-da-republica/2025/decreto-presidencial-n-o-71-25-de-20-de-marco/',
  },
  {
    ref: 'Lei n.º 14/21',
    titulo: 'Regime Geral das Instituições Financeiras',
    texto: 'Reserva a concessão de crédito às instituições autorizadas pelo BNA. Por isso a Aptus não concede crédito: prepara o teu dossier para o apresentares a financiadores autorizados.',
    url: 'https://lex.ao/docs/assembleia-nacional/2021/lei-n-o-14-21-de-19-de-maio/',
  },
  {
    ref: 'Decreto Presidencial n.º 89/23',
    titulo: 'Microcrédito',
    texto: 'Regula as sociedades e os operadores de microcrédito, que concedem empréstimos de baixo valor a micro e pequenos empreendedores. A actividade depende de autorização do BNA.',
    url: 'https://lex.ao/docs/presidente-da-republica/2023/decreto-presidencial-n-o-89-23-de-31-de-marco/',
  },
  {
    ref: 'Lei n.º 30/11',
    titulo: 'Lei das MPME',
    texto: 'Classifica as micro, pequenas e médias empresas. O acesso aos apoios exige as obrigações fiscais regularizadas.',
    url: 'https://lex.ao/docs/assembleia-nacional/2011/lei-n-o-30-11-de-13-de-setembro/',
  },
];

interface Consentimento {
  id: string;
  estado: string;
  created_at: string;
  revogado_em?: string | null;
  financiadores?: { nome: string; tipo: string } | null;
}

const TIPOS: Record<string, string> = {
  microcredito: 'Sociedade de microcrédito',
  banco: 'Banco',
  outro: 'Outro financiador',
};

const data = (d: string) => new Date(d).toLocaleDateString('pt-AO');

/* Lê o primeiro campo preenchido, para tolerar nomes de colunas diferentes */
const pick = (o: object | null | undefined, keys: string[]) => {
  if (!o) return '';
  const record = o as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (value) return String(value);
  }
  return '';
};

/* Definido fora do componente para os campos não perderem o foco */
function Linha({ icon: Icon, label, valor }: { icon: React.ElementType; label: string; valor: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border/60 p-4">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm font-medium break-words">{valor || '—'}</p>
      </div>
    </div>
  );
}

function ConfiguracoesFinanciador() {
  const bankQuery = useMeuBanco();
  const banco = bankQuery.data?.ativo ? bankQuery.data : null;
  const requisitosQuery = useRequisitosBanco(banco?.id);

  return (
    <MainLayout
      title="Definições da instituição"
      description="Consulta os dados institucionais e os documentos necessários configurados para a vossa instituição."
    >
      <div className="space-y-6">
        {bankQuery.isLoading ? (
          <div className="space-y-3" role="status" aria-busy="true">
            {[1, 2, 3].map(item => <div key={item} className="h-20 animate-pulse rounded-xl bg-muted" />)}
            <span className="sr-only">A carregar as definições da instituição</span>
          </div>
        ) : bankQuery.isError ? (
          <Card className="border-destructive/30">
            <CardContent className="flex flex-col items-start gap-3 p-6">
              <p className="text-sm text-muted-foreground">Não foi possível carregar os dados da instituição.</p>
              <Button variant="outline" onClick={() => void bankQuery.refetch()}>Tentar de novo</Button>
            </CardContent>
          </Card>
        ) : !banco ? (
          <Card>
            <CardContent className="space-y-3 p-6">
              <h2 className="font-semibold">A vossa conta ainda não está associada a uma instituição activa</h2>
              <p className="text-sm text-muted-foreground">Contacta a Aptus para confirmar o estado do registo institucional.</p>
              <Button asChild><a href="mailto:geral@faktura.ao?subject=Defini%C3%A7%C3%B5es%20da%20institui%C3%A7%C3%A3o">Contactar a Aptus</a></Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardContent className="space-y-4 p-6">
                <h2 className="text-base font-semibold">Identificação institucional</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Linha icon={Landmark} label="Instituição" valor={banco.nome} />
                  <Linha icon={ShieldCheck} label="Tipo" valor={banco.tipo === 'banco' ? 'Banco' : banco.tipo === 'microcredito' ? 'Sociedade de microcrédito' : 'Outro financiador'} />
                  <Linha icon={CheckCircle2} label="Estado" valor={banco.ativo ? 'Activa' : 'Inactiva'} />
                  <Linha icon={Mail} label="Contacto institucional" valor={banco.email_analista || banco.contacto_analista || ''} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div>
                  <h2 className="text-base font-semibold">Documentos necessários</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Requisitos documentais actualmente guardados pela instituição.</p>
                </div>
                {requisitosQuery.isError ? (
                  <div className="space-y-3">
                    <p className="text-sm text-destructive">Não foi possível carregar os documentos configurados.</p>
                    <Button variant="outline" size="sm" onClick={() => void requisitosQuery.refetch()}>Tentar de novo</Button>
                  </div>
                ) : requisitosQuery.isLoading ? (
                  <div className="h-16 animate-pulse rounded-lg bg-muted" role="status" aria-label="A carregar documentos necessários" />
                ) : requisitosQuery.data?.length ? requisitosQuery.data.map(requisito => (
                  <div key={requisito.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3 first:border-0 first:pt-0">
                    <div>
                      <p className="text-sm font-medium">{requisito.title}</p>
                      <p className="text-xs text-muted-foreground">{requisito.description || 'Sem instruções adicionais.'}</p>
                    </div>
                    <Badge variant="outline">{requisito.required ? 'Obrigatório' : 'Opcional'}</Badge>
                  </div>
                )) : <p className="text-sm text-muted-foreground">Ainda não há documentos necessários configurados.</p>}
                <Button asChild variant="outline"><Link to="/financiador/configuracoes">Ver critérios</Link></Button>
              </CardContent>
            </Card>

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline"><Link to="/financiador/equipa">Gestão da equipa</Link></Button>
              <Button asChild variant="outline"><Link to="/auditoria">Acessos e auditoria</Link></Button>
              <Button asChild variant="outline"><Link to="/perfil">O meu perfil</Link></Button>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}

function ConfiguracoesEmpresa() {
  const { user } = useAuth();
  const { data: empresaRaw, isLoading } = useEmpresa();
  const empresa = empresaRaw;

  const [avisos, setAvisos] = useState<Avisos>(AVISOS_POR_DEFEITO);
  const [guardados, setGuardados] = useState<Avisos>(AVISOS_POR_DEFEITO);
  const [aGuardar, setAGuardar] = useState(false);

  const [consentimentos, setConsentimentos] = useState<Consentimento[]>([]);
  const [aCarregar, setACarregar] = useState(true);
  const [aRevogar, setARevogar] = useState<string | null>(null);

  /* ── Carregar preferências e consentimentos ── */
  useEffect(() => {
    if (!user?.id) return;
    let ativo = true;
    const sb = supabase as any;

    const carregar = async () => {
      setACarregar(true);
      try {
        const { data: pref } = await sb.from(TABELAS.preferencias).select('*').eq('user_id', user.id).maybeSingle();
        if (ativo && pref) {
          const lidos: Avisos = {
            saft_validado: pref.saft_validado !== false,
            pedido_atualizado: pref.pedido_atualizado !== false,
            lembrete_mensal: pref.lembrete_mensal !== false,
          };
          setAvisos(lidos);
          setGuardados(lidos);
        }
      } catch {
        /* sem tabela ainda: usa os valores por defeito */
      }
      try {
        const { data: cons } = await sb
          .from(TABELAS.consentimentos)
          .select('*, financiadores(nome, tipo)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (ativo) setConsentimentos((cons as Consentimento[]) ?? []);
      } catch {
        if (ativo) setConsentimentos([]);
      }
      if (ativo) setACarregar(false);
    };

    carregar();
    return () => { ativo = false; };
  }, [user?.id]);

  const alterado = AVISOS.some(a => avisos[a.key] !== guardados[a.key]);
  const avisosAtivos = AVISOS.filter(a => avisos[a.key]).length;
  const consentimentosAtivos = useMemo(() => consentimentos.filter(c => c.estado === 'ativo').length, [consentimentos]);

  const guardarAvisos = async () => {
    if (!user?.id) return;
    setAGuardar(true);
    const { error } = await (supabase as any)
      .from(TABELAS.preferencias)
      .upsert({ user_id: user.id, ...avisos, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) toast.error('Erro ao guardar as preferências');
    else {
      setGuardados(avisos);
      toast.success('Preferências guardadas');
    }
    setAGuardar(false);
  };

  const revogar = async (c: Consentimento) => {
    const nome = c.financiadores?.nome || 'este financiador';
    const ok = window.confirm(
      `Retirar o consentimento a ${nome}?\n\n` +
      'Deixamos de partilhar o teu dossier com este financiador. Isto não apaga o que ele já recebeu.',
    );
    if (!ok || !user?.id) return;
    setARevogar(c.id);
    const { error } = await (supabase as any)
      .from(TABELAS.consentimentos)
      .update({ estado: 'revogado', revogado_em: new Date().toISOString() })
      .eq('id', c.id)
      .eq('user_id', user.id);
    if (error) toast.error('Erro ao retirar o consentimento');
    else {
      toast.success('Consentimento retirado');
      setConsentimentos(prev => prev.map(x => (x.id === c.id ? { ...x, estado: 'revogado', revogado_em: new Date().toISOString() } : x)));
    }
    setARevogar(null);
  };

  const pedirDados = (assunto: string) => {
    window.location.href = `mailto:${EMAIL_CONTACTO}?subject=${encodeURIComponent(assunto)}`;
  };

  const resumo = [
    { label: 'Empresa', valor: empresa ? 'Registada' : 'Por registar', icon: Building2 },
    { label: 'Partilhas ativas', valor: String(consentimentosAtivos), icon: Landmark },
    { label: 'Avisos ativos', valor: `${avisosAtivos} de ${AVISOS.length}`, icon: Bell },
  ];

  return (
    <MainLayout
      title="Configurações"
      description="A tua empresa, os teus avisos e quem pode ver o teu dossier."
      loading={isLoading}
    >
      <div className="space-y-6">
        {/* RESUMO */}
        <div className="grid gap-3 sm:grid-cols-3">
          {resumo.map(({ label, valor, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Icon className="h-5 w-5 text-primary-ink" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-display text-lg font-semibold tabular-nums">{valor}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs defaultValue="empresa" className="space-y-4">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="empresa" className="gap-1.5"><Building2 className="h-3.5 w-3.5" />Empresa</TabsTrigger>
            <TabsTrigger value="avisos" className="gap-1.5"><Bell className="h-3.5 w-3.5" />Avisos</TabsTrigger>
            <TabsTrigger value="privacidade" className="gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Privacidade</TabsTrigger>
            <TabsTrigger value="legal" className="gap-1.5"><Scale className="h-3.5 w-3.5" />Base legal</TabsTrigger>
          </TabsList>

          {/* ═══ EMPRESA ═══ */}
          <TabsContent value="empresa">
            <Card>
              <CardContent className="space-y-5 p-6">
                <div>
                  <h2 className="text-sm font-semibold">Dados da empresa</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    O NIF serve para validar os teus ficheiros SAF-T segundo as regras da AGT.
                  </p>
                </div>

                {empresa ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Linha icon={Building2} label="Nome legal" valor={pick(empresa, ['nome', 'razao_social', 'nome_empresa'])} />
                      <Linha icon={Hash} label="NIF" valor={pick(empresa, ['nif', 'nif_empresa'])} />
                      <Linha icon={MapPin} label="Endereço fiscal" valor={pick(empresa, ['endereco', 'endereco_fiscal', 'morada'])} />
                      <Linha icon={Briefcase} label="Atividade" valor={pick(empresa, ['atividade', 'setor', 'ramo'])} />
                      <Linha icon={Phone} label="Telefone" valor={pick(empresa, ['telefone', 'contacto'])} />
                      <Linha icon={Mail} label="E-mail" valor={pick(empresa, ['email', 'email_contacto'])} />
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-ink" aria-hidden="true" />
                        Se o NIF mudar, os ficheiros enviados deixam de corresponder. Fala connosco antes de o alterar.
                      </p>
                      <Button asChild variant="outline" size="sm">
                        <Link to="/empresa">Editar dados da empresa <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-6">
                    <p className="text-sm text-muted-foreground">Ainda não registaste a tua empresa.</p>
                    <Button asChild size="sm"><Link to="/empresa">Registar empresa</Link></Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ═══ AVISOS ═══ */}
          <TabsContent value="avisos">
            <Card>
              <CardContent className="space-y-5 p-6">
                <div>
                  <h2 className="text-sm font-semibold">Avisos</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">Escolhe de que avisos queres ser informado.</p>
                </div>

                <div className="space-y-2">
                  {AVISOS.map(a => {
                    const Icon = a.icon;
                    const ativo = avisos[a.key];
                    return (
                      <div key={a.key} className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-4">
                        <div className="flex items-start gap-3">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ativo ? 'bg-primary/10' : 'bg-muted'}`}>
                            <Icon className={`h-4 w-4 ${ativo ? 'text-primary-ink' : 'text-muted-foreground'}`} aria-hidden="true" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold">{a.label}</p>
                            <p className="text-xs text-muted-foreground">{a.desc}</p>
                          </div>
                        </div>
                        <Switch
                          checked={ativo}
                          aria-label={a.label}
                          onCheckedChange={v => setAvisos(prev => ({ ...prev, [a.key]: v }))}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-3">
                  {alterado && <span className="text-xs text-warning-foreground">Alterações por guardar</span>}
                  <Button onClick={guardarAvisos} disabled={!alterado || aGuardar} size="sm" className="gap-2">
                    {aGuardar ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                    Guardar
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ═══ PRIVACIDADE ═══ */}
          <TabsContent value="privacidade" className="space-y-4">
            <Card>
              <CardContent className="space-y-5 p-6">
                <div>
                  <h2 className="text-sm font-semibold">Quem pode ver o teu dossier</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Só partilhamos o teu dossier com os financiadores que tu escolhes. Podes retirar o consentimento quando quiseres.
                  </p>
                </div>

                {aCarregar ? (
                  <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary-ink" aria-label="A carregar" /></div>
                ) : consentimentos.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                    <Lock className="mx-auto mb-3 h-8 w-8 opacity-30" aria-hidden="true" />
                    Ainda não partilhaste o teu dossier com nenhum financiador.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {consentimentos.map(c => {
                      const ativo = c.estado === 'ativo';
                      return (
                        <li key={c.id} className="flex flex-col gap-3 rounded-xl border border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                              <Landmark className="h-4 w-4 text-primary-ink" aria-hidden="true" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold">{c.financiadores?.nome || 'Financiador'}</p>
                              <p className="text-xs text-muted-foreground">
                                {TIPOS[c.financiadores?.tipo ?? ''] || 'Financiador'} · partilhado em {data(c.created_at)}
                                {!ativo && c.revogado_em ? ` · retirado em ${data(c.revogado_em)}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {ativo ? (
                              <Badge className="gap-1 border-primary/30 bg-primary/10 text-primary-ink"><CheckCircle2 className="h-3 w-3" />Ativo</Badge>
                            ) : (
                              <Badge variant="outline">Retirado</Badge>
                            )}
                            {ativo && (
                              <Button variant="outline" size="sm" onClick={() => revogar(c)} disabled={aRevogar === c.id}>
                                {aRevogar === c.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Retirar consentimento'}
                              </Button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-ink" aria-hidden="true" />
                  Retirar o consentimento impede novas partilhas, mas não apaga o que o financiador já recebeu.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div>
                  <h2 className="text-sm font-semibold">Os teus dados</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Podes pedir uma cópia, a correção ou a eliminação dos teus dados, nos termos da Lei n.º 22/11.
                  </p>
                </div>
                <Separator />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => pedirDados('Pedido de cópia dos meus dados (Aptus)')}>
                    <Mail className="mr-2 h-4 w-4" aria-hidden="true" />Pedir cópia dos dados
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => pedirDados('Pedido de eliminação dos meus dados (Aptus)')}>
                    <Mail className="mr-2 h-4 w-4" aria-hidden="true" />Pedir eliminação dos dados
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">O pedido segue por e-mail para {EMAIL_CONTACTO}.</p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ═══ BASE LEGAL ═══ */}
          <TabsContent value="legal">
            <Card>
              <CardContent className="space-y-4 p-6">
                <div>
                  <h2 className="text-sm font-semibold">Base legal</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">Os diplomas por trás do SAF-T, do crédito às PME e dos teus dados.</p>
                </div>
                <div className="space-y-3">
                  {BASE_LEGAL.map(b => (
                    <div key={b.ref} className="flex flex-col gap-3 rounded-xl border border-border/60 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-[11px] font-semibold text-primary-ink">{b.ref}</p>
                        <p className="mt-1 text-sm font-semibold">{b.titulo}</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{b.texto}</p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0 self-start">
                        <a href={b.url} target="_blank" rel="noopener noreferrer">
                          Consultar diploma <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
                        </a>
                      </Button>
                    </div>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground/80">
                  Resumo informativo, sem valor de aconselhamento jurídico. A Aptus não é uma instituição financeira: preparamos o
                  teu dossier para o apresentares a financiadores autorizados. Os links abrem as publicações dos diplomas no Lex.ao.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

export default function Configuracoes() {
  const { role, workspaceRole } = useAuth();
  return (workspaceRole ?? role) === 'banco'
    ? <ConfiguracoesFinanciador />
    : <ConfiguracoesEmpresa />;
}