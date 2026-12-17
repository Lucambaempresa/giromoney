import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { RevisaoDocumentosFinanciador } from '@/components/admin/RevisaoDocumentosFinanciador';
import { toast } from 'sonner';
import {
  Users, FileText, ShieldCheck, ShieldX, Eye, CheckCircle, XCircle, Loader2, Clock,
  BarChart3, AlertTriangle, Search, Activity, RefreshCw, History, Building2, Mail, Phone,
  Hash, CalendarDays, Lock, Unlock, Key, Ban, FileCheck, Copy, ExternalLink, Globe, Info,
  AlertCircle, Upload, Send, Gauge, Landmark, ClipboardList, Banknote, BadgeCheck, ArrowRight, Store,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell,
} from 'recharts';
import { calcularScore, classeLabel } from '@/lib/credit-score';
import type { SaftMonth } from '@/lib/saft-parse';
import type { Database, Json } from '@/integrations/supabase/types';

/* ───────────── Tipos ───────────── */

interface Profile {
  id: string;
  user_id: string;
  nome: string;
  email: string;
  tipo?: string | null;
  account_type?: string;
  instituicao_nome?: string | null;
  licenca_numero?: string | null;
  nif: string | null;
  telefone: string | null;
  approval_status: string;
  id_doc_front_url: string | null;
  id_doc_back_url: string | null;
  id_doc_nif_url: string | null;
  created_at: string;
  rejection_reason: string | null;
  is_blocked?: boolean;
  cidade?: string | null;
  pais?: string | null;
  page_permissions?: Record<string, boolean>;
}

/* Tabelas do Giro. Ajusta os nomes e as colunas aqui se o teu esquema for diferente. */
const TABELAS = { uploads: 'saft_uploads', pedidos: 'pedidos_credito', financiadores: 'bancos_parceiros' } as const;

interface Upload {
  id: string;
  user_id: string;
  estado: string;
  created_at: string;
  file_name: string;
  file_path: string | null;
  nif_ficheiro?: string | null;
  total_vendas?: number;
  num_documentos?: number;
  periodo_label?: string | null;
  validacao_notas?: string | null;
  vendas_por_mes?: Json | null;
}

interface Pedido {
  id: string;
  user_id: string;
  valor_solicitado: number;
  finalidade?: string | null;
  estado: string;
  created_at: string;
}

interface Financiador {
  id: string;
  nome: string;
  email_analista?: string | null;
  logo_url?: string | null;
  tipo: string; // 'microcredito' | 'banco' | 'outro'
  licenca_bna: string | null;
  licenca_verificada: boolean;
  ativo: boolean;
  owner_user_id: string | null;
  created_at: string;
}

interface SeguradoraParceiraAdmin {
  id: string;
  owner_user_id: string;
  nome: string;
  nif: string;
  licenca_arseg: string;
  produtos: string[];
  licenca_verificada: boolean;
  ativo: boolean;
  created_at: string;
}

interface FornecedorRedeAdmin {
  id: string;
  logo_url?: string | null;
  nome_comercial: string;
  nif: string;
  categoria: string;
  descricao: string | null;
  contacto_email: string | null;
  contacto_telefone: string | null;
  estado: string;
  created_at: string;
}

type LandingPartner = Database['public']['Tables']['landing_partners']['Row'];

interface LandingCandidate {
  partner_type: LandingPartner['partner_type'];
  source_id: string;
  display_name: string;
  logo_url: string | null;
}

interface AuditEntry {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Json | null;
  new_data: Json | null;
  created_at: string;
}

/* Secções do Giro que se podem ativar ou bloquear por utilizador */
const PLATFORM_PAGES = [
  { key: 'empresa', label: 'Dados da empresa', icon: Building2, description: 'Registar e editar a empresa' },
  { key: 'saft', label: 'Enviar SAF-T', icon: Upload, description: 'Enviar e validar ficheiros SAF-T' },
  { key: 'score', label: 'Estimativa e dossier', icon: Gauge, description: 'Ver a estimativa e o dossier' },
  { key: 'documentos', label: 'Documentos', icon: ClipboardList, description: 'Preparar os documentos do pedido' },
  { key: 'credito', label: 'Partilhar com financiadores', icon: Send, description: 'Escolher financiadores e fazer pedidos' },
];

const TIPOS_FINANCIADOR: Record<string, string> = {
  microcredito: 'Sociedade de microcrédito',
  banco: 'Banco',
  outro: 'Outro financiador',
};

const CORES_CLASSE = [
  'hsl(var(--primary))',
  'hsl(var(--primary) / 0.75)',
  'hsl(var(--warning))',
  'hsl(var(--destructive) / 0.75)',
  'hsl(var(--destructive))',
  'hsl(var(--muted-foreground))',
];

/* Prazos (em dias) a partir dos quais um alerta aparece. Ajusta ao teu ritmo de trabalho. */
const PRAZOS = { aprovacaoDias: 3, saftPorReverDias: 2, semSaftDias: 14 } as const;

const ADMIN_SECTIONS = [
  'overview', 'alertas', 'users', 'saft', 'pedidos', 'financiadores',
  'seguradoras', 'landing', 'audit',
] as const;
type AdminSection = typeof ADMIN_SECTIONS[number];

interface Alerta {
  id: string;
  titulo: string;
  detalhe: string;
  grave?: boolean;
  acao: string;
  abrir: () => void;
  itens: { id: string; label: string; nota: string }[];
}

/* ───────────── Utilitários ───────────── */

const kz = (v: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(v || 0);

const data = (d: string) => new Date(d).toLocaleDateString('pt-AO');
const dataHora = (d: string) => new Date(d).toLocaleString('pt-AO');
const rotulo = (s: string) => String(s || '').replace(/_/g, ' ');

function copiar(text: string) {
  navigator.clipboard.writeText(text);
  toast.success('Copiado!');
}

function mensagemErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Erro desconhecido';
}

async function seguro<T>(
  q: PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ rows: T[]; error: string | null }> {
  try {
    const { data: rows, error } = await q;
    return error
      ? { rows: [], error: mensagemErro(error) }
      : { rows: rows ?? [], error: null };
  } catch (error) {
    return { rows: [], error: mensagemErro(error) };
  }
}

interface TooltipPersonalizadoProps {
  active?: boolean;
  payload?: { name?: string | number; value?: string | number | (string | number)[] }[];
  label?: string | number;
}

const TooltipPersonalizado = ({ active, payload, label }: TooltipPersonalizadoProps) => {
  if (active && payload?.length) {
    return (
      <div className="bg-popover border border-border rounded-xl shadow-xl p-3 min-w-[140px]">
        <p className="text-xs text-muted-foreground mb-1">{label}</p>
        {payload.map((e, i) => (
          <p key={i} className="text-sm font-semibold">{e.name}: {e.value}</p>
        ))}
      </div>
    );
  }
  return null;
};

function agregarMeses(uploads: Upload[]): SaftMonth[] {
  const map = new Map<string, SaftMonth>();
  for (const u of uploads.filter(x => x.estado === 'validado')) {
    for (const m of mesesSaft(u.vendas_por_mes)) {
      const cur = map.get(m.mes) ?? { mes: m.mes, total: 0, documentos: 0 };
      cur.total += m.total;
      cur.documentos += m.documentos;
      map.set(m.mes, cur);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.mes.localeCompare(b.mes));
}

function mesesSaft(value: Json | null | undefined): SaftMonth[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const { mes, total, documentos } = item;
    if (typeof mes !== 'string' || typeof total !== 'number' || typeof documentos !== 'number') return [];
    return [{ mes, total, documentos }];
  });
}

/* ───────────── Componente principal ───────────── */

export default function AdminDashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const activeSection: AdminSection = ADMIN_SECTIONS.includes(sectionParam as AdminSection)
    ? sectionParam as AdminSection
    : 'overview';
  const statusParam = searchParams.get('status');
  const [filterStatus, setFilterStatusState] = useState(() =>
    ['all', 'pending', 'approved', 'rejected', 'blocked'].includes(statusParam ?? '')
      ? statusParam as string
      : 'all'
  );
  useEffect(() => {
    setFilterStatusState(
      ['all', 'pending', 'approved', 'rejected', 'blocked'].includes(statusParam ?? '')
        ? statusParam as string
        : 'all'
    );
  }, [statusParam]);
  const actualizarFiltroStatus = useCallback((status: string) => {
    setFilterStatusState(status);
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (status === 'all') next.delete('status');
      else next.set('status', status);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const abrirSecaoAdmin = useCallback((section: AdminSection, status?: 'pending' | 'approved') => {
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (section === 'overview') next.delete('section');
      else next.set('section', section);
      if (status) next.set('status', status);
      else if (section !== 'users') next.delete('status');
      return next;
    });
    if (status) setFilterStatusState(status);
  }, [setSearchParams]);

  const [users, setUsers] = useState<Profile[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [financiadores, setFinanciadores] = useState<Financiador[]>([]);
  const [seguradoras, setSeguradoras] = useState<SeguradoraParceiraAdmin[]>([]);
  const [buscaLicenca, setBuscaLicenca] = useState('');
  const [rascunhosLicencas, setRascunhosLicencas] = useState<Record<string, string>>({});
  const [fornecedoresRede, setFornecedoresRede] = useState<FornecedorRedeAdmin[]>([]);
  const [landingPartners, setLandingPartners] = useState<LandingPartner[]>([]);
  const [landingLogoDrafts, setLandingLogoDrafts] = useState<Record<string, string>>({});
  const [erroConfiguracaoLanding, setErroConfiguracaoLanding] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [userPermissions, setUserPermissions] = useState<Record<string, boolean>>({});

  const [showUserDetail, setShowUserDetail] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showPermissionsDialog, setShowPermissionsDialog] = useState(false);
  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [showRedeForm, setShowRedeForm] = useState(false);
  const [openedSaft, setOpenedSaft] = useState<Record<string, boolean>>({});

  const [rejectionReason, setRejectionReason] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [redeForm, setRedeForm] = useState({ nome: '', nif: '', categoria: 'Matéria-prima', descricao: '', email: '', telefone: '' });
  const [processing, setProcessing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterUpload, setFilterUpload] = useState('all');
  const [filterPedido, setFilterPedido] = useState('all');
  const [userDetailTab, setUserDetailTab] = useState('info');

  /* ── Carregar dados ── */

  const loadData = useCallback(async () => {
    setLoading(true);
    const issues: string[] = [];
    try {
      const [
        profiles,
        ups,
        peds,
        fins,
        segs,
        rede,
        landing,
        logs,
      ] = await Promise.all([
        seguro<Profile>(supabase.from('profiles').select('*').order('created_at', { ascending: false })),
        seguro<Upload>(supabase.from('saft_uploads').select('*').order('created_at', { ascending: false })),
        seguro<Pedido>(supabase.from('pedidos_credito').select('*').order('created_at', { ascending: false })),
        seguro<Financiador>(supabase.from('bancos_parceiros').select('*').order('created_at', { ascending: false })),
        seguro<SeguradoraParceiraAdmin>(supabase.from('seguradoras_parceiras').select('*').order('created_at', { ascending: false })),
        seguro<FornecedorRedeAdmin>(supabase.from('rede_fornecedores').select('*').order('created_at', { ascending: false })),
        seguro<LandingPartner>(supabase.from('landing_partners').select('*').order('created_at', { ascending: false })),
        seguro<AuditEntry>(supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)),
      ]);

      if (profiles.error) issues.push(`Perfis: ${profiles.error}`);
      else setUsers(profiles.rows as unknown as Profile[]);

      if (ups.error) issues.push(`SAF-T: ${ups.error}`);
      else setUploads(ups.rows);

      if (peds.error) issues.push(`Pedidos: ${peds.error}`);
      else setPedidos(peds.rows);

      if (fins.error) issues.push(`Financiadores: ${fins.error}`);
      else setFinanciadores(fins.rows);

      if (segs.error) issues.push(`Seguradoras: ${segs.error}`);
      else setSeguradoras(segs.rows);

      if (rede.error) issues.push(`Rede Aptus: ${rede.error}`);
      else setFornecedoresRede(rede.rows);

      setErroConfiguracaoLanding(Boolean(landing.error));
      if (landing.error) {
        console.warn('A gestão de parceiros na landing não está disponível:', landing.error);
      } else {
        setLandingPartners(landing.rows);
      }

      if (logs.error) issues.push(`Auditoria: ${logs.error}`);
      else setAuditLogs(logs.rows);
    } catch (error) {
      console.error('Erro ao carregar dados de administração:', error);
      issues.push(`Painel: ${mensagemErro(error)}`);
    } finally {
      setLoadErrors(issues);
      if (issues.length > 0) {
        console.error('O painel administrativo carregou dados parcialmente:', issues);
        const adicionais = issues.length - 1;
        toast.error(
          `Dados incompletos — ${issues[0]}${adicionais > 0 ? ` (+${adicionais} erros; consulta a lista no painel)` : ''}`,
        );
      } else {
        setLastUpdated(new Date().toISOString());
      }
      setHasLoaded(true);
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  /* ── Dados derivados ── */

  const nomePorUser = useMemo(() => new Map(users.map(u => [u.user_id, u.nome])), [users]);
  const emailPorUser = useMemo(() => new Map(users.map(u => [u.user_id, u.email])), [users]);
  const financiadoresVisiveis = useMemo(() => {
    const query = buscaLicenca.trim().toLocaleLowerCase();
    if (!query) return financiadores;
    return financiadores.filter(f => [
      f.nome,
      f.licenca_bna,
      f.email_analista,
      f.owner_user_id ? emailPorUser.get(f.owner_user_id) : null,
    ].some(value => value?.toLocaleLowerCase().includes(query)));
  }, [buscaLicenca, emailPorUser, financiadores]);
  const contasFinanciador = useMemo(
    () => users.filter(profile =>
      ['banco', 'financiador'].includes((profile.account_type ?? '').trim().toLowerCase()) ||
      ['banco', 'financiador'].includes((profile.tipo ?? '').trim().toLowerCase())
    ),
    [users],
  );
  const contasFinanciadorVisiveis = useMemo(() => {
    const query = buscaLicenca.trim().toLocaleLowerCase();
    if (!query) return contasFinanciador;
    return contasFinanciador.filter(profile => [
      profile.nome,
      profile.email,
      profile.nif,
      profile.instituicao_nome,
      profile.licenca_numero,
    ].some(value => value?.toLocaleLowerCase().includes(query)));
  }, [buscaLicenca, contasFinanciador]);
  const seguradorasVisiveis = useMemo(() => {
    const query = buscaLicenca.trim().toLocaleLowerCase();
    if (!query) return seguradoras;
    return seguradoras.filter(s => [
      s.nome,
      s.licenca_arseg,
      emailPorUser.get(s.owner_user_id),
    ].some(value => value?.toLocaleLowerCase().includes(query)));
  }, [buscaLicenca, emailPorUser, seguradoras]);
  const candidatosLanding = useMemo<LandingCandidate[]>(() => [
    ...users
      .filter(user =>
        user.approval_status === 'approved' &&
        !user.is_blocked &&
        ['mpme', 'empresa'].includes(user.account_type ?? '')
      )
      .map(user => ({
        partner_type: 'empresa' as const,
        source_id: user.user_id,
        display_name: user.nome,
        logo_url: null,
      })),
    ...fornecedoresRede
      .filter(supplier => supplier.estado === 'verificado')
      .map(supplier => ({
        partner_type: 'fornecedor' as const,
        source_id: supplier.id,
        display_name: supplier.nome_comercial,
        logo_url: supplier.logo_url ?? null,
      })),
    ...financiadores
      .filter(financiador => financiador.ativo && financiador.licenca_verificada)
      .map(financiador => ({
        partner_type: 'financiador' as const,
        source_id: financiador.id,
        display_name: financiador.nome,
        logo_url: financiador.logo_url ?? null,
      })),
  ], [users, fornecedoresRede, financiadores]);

  const scorePorUser = useMemo(() => {
    const grupos = new Map<string, Upload[]>();
    for (const u of uploads) grupos.set(u.user_id, [...(grupos.get(u.user_id) ?? []), u]);
    const out = new Map<string, ReturnType<typeof calcularScore>>();
    grupos.forEach((lista, uid) => {
      const meses = agregarMeses(lista);
      if (meses.length > 0) out.set(uid, calcularScore(meses));
    });
    return out;
  }, [uploads]);

  const stats = useMemo(() => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const scores = Array.from(scorePorUser.values()).map(s => s.score);
    return {
      total: users.length,
      pendentes: users.filter(u => u.approval_status === 'pending').length,
      aprovados: users.filter(u => u.approval_status === 'approved').length,
      rejeitados: users.filter(u => u.approval_status === 'rejected').length,
      bloqueados: users.filter(u => u.is_blocked).length,
      recentes: users.filter(u => u.created_at >= sevenDaysAgo).length,
      uploadsValidados: uploads.filter(u => u.estado === 'validado').length,
      uploadsPorRever: uploads.filter(u => u.estado !== 'validado').length,
      comScore: scores.length,
      scoreMedio: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      totalPedidos: pedidos.length,
      volumePedido: pedidos.reduce((s, p) => s + Number(p.valor_solicitado || 0), 0),
      financiadoresAtivos: financiadores.filter(f => f.ativo).length,
      financiadoresPorVerificar: financiadores.filter(f => !f.licenca_verificada).length,
    };
  }, [users, uploads, pedidos, financiadores, scorePorUser]);

  const registosChart = useMemo(() => {
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const year = new Date().getFullYear().toString();
    return months.map((mes, i) => {
      const m = String(i + 1).padStart(2, '0');
      return { mes, registos: users.filter(u => u.created_at?.startsWith(`${year}-${m}`)).length };
    });
  }, [users]);

  const classesChart = useMemo(() => {
    const cont = new Map<string, number>();
    scorePorUser.forEach(s => cont.set(s.classe, (cont.get(s.classe) ?? 0) + 1));
    return Array.from(cont.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([classe, n]) => ({ classe: `Classe ${classe}`, empresas: n }));
  }, [scorePorUser]);

  const estadosPedido = useMemo(() => Array.from(new Set(pedidos.map(p => p.estado))), [pedidos]);

  const filteredUsers = useMemo(() => users.filter(u => {
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery
      || u.nome.toLowerCase().includes(q)
      || u.email.toLowerCase().includes(q)
      || (u.nif && u.nif.includes(searchQuery))
      || u.user_id.toLowerCase().includes(q);
    if (!matchSearch) return false;
    if (filterStatus === 'all') return true;
    if (filterStatus === 'blocked') return !!u.is_blocked;
    return u.approval_status === filterStatus;
  }), [users, searchQuery, filterStatus]);

  /* ── Alertas: filas e prazos em atraso ── */

  const alertas = useMemo<Alerta[]>(() => {
    const agora = Date.now();
    const dias = (d: string) => Math.floor((agora - new Date(d).getTime()) / 86400000);
    const lista: Alerta[] = [];

    const inconsistentes = financiadores.filter(f => f.ativo && !f.licenca_verificada);
    if (inconsistentes.length) {
      lista.push({
        id: 'fin-inconsistentes',
        titulo: 'Financiadores ativos sem licença verificada',
        detalhe: 'Desativa-os e verifica a licença do BNA antes de voltares a ativar.',
        grave: true,
        acao: 'Ver financiadores',
        abrir: () => abrirSecaoAdmin('financiadores'),
        itens: inconsistentes.map(f => ({ id: f.id, label: f.nome, nota: TIPOS_FINANCIADOR[f.tipo] || f.tipo })),
      });
    }

    const pendentes = users.filter(u => u.approval_status === 'pending' && !u.is_blocked && dias(u.created_at) >= PRAZOS.aprovacaoDias);
    if (pendentes.length) {
      lista.push({
        id: 'aprovacoes',
        titulo: 'Empresas à espera de aprovação',
        detalhe: `Pendentes há ${PRAZOS.aprovacaoDias} dias ou mais.`,
        acao: 'Ver pendentes',
        abrir: () => abrirSecaoAdmin('users', 'pending'),
        itens: pendentes.map(u => ({ id: u.id, label: u.nome, nota: `há ${dias(u.created_at)} dias` })),
      });
    }

    const porRever = uploads.filter(u => u.estado !== 'validado' && dias(u.created_at) >= PRAZOS.saftPorReverDias);
    if (porRever.length) {
      lista.push({
        id: 'saft-por-rever',
        titulo: 'SAF-T por rever',
        detalhe: `Enviados há ${PRAZOS.saftPorReverDias} dias ou mais e ainda sem validação.`,
        acao: 'Ver ficheiros',
        abrir: () => { setFilterUpload('rever'); abrirSecaoAdmin('saft'); },
        itens: porRever.map(u => ({ id: u.id, label: nomePorUser.get(u.user_id) || 'Empresa', nota: `há ${dias(u.created_at)} dias` })),
      });
    }

    const semSaft = users.filter(u =>
      u.approval_status === 'approved' && !u.is_blocked && dias(u.created_at) >= PRAZOS.semSaftDias
      && !uploads.some(x => x.user_id === u.user_id && x.estado === 'validado'));
    if (semSaft.length) {
      lista.push({
        id: 'sem-saft',
        titulo: 'Empresas aprovadas sem SAF-T validado',
        detalhe: `Registadas há ${PRAZOS.semSaftDias} dias ou mais e sem nenhum ficheiro validado.`,
        acao: 'Ver empresas',
        abrir: () => abrirSecaoAdmin('users', 'approved'),
        itens: semSaft.map(u => ({ id: u.id, label: u.nome, nota: `há ${dias(u.created_at)} dias` })),
      });
    }

    const porVerificar = financiadores.filter(f => !f.licenca_verificada);
    if (porVerificar.length) {
      lista.push({
        id: 'fin-por-verificar',
        titulo: 'Financiadores com licença por verificar',
        detalhe: 'Só ficam disponíveis para as empresas depois de a licença do BNA ser verificada.',
        acao: 'Ver financiadores',
        abrir: () => abrirSecaoAdmin('financiadores'),
        itens: porVerificar.map(f => ({ id: f.id, label: f.nome, nota: TIPOS_FINANCIADOR[f.tipo] || f.tipo })),
      });
    }

    return lista;
  }, [users, uploads, financiadores, nomePorUser, abrirSecaoAdmin]);

  const auditar = async (
    action: string,
    entityType: string,
    entityId: string | null,
    oldData: Json | null = null,
    newData: Json | null = null,
  ) => {
    if (!user?.id) {
      toast.error('A alteração foi aplicada, mas não foi possível identificar o responsável para a auditoria.');
      console.error('Admin action could not be audited because the user ID is unavailable.');
      return;
    }
    try {
      const { error } = await supabase.from('audit_logs').insert({
        user_id: user.id,
        action,
        entity_type: entityType,
        entity_id: entityId,
        old_data: oldData,
        new_data: newData,
      });
      if (error) throw error;
    } catch (error) {
      console.error('Admin action was applied but could not be written to audit_logs:', error);
      toast.error('A alteração foi aplicada, mas falhou o registo de auditoria. Actualiza o painel e comunica a ocorrência.');
    }
  };

  /* ── Ações sobre utilizadores ── */

  const permissoesDe = (u: Profile) => {
    const perms: Record<string, boolean> = {};
    PLATFORM_PAGES.forEach(p => { perms[p.key] = u.page_permissions?.[p.key] !== false; });
    return perms;
  };

  const openUserDetail = (u: Profile, tab = 'info') => {
    setSelectedUser(u);
    setUserDetailTab(tab);
    setUserPermissions(permissoesDe(u));
    setShowUserDetail(true);
  };

  const approveUser = async (u: Profile) => {
    setProcessing(true);
    const { error } = await supabase
      .from('profiles')
      .update({ approval_status: 'approved', approved_at: new Date().toISOString(), approved_by: user?.id ?? null })
      .eq('user_id', u.user_id);
    if (error) toast.error('Erro ao aprovar a empresa');
    else {
      toast.success(`${u.nome} aprovada com sucesso!`);
      await auditar('empresa_aprovada', 'profiles', u.user_id,
        { approval_status: u.approval_status },
        { approval_status: 'approved' });
      loadData();
      if (selectedUser?.user_id === u.user_id) setSelectedUser({ ...selectedUser, approval_status: 'approved' });
    }
    setProcessing(false);
  };

  const rejectUser = async () => {
    if (!selectedUser || !rejectionReason.trim()) { toast.error('Indica o motivo'); return; }
    setProcessing(true);
    const { error } = await supabase
      .from('profiles')
      .update({ approval_status: 'rejected', rejection_reason: rejectionReason, approved_at: new Date().toISOString(), approved_by: user?.id ?? null })
      .eq('user_id', selectedUser.user_id);
    if (error) toast.error('Erro ao rejeitar');
    else {
      toast.success(`${selectedUser.nome} rejeitada.`);
      await auditar('empresa_rejeitada', 'profiles', selectedUser.user_id,
        { approval_status: selectedUser.approval_status },
        { approval_status: 'rejected' });
      loadData();
      setShowRejectDialog(false);
      setSelectedUser({ ...selectedUser, approval_status: 'rejected', rejection_reason: rejectionReason });
    }
    setProcessing(false);
  };

  const reactivateUser = async (u: Profile) => {
    setProcessing(true);
    const { error } = await supabase
      .from('profiles')
      .update({ approval_status: 'pending', rejection_reason: null, approved_at: null, approved_by: null })
      .eq('user_id', u.user_id);
    if (error) toast.error('Erro ao reativar');
    else {
      toast.success(`${u.nome} voltou para revisão.`);
      await auditar('empresa_reativada', 'profiles', u.user_id,
        { approval_status: u.approval_status },
        { approval_status: 'pending' });
      loadData();
      if (selectedUser?.user_id === u.user_id) setSelectedUser({ ...selectedUser, approval_status: 'pending', rejection_reason: null });
    }
    setProcessing(false);
  };

  const toggleBlock = async (u: Profile, block: boolean) => {
    if (block && !blockReason.trim()) { toast.error('Indica o motivo do bloqueio'); return; }
    setProcessing(true);
    const { error } = await supabase
      .from('profiles')
      .update({ is_blocked: block, block_reason: block ? blockReason : null, blocked_at: block ? new Date().toISOString() : null, blocked_by: block ? user?.id ?? null : null })
      .eq('user_id', u.user_id);
    if (error) toast.error('Erro ao alterar o estado');
    else {
      toast.success(block ? `${u.nome} bloqueada.` : `${u.nome} desbloqueada.`);
      await auditar(block ? 'empresa_bloqueada' : 'empresa_desbloqueada', 'profiles', u.user_id,
        { is_blocked: Boolean(u.is_blocked) },
        { is_blocked: block });
      setShowBlockDialog(false);
      setBlockReason('');
      loadData();
      if (selectedUser?.user_id === u.user_id) setSelectedUser({ ...selectedUser, is_blocked: block });
    }
    setProcessing(false);
  };

  const savePermissions = async () => {
    if (!selectedUser) return;
    setProcessing(true);
    const { error } = await supabase
      .from('profiles')
      .update({ page_permissions: userPermissions })
      .eq('user_id', selectedUser.user_id);
    if (error) toast.error('Erro ao guardar permissões');
    else {
      toast.success('Permissões atualizadas!');
      await auditar('permissoes_atualizadas', 'profiles', selectedUser.user_id,
        selectedUser.page_permissions ?? {},
        userPermissions);
      setShowPermissionsDialog(false);
      loadData();
    }
    setProcessing(false);
  };

  /* ── Ações sobre financiadores ── */

  const atualizarFinanciador = async (f: Financiador, campos: Partial<Financiador>) => {
    if (campos.ativo && !(campos.licenca_verificada ?? f.licenca_verificada)) {
      toast.error('Verifica a licença do BNA antes de ativar o financiador');
      return;
    }
    if (campos.licenca_verificada && !f.licenca_bna?.trim()) {
      toast.error('Regista o número da licença do BNA antes de a marcar como verificada.');
      return;
    }
    if (campos.ativo && !f.owner_user_id) {
      toast.error('Associa uma conta de financiador antes de activar a instituição.');
      return;
    }
    setProcessing(true);
    const { error } = await supabase.from('bancos_parceiros').update(campos).eq('id', f.id);
    if (error) {
      toast.error(`Não foi possível actualizar o financiador: ${error.message}`);
      setProcessing(false);
      return;
    }
    const acao = campos.licenca_verificada !== undefined
      ? (campos.licenca_verificada ? 'licenca_verificada' : 'licenca_retirada')
      : (campos.ativo ? 'financiador_ativado' : 'financiador_desativado');
    await auditar(acao, 'bancos_parceiros', f.id,
      { ativo: f.ativo, licenca_verificada: f.licenca_verificada },
      {
        ativo: campos.ativo ?? f.ativo,
        licenca_verificada: campos.licenca_verificada ?? f.licenca_verificada,
      });
    toast.success(campos.licenca_verificada !== undefined
      ? (campos.licenca_verificada ? 'Licença BNA marcada como verificada.' : 'Verificação da licença BNA retirada.')
      : (campos.ativo ? 'Financiador activado.' : 'Financiador desactivado.'));
    await loadData();
    setProcessing(false);
  };

  const guardarNumeroLicenca = async (
    tipo: 'bna' | 'arseg',
    parceiro: Financiador | SeguradoraParceiraAdmin,
  ) => {
    const chave = `${tipo}:${parceiro.id}`;
    const valorActual = 'licenca_bna' in parceiro ? parceiro.licenca_bna : parceiro.licenca_arseg;
    const verificada = parceiro.licenca_verificada;
    const activa = parceiro.ativo;
    const numero = (rascunhosLicencas[chave] ?? valorActual ?? '').trim();
    if (!numero || (tipo === 'arseg' && numero === 'por_verificar')) {
      toast.error(`Indica o número da licença ${tipo === 'bna' ? 'do BNA' : 'da ARSEG'} antes de guardar.`);
      return;
    }

    setProcessing(true);
    const tabela = tipo === 'bna' ? TABELAS.financiadores : 'seguradoras_parceiras';
    const coluna = tipo === 'bna' ? 'licenca_bna' : 'licenca_arseg';
    const retirarVerificacao = numero !== valorActual && verificada;
    const { error } = tipo === 'bna'
      ? await supabase.from('bancos_parceiros').update({
        licenca_bna: numero,
        ...(retirarVerificacao ? { licenca_verificada: false, ativo: false } : {}),
      }).eq('id', parceiro.id)
      : await supabase.from('seguradoras_parceiras').update({
        licenca_arseg: numero,
        ...(retirarVerificacao ? { licenca_verificada: false, ativo: false } : {}),
      }).eq('id', parceiro.id);
    if (error) {
      toast.error(`Não foi possível guardar o número da licença: ${error.message}`);
      setProcessing(false);
      return;
    }

    await auditar(
      tipo === 'bna' ? 'licenca_bna_actualizada' : 'licenca_arseg_actualizada',
      tabela,
      parceiro.id,
      { [coluna]: valorActual, licenca_verificada: verificada, ativo: activa },
      {
        [coluna]: numero,
        licenca_verificada: retirarVerificacao ? false : verificada,
        ativo: retirarVerificacao ? false : activa,
      },
    );
    setRascunhosLicencas(current => {
      const next = { ...current };
      delete next[chave];
      return next;
    });
    toast.success(retirarVerificacao
      ? 'Número actualizado. A licença e a instituição ficaram desactivadas até nova verificação.'
      : 'Número da licença guardado.');
    await loadData();
    setProcessing(false);
  };

  const associarContaFinanciador = async (profile: Profile) => {
    if (financiadores.some(partner =>
      partner.owner_user_id === profile.user_id ||
      partner.email_analista?.trim().toLowerCase() === profile.email.trim().toLowerCase()
    )) {
      toast.error('Já existe um registo institucional para esta conta. Actualiza a lista.');
      await loadData();
      return;
    }

    setProcessing(true);
    const { error } = await supabase.from('bancos_parceiros').insert({
      nome: profile.instituicao_nome?.trim() || profile.nome,
      email_analista: profile.email,
      contacto_analista: profile.telefone,
      owner_user_id: profile.user_id,
      licenca_bna: profile.licenca_numero?.trim() || null,
    });
    if (error) {
      toast.error(`Não foi possível associar a instituição: ${error.message}`);
      setProcessing(false);
      return;
    }

    await auditar('registo_financiador_associado', 'bancos_parceiros', profile.user_id, null, {
      email: profile.email,
      nome: profile.instituicao_nome?.trim() || profile.nome,
    });
    toast.success('Instituição associada. A licença fica pendente de verificação.');
    await loadData();
    setProcessing(false);
  };

  const actualizarSeguradora = async (s: SeguradoraParceiraAdmin, campos: Partial<SeguradoraParceiraAdmin>) => {
    if (campos.licenca_verificada && (!s.licenca_arseg.trim() || s.licenca_arseg === 'por_verificar')) {
      toast.error('Confirma o número da autorização ARSEG antes de verificar a licença.');
      return;
    }
    if (campos.ativo && !(campos.licenca_verificada ?? s.licenca_verificada)) {
      toast.error('Verifica a autorização ARSEG antes de activar a seguradora.');
      return;
    }
    setProcessing(true);
    const { error } = await supabase
      .from('seguradoras_parceiras')
      .update(campos)
      .eq('id', s.id);
    if (error) {
      toast.error(`Não foi possível actualizar a seguradora: ${error.message}`);
      setProcessing(false);
      return;
    }
    await auditar(campos.licenca_verificada ? 'licenca_arseg_verificada' : 'estado_seguradora_actualizado', 'seguradoras_parceiras', s.id,
      { ativo: s.ativo, licenca_verificada: s.licenca_verificada },
      {
        ativo: campos.ativo ?? s.ativo,
        licenca_verificada: campos.licenca_verificada ?? s.licenca_verificada,
      });
    toast.success(campos.licenca_verificada !== undefined
      ? (campos.licenca_verificada ? 'Autorização ARSEG marcada como verificada.' : 'Verificação da autorização ARSEG retirada.')
      : (campos.ativo ? 'Seguradora activada.' : 'Seguradora desactivada.'));
    await loadData();
    setProcessing(false);
  };

  const adicionarFornecedorRede = async () => {
    if (redeForm.nome.trim().length < 2 || !redeForm.categoria.trim()) {
      toast.error('Indica o nome da empresa e a actividade.');
      return;
    }
    if (!/^\d{9,14}$/.test(redeForm.nif.replace(/\D/g, ''))) {
      toast.error('O NIF deve ter entre 9 e 14 dígitos.');
      return;
    }
    if (!redeForm.email.trim() && !redeForm.telefone.trim()) {
      toast.error('Indica pelo menos um contacto público.');
      return;
    }
    if (!user) {
      toast.error('A sessão expirou. Inicia sessão novamente.');
      return;
    }
    setProcessing(true);
    const { data: created, error } = await supabase.from('rede_fornecedores').insert({
      fornecedor_user_id: null,
      autor_user_id: user.id,
      nome_comercial: redeForm.nome.trim(),
      nif: redeForm.nif.replace(/\D/g, ''),
      categoria: redeForm.categoria.trim(),
      descricao: redeForm.descricao.trim() || null,
      contacto_email: redeForm.email.trim() || null,
      contacto_telefone: redeForm.telefone.trim() || null,
      estado: 'por_verificar',
    }).select('id').single();
    setProcessing(false);
    if (error) {
      toast.error(`Não foi possível registar a empresa: ${error.message}`);
      return;
    }
    toast.success('Empresa adicionada à fila de verificação.');
    await auditar('fornecedor_rede_adicionado', 'rede_fornecedores', created.id,
      null,
      { estado: 'por_verificar', categoria: redeForm.categoria.trim() });
    setRedeForm({ nome: '', nif: '', categoria: 'Matéria-prima', descricao: '', email: '', telefone: '' });
    setShowRedeForm(false);
    loadData();
  };

  const actualizarFornecedorRede = async (fornecedor: FornecedorRedeAdmin, estado: string) => {
    const { error } = await supabase
      .from('rede_fornecedores')
      .update({ estado })
      .eq('id', fornecedor.id);
    if (error) {
      toast.error(`Não foi possível actualizar a empresa: ${error.message}`);
      return;
    }
    await auditar(`fornecedor_rede_${estado}`, 'rede_fornecedores', fornecedor.id,
      { estado: fornecedor.estado },
      { estado });
    toast.success(estado === 'verificado' ? 'Empresa verificada e publicada na Rede Aptus.' : 'Estado da empresa actualizado.');
    loadData();
  };

  const gerirDestaqueLanding = async (candidato: LandingCandidate, publicar: boolean) => {
    const chave = `${candidato.partner_type}:${candidato.source_id}`;
    if (!user?.id) {
      toast.error('Não foi possível identificar a conta de administração.');
      return;
    }

    const logoUrl = (landingLogoDrafts[chave] ??
      landingPartners.find(parceiro => parceiro.partner_type === candidato.partner_type && parceiro.source_id === candidato.source_id)?.logo_url ??
      candidato.logo_url ?? '').trim();
    if (publicar) {
      try {
        if (new URL(logoUrl).protocol !== 'https:') throw new Error('Logo URL must use HTTPS');
      } catch {
        toast.error(`Indica um endereço HTTPS válido para a logo de ${candidato.display_name}.`);
        return;
      }
    }

    setProcessing(true);
    const existente = landingPartners.find(
      parceiro => parceiro.partner_type === candidato.partner_type && parceiro.source_id === candidato.source_id,
    );
    const result = publicar
      ? await supabase.from('landing_partners').upsert({
        partner_type: candidato.partner_type,
        source_id: candidato.source_id,
        display_name: candidato.display_name,
        logo_url: logoUrl,
        published: true,
        created_by: user.id,
      }, { onConflict: 'partner_type,source_id' })
      : await supabase.from('landing_partners').delete().eq('partner_type', candidato.partner_type).eq('source_id', candidato.source_id);
    setProcessing(false);

    if (result.error) {
      toast.error(publicar
        ? 'Não foi possível mostrar este parceiro na landing. Confirma o endereço da logo e o estado de aprovação.'
        : 'Não foi possível remover este parceiro da landing.');
      console.error('Could not update landing partner visibility', result.error);
      return;
    }

    await auditar(publicar ? 'parceiro_publicado_landing' : 'parceiro_removido_landing', 'landing_partners', candidato.source_id,
      { published: Boolean(existente?.published) },
      { published: publicar });
    toast.success(publicar ? 'Parceiro publicado na landing.' : 'Parceiro removido da landing.');
    await loadData();
  };

  const abrirSaftOriginal = async (upload: Upload) => {
    if (!upload.file_path) {
      toast.error('Este registo não tem o XML original associado.');
      return;
    }
    const { data, error } = await supabase.storage.from('saft').createSignedUrl(upload.file_path, 300, {
      download: upload.file_name,
    });
    if (error || !data) {
      toast.error('Não foi possível abrir o XML SAF-T.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    setOpenedSaft(current => ({ ...current, [upload.id]: true }));
  };

  const reverSaft = async (upload: Upload, estado: 'revisao_manual' | 'rejeitado') => {
    if (!upload.file_path) {
      toast.error('Não podes rever este SAF-T sem o XML original.');
      return;
    }
    if (!openedSaft[upload.id]) {
      toast.error('Abre o XML original antes de registar a revisão.');
      return;
    }
    setProcessing(true);
    const { error } = await supabase
      .from('saft_uploads')
      .update({
        estado,
        validacao_notas: estado === 'revisao_manual'
          ? 'Revisão manual do XML original pela administração.'
          : 'Rejeitado na revisão manual do XML original.',
      })
      .eq('id', upload.id);
    setProcessing(false);
    if (error) {
      toast.error(`Não foi possível actualizar o estado do SAF-T: ${error.message}`);
      return;
    }
    await auditar(estado === 'revisao_manual' ? 'saft_revisado_manualmente' : 'saft_rejeitado_manualmente', 'saft_uploads', upload.id,
      { estado: upload.estado },
      { estado });
    toast.success(estado === 'revisao_manual' ? 'Revisão manual registada. O SAF-T continua sem validação fiscal.' : 'SAF-T rejeitado.');
    loadData();
  };

  /* ── Badges ── */

  const statusBadge = (status: string, blocked?: boolean) => {
    if (blocked) return <Badge className="bg-gray-500/15 text-gray-600 border-gray-500/30 gap-1"><Ban className="w-3 h-3" />Bloqueada</Badge>;
    switch (status) {
      case 'approved': return <Badge className="bg-primary/15 text-primary-ink border-primary/30 gap-1"><CheckCircle className="w-3 h-3" />Aprovada</Badge>;
      case 'rejected': return <Badge variant="destructive" className="gap-1"><XCircle className="w-3 h-3" />Rejeitada</Badge>;
      default: return <Badge variant="outline" className="border-warning/40 text-warning-foreground gap-1"><Clock className="w-3 h-3" />Pendente</Badge>;
    }
  };

  const uploadBadge = (estado: string) =>
    estado === 'validado'
      ? <Badge className="bg-primary/15 text-primary-ink text-[10px]">Validado</Badge>
      : <Badge variant="outline" className="border-warning/40 text-warning-foreground text-[10px] capitalize">{rotulo(estado) || 'Por rever'}</Badge>;

  const scoreBadge = (uid: string) => {
    const s = scorePorUser.get(uid);
    return s ? <Badge variant="secondary" className="text-[10px] tabular-nums">Estimativa {s.score} · {s.classe}</Badge> : null;
  };

  /* ── Lista de permissões (usada no separador e no diálogo) ── */

  const listaPermissoes = (
    <div className="space-y-2">
      {PLATFORM_PAGES.map(page => {
        const Icon = page.icon;
        const enabled = userPermissions[page.key] !== false;
        return (
          <div key={page.key} className="flex items-center justify-between p-3 rounded-xl border border-border/50">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${enabled ? 'bg-primary/10' : 'bg-muted'}`}>
                <Icon className={`w-4 h-4 ${enabled ? 'text-primary-ink' : 'text-muted-foreground'}`} />
              </div>
              <div>
                <p className="text-sm font-semibold">{page.label}</p>
                <p className="text-xs text-muted-foreground">{page.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${enabled ? 'text-primary-ink' : 'text-muted-foreground'}`}>
                {enabled ? 'Permitido' : 'Bloqueado'}
              </span>
              <Switch
                checked={enabled}
                aria-label={page.label}
                onCheckedChange={val => setUserPermissions(prev => ({ ...prev, [page.key]: val }))}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  /* ───────────── Render ───────────── */

  if (loading && !hasLoaded) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-72">
          <Loader2 className="w-8 h-8 animate-spin text-primary-ink" />
        </div>
      </MainLayout>
    );
  }

  const uploadsDoUser = selectedUser ? uploads.filter(u => u.user_id === selectedUser.user_id) : [];
  const pedidosDoUser = selectedUser ? pedidos.filter(p => p.user_id === selectedUser.user_id) : [];
  const scoreDoUser = selectedUser ? scorePorUser.get(selectedUser.user_id) : undefined;

  const kpis = [
    { label: 'Empresas registadas', value: stats.total, icon: Users, cor: 'text-primary-ink', bg: 'bg-primary/10' },
    { label: 'Aprovações pendentes', value: stats.pendentes, icon: Clock, cor: 'text-warning-foreground', bg: 'bg-warning/15' },
    { label: 'SAF-T validados', value: stats.uploadsValidados, icon: FileCheck, cor: 'text-primary-ink', bg: 'bg-primary/10' },
    { label: 'Estimativa média', value: stats.comScore ? stats.scoreMedio : '—', icon: Gauge, cor: 'text-primary-ink', bg: 'bg-primary/10' },
  ];

  return (
    <MainLayout>
      {/* CABEÇALHO */}
      <div className="mb-6 rounded-2xl border border-border bg-muted/40 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/25">
              <ShieldCheck className="w-7 h-7 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">Administração da Aptus</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Empresas, ficheiros SAF-T, estimativas, pedidos e financiadores autorizados
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {loading ? 'A actualizar dados…' : lastUpdated ? `Último carregamento completo: ${dataHora(lastUpdated)}` : 'Ainda sem actualização completa'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading} className="gap-2">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />{loading ? 'A actualizar' : 'Actualizar'}
            </Button>
          </div>
        </div>
      </div>

      {loadErrors.length > 0 && (
        <div role="alert" className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="min-w-0">
              <p className="font-medium text-destructive">Dados parciais — alguns totais podem estar incompletos.</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                {loadErrors.map(issue => <li key={issue}>{issue}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      <Tabs value={activeSection} onValueChange={value => {
        if (ADMIN_SECTIONS.includes(value as AdminSection)) abrirSecaoAdmin(value as AdminSection);
      }} className="space-y-6">
        <TabsList className="w-full sm:w-auto flex-wrap h-auto">
          <TabsTrigger value="overview" className="gap-1.5"><BarChart3 className="w-3.5 h-3.5" />Visão geral</TabsTrigger>
          <TabsTrigger value="alertas" className="gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />Alertas
            {alertas.length > 0 && (
              <span className="ml-1 w-5 h-5 rounded-full bg-warning text-warning-foreground text-[10px] flex items-center justify-center font-semibold">{alertas.length}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="users" className="gap-1.5">
            <Users className="w-3.5 h-3.5" />Empresas
            {stats.pendentes > 0 && (
              <span className="ml-1 w-5 h-5 rounded-full bg-warning text-warning-foreground text-[10px] flex items-center justify-center font-semibold">{stats.pendentes}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="saft" className="gap-1.5">
            <FileText className="w-3.5 h-3.5" />SAF-T
            {stats.uploadsPorRever > 0 && (
              <span className="ml-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center font-semibold">{stats.uploadsPorRever}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="pedidos" className="gap-1.5"><Send className="w-3.5 h-3.5" />Pedidos</TabsTrigger>
          <TabsTrigger value="financiadores" className="gap-1.5">
            <Landmark className="w-3.5 h-3.5" />Financiadores
            {stats.financiadoresPorVerificar > 0 && (
              <span className="ml-1 w-5 h-5 rounded-full bg-warning text-warning-foreground text-[10px] flex items-center justify-center font-semibold">{stats.financiadoresPorVerificar}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="seguradoras" className="gap-1.5"><ShieldCheck className="w-3.5 h-3.5" />Seguradoras</TabsTrigger>
          <TabsTrigger value="landing" className="gap-1.5"><Globe className="w-3.5 h-3.5" />Landing</TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5"><History className="w-3.5 h-3.5" />Auditoria</TabsTrigger>
        </TabsList>

        {/* ═══ VISÃO GERAL ═══ */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map(({ label, value, icon: Icon, cor, bg }) => (
              <Card key={label} className="border-border/50">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground font-medium">{label}</p>
                      <p className="font-display text-2xl font-semibold mt-1 tabular-nums">{value}</p>
                    </div>
                    <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center ${cor}`}><Icon className="w-5 h-5" /></div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Aprovadas', value: stats.aprovados, icon: BadgeCheck, cor: 'text-primary-ink' },
              { label: 'Rejeitadas', value: stats.rejeitados, icon: XCircle, cor: 'text-destructive' },
              { label: 'Pedidos feitos', value: stats.totalPedidos, icon: Send, cor: 'text-primary-ink' },
              { label: 'Volume pedido', value: kz(stats.volumePedido), icon: Banknote, cor: 'text-primary-ink' },
            ].map(({ label, value, icon: Icon, cor }) => (
              <Card key={label} className="border-border/50">
                <CardContent className="p-4 flex items-center gap-3">
                  <Icon className={`w-5 h-5 ${cor}`} />
                  <div>
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="font-semibold tabular-nums">{value}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="lg:col-span-2 border-border/50">
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-sm font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-primary-ink" />Registos de empresas por mês</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <div role="img" aria-label="Gráfico de registos de empresas por mês">
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart data={registosChart}>
                      <defs>
                        <linearGradient id="regFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip content={<TooltipPersonalizado />} />
                      <Area type="monotone" dataKey="registos" name="Registos" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="url(#regFill)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/50">
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-sm font-semibold flex items-center gap-2"><Gauge className="w-4 h-4 text-primary-ink" />Empresas por classe de estimativa</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                {classesChart.length > 0 ? (
                  <div role="img" aria-label="Gráfico de empresas por classe de estimativa">
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={classesChart}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                        <XAxis dataKey="classe" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip content={<TooltipPersonalizado />} />
                        <Bar dataKey="empresas" name="Empresas" radius={[6, 6, 0, 0]}>
                          {classesChart.map((_, i) => <Cell key={i} fill={CORES_CLASSE[i % CORES_CLASSE.length]} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-[240px] text-sm text-muted-foreground">Ainda sem estimativas calculadas</div>
                )}
              </CardContent>
            </Card>
          </div>

          <div role="note" className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <p>
              As estimativas são calculadas a partir dos SAF-T validados. Medem consistência e conformidade, não preveem
              incumprimento e não substituem a análise do financiador.
            </p>
          </div>

          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2"><CalendarDays className="w-4 h-4 text-primary-ink" />Registos recentes (7 dias)</CardTitle>
                <Badge variant="secondary">{stats.recentes} novos</Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {users.filter(u => u.created_at >= new Date(Date.now() - 7 * 86400000).toISOString()).slice(0, 8).map(u => (
                <button
                  key={u.id}
                  type="button"
                  className="w-full flex items-center justify-between p-3 rounded-lg border border-border/40 hover:bg-muted/30 transition-all text-left"
                  onClick={() => openUserDetail(u)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-xs font-semibold text-primary-ink">{u.nome.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{u.nome}</p>
                      <p className="text-[11px] text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  {statusBadge(u.approval_status, u.is_blocked)}
                </button>
              ))}
              {stats.recentes === 0 && <p className="text-center text-sm text-muted-foreground py-6">Nenhum registo nos últimos 7 dias</p>}
            </CardContent>
          </Card>

          <RevisaoDocumentosFinanciador />
        </TabsContent>

        <TabsContent value="alertas" className="space-y-4">
          <div role="note" className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <p>
              Os alertas mostram filas e prazos em atraso. Não indicam fraude nem incumprimento. A análise de partes
              relacionadas e de vendas circulares ainda não existe.
            </p>
          </div>

          {alertas.length === 0 ? (
            <Card className="border-border/50">
              <CardContent className="flex flex-col items-center py-14 text-center">
                <CheckCircle className="mb-3 h-10 w-10 text-primary-ink" aria-hidden="true" />
                <p className="font-medium">Sem alertas</p>
                <p className="mt-1 text-sm text-muted-foreground">Não há filas nem prazos em atraso.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {alertas.map(a => (
                <Card key={a.id} className={`border-border/50 ${a.grave ? 'border-destructive/40' : ''}`}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <AlertTriangle
                          className={`mt-0.5 h-5 w-5 shrink-0 ${a.grave ? 'text-destructive' : 'text-warning-foreground'}`}
                          aria-hidden="true"
                        />
                        <div>
                          <h2 className="font-display text-base font-semibold">{a.titulo}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">{a.detalhe}</p>
                        </div>
                      </div>
                      <Badge variant={a.grave ? 'destructive' : 'secondary'} className="tabular-nums">{a.itens.length}</Badge>
                    </div>
                    <ul className="space-y-1 text-sm">
                      {a.itens.slice(0, 4).map(i => (
                        <li key={i.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5">
                          <span className="truncate">{i.label}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{i.nota}</span>
                        </li>
                      ))}
                      {a.itens.length > 4 && (
                        <li className="px-3 text-xs text-muted-foreground">e mais {a.itens.length - 4}</li>
                      )}
                    </ul>
                    <Button variant="outline" size="sm" onClick={a.abrir} className="gap-1">
                      {a.acao} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ═══ EMPRESAS ═══ */}
        <TabsContent value="users" className="space-y-4">
          <Card className="border-border/50">
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <CardTitle className="font-display text-lg font-semibold flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary-ink" />Gestão de empresas
                </CardTitle>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Nome, e-mail, NIF ou ID..."
                    aria-label="Pesquisar empresas"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-9 w-full sm:w-80"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs value={filterStatus} onValueChange={actualizarFiltroStatus}>
                <TabsList className="mb-4 flex-wrap h-auto gap-1">
                  <TabsTrigger value="all">Todas ({users.length})</TabsTrigger>
                  <TabsTrigger value="pending" className="gap-1"><Clock className="w-3.5 h-3.5" />Pendentes ({stats.pendentes})</TabsTrigger>
                  <TabsTrigger value="approved">Aprovadas</TabsTrigger>
                  <TabsTrigger value="rejected">Rejeitadas</TabsTrigger>
                  <TabsTrigger value="blocked"><Ban className="w-3.5 h-3.5 mr-1" />Bloqueadas</TabsTrigger>
                </TabsList>

                <div className="space-y-2">
                  {filteredUsers.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p className="font-medium">Nenhuma empresa encontrada</p>
                    </div>
                  ) : filteredUsers.map(u => (
                    <div key={u.id} className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl border border-border/50 hover:border-primary/25 hover:bg-muted/30 transition-all">
                      <button type="button" className="flex items-center gap-4 min-w-0 flex-1 text-left" onClick={() => openUserDetail(u)}>
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${u.is_blocked ? 'bg-muted' : 'bg-primary/10'}`}>
                          {u.is_blocked ? <Ban className="w-4 h-4 text-muted-foreground" /> : <span className="text-sm font-semibold text-primary-ink">{u.nome.charAt(0).toUpperCase()}</span>}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{u.nome}</p>
                          <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {u.nif && <span className="text-[10px] text-muted-foreground flex items-center gap-1"><Hash className="w-3 h-3" />NIF: {u.nif}</span>}
                            <span className="text-[10px] text-muted-foreground">{data(u.created_at)}</span>
                            <span className="text-[10px] text-muted-foreground">{uploads.filter(x => x.user_id === u.user_id).length} SAF-T</span>
                            {scoreBadge(u.user_id)}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 flex-wrap lg:justify-end">
                        {statusBadge(u.approval_status, u.is_blocked)}
                        <Button variant="outline" size="sm" onClick={() => openUserDetail(u)} className="gap-1"><Eye className="w-3.5 h-3.5" />Ver</Button>
                        {(u.id_doc_front_url || u.id_doc_back_url || u.id_doc_nif_url) && (
                          <Button variant="outline" size="sm" onClick={() => openUserDetail(u, 'docs')} className="gap-1"><FileCheck className="w-3.5 h-3.5" />Docs</Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1"
                          onClick={() => { setSelectedUser(u); setUserPermissions(permissoesDe(u)); setShowPermissionsDialog(true); }}
                        >
                          <Key className="w-3.5 h-3.5" />Perm.
                        </Button>
                        {u.approval_status === 'pending' && (
                          <>
                            <Button size="sm" onClick={() => approveUser(u)} disabled={processing} className="gap-1">
                              <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />Aprovar
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => { setSelectedUser(u); setRejectionReason(''); setShowRejectDialog(true); }} disabled={processing} className="gap-1">
                              <XCircle className="w-3.5 h-3.5" />Rejeitar
                            </Button>
                          </>
                        )}
                        {u.approval_status === 'rejected' && (
                          <Button size="sm" variant="outline" onClick={() => reactivateUser(u)} disabled={processing} className="gap-1">
                            <RefreshCw className="w-3.5 h-3.5" />Reativar
                          </Button>
                        )}
                        {u.is_blocked ? (
                          <Button size="sm" variant="outline" onClick={() => toggleBlock(u, false)} disabled={processing} className="gap-1">
                            <Unlock className="w-3.5 h-3.5" />Desbloquear
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => { setSelectedUser(u); setBlockReason(''); setShowBlockDialog(true); }} disabled={processing} className="gap-1 border-destructive/30 text-destructive hover:bg-destructive/10">
                            <Lock className="w-3.5 h-3.5" />Bloquear
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Tabs>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ SAF-T ═══ */}
        <TabsContent value="saft" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: 'Ficheiros enviados', value: uploads.length, icon: FileText },
              { label: 'Validados', value: stats.uploadsValidados, icon: CheckCircle },
              { label: 'Por rever', value: stats.uploadsPorRever, icon: AlertCircle },
            ].map(({ label, value, icon: Icon }) => (
              <Card key={label} className="border-border/50">
                <CardContent className="p-4 flex items-center gap-3">
                  <Icon className="w-5 h-5 text-primary-ink" />
                  <div><p className="text-xs text-muted-foreground">{label}</p><p className="font-display text-xl font-semibold tabular-nums">{value}</p></div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2"><FileText className="w-4 h-4 text-primary-ink" />Ficheiros SAF-T</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="flex gap-2 flex-wrap">
                {[['all', 'Todos'], ['validado', 'Validados'], ['rever', 'Por rever']].map(([k, l]) => (
                  <Button key={k} size="sm" variant={filterUpload === k ? 'default' : 'outline'} onClick={() => setFilterUpload(k)}>{l}</Button>
                ))}
              </div>
              {(() => {
                const lista = uploads.filter(u => filterUpload === 'all' || (filterUpload === 'validado' ? u.estado === 'validado' : u.estado !== 'validado'));
                if (lista.length === 0) return (
                  <div className="text-center py-12 text-muted-foreground"><FileText className="w-10 h-10 mx-auto mb-3 opacity-30" /><p>Nenhum ficheiro encontrado</p></div>
                );
                return (
                  <div className="space-y-2">
                    {lista.slice(0, 100).map(u => (
                      <div key={u.id} className="flex items-center justify-between p-3 rounded-lg border border-border/40 hover:bg-muted/20 transition-all">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><FileText className="w-4 h-4 text-primary-ink" /></div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{nomePorUser.get(u.user_id) || 'Empresa'}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {u.file_name} ·                               {mesesSaft(u.vendas_por_mes).length} meses · {dataHora(u.created_at)}
                            </p>
                            {u.validacao_notas && <p className="text-[11px] text-muted-foreground">{u.validacao_notas}</p>}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {uploadBadge(u.estado)}
                          {u.estado === 'revisao_manual' && <Badge variant="outline">Revisto manualmente · não validado</Badge>}
                          {u.file_path && <Button size="sm" variant="outline" onClick={() => abrirSaftOriginal(u)}><Eye className="mr-1 h-3.5 w-3.5" />Abrir XML</Button>}
                          {u.estado !== 'revisao_manual' && u.estado !== 'rejeitado' && <>
                            <Button size="sm" onClick={() => reverSaft(u, 'revisao_manual')} disabled={processing || !openedSaft[u.id]}>Marcar revisto</Button>
                            <Button size="sm" variant="destructive" onClick={() => reverSaft(u, 'rejeitado')} disabled={processing || !openedSaft[u.id]}>Rejeitar</Button>
                          </>}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ PEDIDOS ═══ */}
        <TabsContent value="pedidos" className="space-y-4">
          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2"><Send className="w-4 h-4 text-primary-ink" />Pedidos de crédito</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" variant={filterPedido === 'all' ? 'default' : 'outline'} onClick={() => setFilterPedido('all')}>Todos ({pedidos.length})</Button>
                {estadosPedido.map(e => (
                  <Button key={e} size="sm" variant={filterPedido === e ? 'default' : 'outline'} onClick={() => setFilterPedido(e)} className="capitalize">{rotulo(e)}</Button>
                ))}
              </div>
              {(() => {
                const lista = pedidos.filter(p => filterPedido === 'all' || p.estado === filterPedido);
                if (lista.length === 0) return (
                  <div className="text-center py-12 text-muted-foreground"><Send className="w-10 h-10 mx-auto mb-3 opacity-30" /><p>Nenhum pedido encontrado</p></div>
                );
                return (
                  <div className="space-y-2">
                    {lista.slice(0, 100).map(p => (
                      <div key={p.id} className="flex items-center justify-between p-3 rounded-lg border border-border/40 hover:bg-muted/20 transition-all">
                        <div>
                          <p className="text-sm font-semibold">{nomePorUser.get(p.user_id) || 'Empresa'}</p>
                          <p className="text-xs text-muted-foreground">{p.finalidade || 'Capital de giro'} · {dataHora(p.created_at)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant="secondary" className="capitalize text-[10px]">{rotulo(p.estado)}</Badge>
                          <p className="text-sm font-semibold tabular-nums">{kz(Number(p.valor_solicitado))}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ FINANCIADORES ═══ */}
        <TabsContent value="financiadores" className="space-y-4">
          <div role="note" className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Só ativa financiadores com autorização do BNA. Confirma a licença junto do BNA e marca-a como verificada antes
              de o financiador ficar disponível para as empresas.
            </p>
          </div>

          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Users className="h-4 w-4 text-primary-ink" />
                Contas de financiadores ({contasFinanciadorVisiveis.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              {contasFinanciador.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Não foram encontradas contas de financiador nos perfis carregados.
                </p>
              ) : contasFinanciadorVisiveis.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma conta corresponde a “{buscaLicenca}”.
                </p>
              ) : contasFinanciadorVisiveis.map(profile => {
                const parceiro = financiadores.find(item =>
                  item.owner_user_id === profile.user_id ||
                  item.email_analista?.trim().toLowerCase() === profile.email.trim().toLowerCase()
                );
                return (
                  <div key={profile.user_id} className="flex flex-col gap-3 rounded-xl border border-border/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{profile.instituicao_nome || profile.nome}</p>
                      <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Licença indicada no perfil: {profile.licenca_numero?.trim() || 'Não indicada'}
                      </p>
                    </div>
                    {parceiro ? (
                      <Badge variant={parceiro.licenca_verificada ? 'default' : 'outline'}>
                        {parceiro.licenca_verificada ? 'Licença verificada — gerir abaixo' : 'Registo associado — gerir licença abaixo'}
                      </Badge>
                    ) : (
                      <div className="flex flex-col items-start gap-2 sm:items-end">
                        <Badge variant="outline">Sem registo institucional</Badge>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => associarContaFinanciador(profile)}
                          disabled={processing}
                        >
                          Associar instituição para rever licença
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-primary-ink" />Financiadores ({financiadoresVisiveis.length})
                </CardTitle>
                <div className="relative w-full sm:max-w-sm">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={buscaLicenca}
                    onChange={event => setBuscaLicenca(event.target.value)}
                    placeholder="Pesquisar nome, email ou licença"
                    aria-label="Pesquisar financiadores por nome, email ou licença"
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {financiadores.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Landmark className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Ainda não há financiadores</p>
                  <p className="text-xs mt-1">As instituições aparecem depois de o responsável criar uma conta de financiador.</p>
                </div>
              ) : financiadoresVisiveis.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Nenhum financiador corresponde a “{buscaLicenca}”.
                </div>
              ) : (
                <div className="space-y-2">
                  {financiadoresVisiveis.map(f => (
                    <div key={f.id} className="flex flex-col gap-4 rounded-xl border border-border/50 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                          {f.tipo === 'banco' ? <Landmark className="w-5 h-5 text-primary-ink" /> : <Building2 className="w-5 h-5 text-primary-ink" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{f.nome}</p>
                          <p className="text-xs text-muted-foreground">
                            {TIPOS_FINANCIADOR[f.tipo] || f.tipo}{f.licenca_bna ? ` · Licença BNA: ${f.licenca_bna}` : ' · Sem nº de licença'}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {f.owner_user_id ? `Conta: ${nomePorUser.get(f.owner_user_id) || 'responsável associado'} · ${emailPorUser.get(f.owner_user_id) || f.email_analista || 'email não disponível'}` : (f.email_analista || 'Sem conta de financiador associada')}
                          </p>
                        </div>
                      </div>
                      <div className="grid gap-3 lg:min-w-[460px]">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            value={rascunhosLicencas[`bna:${f.id}`] ?? f.licenca_bna ?? ''}
                            onChange={event => setRascunhosLicencas(current => ({ ...current, [`bna:${f.id}`]: event.target.value }))}
                            aria-label={`Número da licença BNA de ${f.nome}`}
                            placeholder="Número da licença BNA"
                          />
                          <Button type="button" variant="outline" onClick={() => guardarNumeroLicenca('bna', f)} disabled={processing}>
                            Guardar licença
                          </Button>
                        </div>
                        <div className="flex items-center gap-5 flex-wrap">
                          <label className="flex items-center gap-2 text-xs">
                            <Switch checked={f.licenca_verificada} disabled={processing} onCheckedChange={v => atualizarFinanciador(f, { licenca_verificada: v, ...(v ? {} : { ativo: false }) })} />
                            Licença verificada
                          </label>
                          <label className="flex items-center gap-2 text-xs">
                            <Switch checked={f.ativo} disabled={processing} onCheckedChange={v => atualizarFinanciador(f, { ativo: v })} />
                            Ativo
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ SEGURADORAS ═══ */}
        <TabsContent value="seguradoras" className="space-y-4">
          <div role="note" className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>Confirma a autorização junto da ARSEG. Só seguradoras activas e verificadas aparecem às empresas e recebem pedidos autorizados.</p>
          </div>
          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary-ink" />Seguradoras registadas ({seguradorasVisiveis.length})
                </CardTitle>
                <div className="relative w-full sm:max-w-sm">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={buscaLicenca}
                    onChange={event => setBuscaLicenca(event.target.value)}
                    placeholder="Pesquisar nome, email ou licença"
                    aria-label="Pesquisar seguradoras por nome, email ou licença"
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              {seguradoras.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">Ainda não há contas de seguradora registadas.</div>
              ) : seguradorasVisiveis.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Nenhuma seguradora corresponde a “{buscaLicenca}”.
                </div>
              ) : seguradorasVisiveis.map(seguradora => (
                <div key={seguradora.id} className="flex flex-col gap-3 rounded-xl border border-border/60 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{seguradora.nome}</p>
                    <p className="text-xs text-muted-foreground">NIF {seguradora.nif} · ARSEG: {seguradora.licenca_arseg}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Produtos: {seguradora.produtos.join(', ') || 'Não indicados'}</p>
                    <p className="text-xs text-muted-foreground">
                      Conta: {nomePorUser.get(seguradora.owner_user_id) || 'responsável associado'} · {emailPorUser.get(seguradora.owner_user_id) || 'email não disponível'}
                    </p>
                  </div>
                  <div className="grid gap-3 md:min-w-[460px]">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={rascunhosLicencas[`arseg:${seguradora.id}`] ?? seguradora.licenca_arseg}
                        onChange={event => setRascunhosLicencas(current => ({ ...current, [`arseg:${seguradora.id}`]: event.target.value }))}
                        aria-label={`Número da autorização ARSEG de ${seguradora.nome}`}
                        placeholder="Número da autorização ARSEG"
                      />
                      <Button type="button" variant="outline" onClick={() => guardarNumeroLicenca('arseg', seguradora)} disabled={processing}>
                        Guardar licença
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-5">
                      <label className="flex items-center gap-2 text-xs">
                        <Switch checked={seguradora.licenca_verificada} disabled={processing} onCheckedChange={v => actualizarSeguradora(seguradora, { licenca_verificada: v, ...(v ? {} : { ativo: false }) })} />
                        Autorização verificada
                      </label>
                      <label className="flex items-center gap-2 text-xs">
                        <Switch checked={seguradora.ativo} disabled={processing} onCheckedChange={v => actualizarSeguradora(seguradora, { ativo: v })} />
                        Activa
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ REDE GIRO ═══ */}
        <TabsContent value="rede" className="space-y-4">
          <div role="note" className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>Confirma o NIF e os contactos antes de verificar. Só empresas verificadas ficam visíveis no catálogo.</p>
          </div>
          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2"><Store className="h-4 w-4 text-primary-ink" />Fornecedores ({fornecedoresRede.length})</CardTitle>
                <Button size="sm" onClick={() => setShowRedeForm(value => !value)}>{showRedeForm ? 'Fechar' : 'Adicionar empresa'}</Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {showRedeForm && (
                <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><label htmlFor="rede-nome" className="text-sm font-medium">Nome comercial *</label><Input id="rede-nome" value={redeForm.nome} onChange={e => setRedeForm(f => ({ ...f, nome: e.target.value }))} /></div>
                    <div className="space-y-1.5"><label htmlFor="rede-nif" className="text-sm font-medium">NIF *</label><Input id="rede-nif" inputMode="numeric" value={redeForm.nif} onChange={e => setRedeForm(f => ({ ...f, nif: e.target.value }))} /></div>
                    <div className="space-y-1.5"><label htmlFor="rede-categoria" className="text-sm font-medium">Actividade *</label><Input id="rede-categoria" value={redeForm.categoria} onChange={e => setRedeForm(f => ({ ...f, categoria: e.target.value }))} placeholder="Matéria-prima, transporte, serviços…" /></div>
                    <div className="space-y-1.5"><label htmlFor="rede-email" className="text-sm font-medium">Email público</label><Input id="rede-email" type="email" value={redeForm.email} onChange={e => setRedeForm(f => ({ ...f, email: e.target.value }))} /></div>
                    <div className="space-y-1.5"><label htmlFor="rede-telefone" className="text-sm font-medium">Telefone público</label><Input id="rede-telefone" value={redeForm.telefone} onChange={e => setRedeForm(f => ({ ...f, telefone: e.target.value }))} /></div>
                    <div className="space-y-1.5 sm:col-span-2"><label htmlFor="rede-descricao" className="text-sm font-medium">Produtos e serviços</label><Textarea id="rede-descricao" rows={3} value={redeForm.descricao} onChange={e => setRedeForm(f => ({ ...f, descricao: e.target.value }))} /></div>
                  </div>
                  <p className="text-xs text-muted-foreground">A empresa fica por verificar e não aparece no catálogo até aprovação.</p>
                  <Button size="sm" onClick={adicionarFornecedorRede} disabled={processing}>Registar fornecedor</Button>
                </div>
              )}
              {fornecedoresRede.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">Ainda não há fornecedores registados.</div>
              ) : fornecedoresRede.map(fornecedor => (
                <div key={fornecedor.id} className="flex flex-col gap-3 rounded-xl border border-border/60 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{fornecedor.nome_comercial}</p>
                    <p className="text-xs text-muted-foreground">NIF {fornecedor.nif} · {fornecedor.categoria}</p>
                    <p className="text-xs text-muted-foreground">{[fornecedor.contacto_email, fornecedor.contacto_telefone].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={fornecedor.estado === 'verificado' ? 'default' : fornecedor.estado === 'rejeitado' || fornecedor.estado === 'suspenso' ? 'destructive' : 'secondary'}>
                      {fornecedor.estado === 'verificado' ? 'Verificado' : fornecedor.estado === 'rejeitado' ? 'Rejeitado' : fornecedor.estado === 'suspenso' ? 'Suspenso' : 'Por verificar'}
                    </Badge>
                    {fornecedor.estado === 'por_verificar' && <>
                      <Button size="sm" onClick={() => actualizarFornecedorRede(fornecedor, 'verificado')}>Verificar</Button>
                      <Button size="sm" variant="outline" onClick={() => actualizarFornecedorRede(fornecedor, 'rejeitado')}>Rejeitar</Button>
                    </>}
                    {fornecedor.estado === 'verificado' && <Button size="sm" variant="outline" onClick={() => actualizarFornecedorRede(fornecedor, 'suspenso')}>Suspender</Button>}
                    {(fornecedor.estado === 'rejeitado' || fornecedor.estado === 'suspenso') && <Button size="sm" variant="outline" onClick={() => actualizarFornecedorRede(fornecedor, 'por_verificar')}>Reabrir validação</Button>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ PARCEIROS NA LANDING ═══ */}
        <TabsContent value="landing" className="space-y-5">
          {erroConfiguracaoLanding && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              A gestão da lista ainda não está disponível. Aplica a migration proposta para criar o catálogo público antes de publicar parceiros.
            </p>
          )}
          <div role="note" className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Escolhe quem aparece no carrossel público. Só podes publicar empresas aprovadas, fornecedores verificados e financiadores activos com licença verificada. O carrossel mostra apenas o nome e a logo.
            </p>
          </div>
          {(['empresa', 'fornecedor', 'financiador'] as const).map(tipo => {
            const titulo = tipo === 'empresa'
              ? 'Empresas aprovadas'
              : tipo === 'fornecedor'
                ? 'Fornecedores verificados da Rede Aptus'
                : 'Financiadores activos e verificados';
            const lista = candidatosLanding.filter(candidato => candidato.partner_type === tipo);
            return (
              <Card key={tipo} className="border-border/50">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-semibold">{titulo} ({lista.length})</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  {lista.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">Ainda não há entidades elegíveis para publicar.</p>
                  ) : lista.map(candidato => {
                    const chave = `${candidato.partner_type}:${candidato.source_id}`;
                    const destaque = landingPartners.find(parceiro =>
                      parceiro.partner_type === candidato.partner_type &&
                      parceiro.source_id === candidato.source_id &&
                      parceiro.published,
                    );
                    const logoValue = landingLogoDrafts[chave] ?? destaque?.logo_url ?? candidato.logo_url ?? '';
                    return (
                      <div key={chave} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{candidato.display_name}</p>
                          <div className="mt-2 space-y-1">
                            <label htmlFor={`landing-logo-${tipo}-${candidato.source_id}`} className="text-xs text-muted-foreground">Endereço HTTPS da logo</label>
                            <Input
                              id={`landing-logo-${tipo}-${candidato.source_id}`}
                              type="url"
                              inputMode="url"
                              placeholder="https://..."
                              value={logoValue}
                              onChange={event => setLandingLogoDrafts(drafts => ({ ...drafts, [chave]: event.target.value }))}
                              className="h-9 rounded-xl"
                            />
                          </div>
                        </div>
                        <label htmlFor={`landing-publicar-${tipo}-${candidato.source_id}`} className="flex shrink-0 items-center gap-2 text-sm font-medium">
                          <Switch
                            id={`landing-publicar-${tipo}-${candidato.source_id}`}
                            checked={Boolean(destaque)}
                            onCheckedChange={publicar => gerirDestaqueLanding(candidato, publicar)}
                            disabled={processing || erroConfiguracaoLanding}
                          />
                          Mostrar na landing
                        </label>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        {/* ═══ AUDITORIA ═══ */}
        <TabsContent value="audit" className="space-y-4">
          <Card className="border-border/50">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="font-display text-lg font-semibold flex items-center gap-2"><History className="w-5 h-5 text-primary-ink" />Registos de auditoria</CardTitle>
                <Badge variant="secondary">{auditLogs.length} registos</Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {loadErrors.some(issue => issue.startsWith('Auditoria:')) ? (
                <div role="alert" className="py-8 text-center text-sm text-destructive">
                  Não foi possível confirmar se existem registos de auditoria. Actualiza o painel para tentar novamente.
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground"><History className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="font-medium">Nenhum registo de auditoria</p></div>
              ) : (
                <div className="space-y-2">
                  {auditLogs.map(log => (
                    <div key={log.id} className="flex items-start gap-4 p-3 rounded-lg border border-border/40 hover:bg-muted/20 transition-all">
                      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0"><Activity className="w-4 h-4 text-muted-foreground" /></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{log.action} — <span className="text-muted-foreground">{log.entity_type}</span></p>
                        <p className="text-[11px] text-muted-foreground">
                          {nomePorUser.get(log.user_id) ?? `Conta ${log.user_id.slice(0, 8)}`} · {dataHora(log.created_at)}
                        </p>
                        {(log.old_data || log.new_data) && (
                          <details className="mt-2 text-xs">
                            <summary className="cursor-pointer text-primary-ink">Ver dados registados</summary>
                            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted/50 p-3 text-[11px] leading-relaxed">
                              {JSON.stringify({ anterior: log.old_data, novo: log.new_data }, null, 2)}
                            </pre>
                          </details>
                        )}
                      </div>
                      {log.entity_id && (
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-muted-foreground font-mono">{log.entity_id.slice(0, 8)}...</span>
                          <button onClick={() => copiar(log.entity_id!)} aria-label="Copiar ID" className="text-muted-foreground hover:text-foreground"><Copy className="w-3 h-3" /></button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-4 text-xs text-muted-foreground">A lista apresenta até 100 registos mais recentes. Os registos são apenas de leitura.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ═══ DIÁLOGO: DETALHE DA EMPRESA ═══ */}
      <Dialog open={showUserDetail} onOpenChange={setShowUserDetail}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-0">
          {selectedUser && (
            <>
              <div className={`p-6 border-b ${selectedUser.is_blocked ? 'bg-muted' : 'bg-primary/5'}`}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-4">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-semibold ${selectedUser.is_blocked ? 'bg-muted-foreground/20 text-muted-foreground' : 'bg-primary/20 text-primary-ink'}`}>
                      {selectedUser.is_blocked ? <Ban className="w-7 h-7" /> : selectedUser.nome.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <DialogTitle className="font-display text-xl font-semibold">{selectedUser.nome}</DialogTitle>
                      <p className="text-sm text-muted-foreground">{selectedUser.email}</p>
                      <div className="flex gap-2 mt-2 flex-wrap">
                        {statusBadge(selectedUser.approval_status, selectedUser.is_blocked)}
                        {scoreBadge(selectedUser.user_id)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    {selectedUser.approval_status === 'pending' && (
                      <>
                        <Button size="sm" onClick={() => approveUser(selectedUser)} disabled={processing} className="gap-1">
                          {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />}Aprovar
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => { setRejectionReason(''); setShowRejectDialog(true); }} disabled={processing} className="gap-1">
                          <XCircle className="w-3.5 h-3.5" />Rejeitar
                        </Button>
                      </>
                    )}
                    {selectedUser.approval_status === 'rejected' && (
                      <Button size="sm" variant="outline" onClick={() => reactivateUser(selectedUser)} disabled={processing} className="gap-1"><RefreshCw className="w-3.5 h-3.5" />Reativar</Button>
                    )}
                    {selectedUser.is_blocked ? (
                      <Button size="sm" variant="outline" onClick={() => toggleBlock(selectedUser, false)} disabled={processing} className="gap-1"><Unlock className="w-3.5 h-3.5" />Desbloquear</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => { setBlockReason(''); setShowBlockDialog(true); }} className="gap-1 border-destructive/30 text-destructive hover:bg-destructive/10"><Lock className="w-3.5 h-3.5" aria-hidden="true" />Bloquear</Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6">
                <Tabs value={userDetailTab} onValueChange={setUserDetailTab}>
                  <TabsList className="mb-6 flex-wrap h-auto">
                    <TabsTrigger value="info" className="gap-1.5"><Info className="w-3.5 h-3.5" />Informação</TabsTrigger>
                    <TabsTrigger value="saft" className="gap-1.5"><FileText className="w-3.5 h-3.5" />SAF-T ({uploadsDoUser.length})</TabsTrigger>
                    <TabsTrigger value="pedidos" className="gap-1.5"><Send className="w-3.5 h-3.5" />Pedidos ({pedidosDoUser.length})</TabsTrigger>
                    <TabsTrigger value="permissions" className="gap-1.5"><Key className="w-3.5 h-3.5" />Permissões</TabsTrigger>
                    <TabsTrigger value="docs" className="gap-1.5"><FileCheck className="w-3.5 h-3.5" />Documentos</TabsTrigger>
                  </TabsList>

                  <TabsContent value="info" className="space-y-4">
                    <div className="p-4 rounded-xl bg-muted/50 border border-border/40">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">ID do utilizador (UUID)</p>
                      <div className="flex items-center gap-2">
                        <code className="text-sm font-mono font-semibold break-all">{selectedUser.user_id}</code>
                        <button onClick={() => copiar(selectedUser.user_id)} aria-label="Copiar ID" className="shrink-0 text-muted-foreground hover:text-foreground"><Copy className="w-4 h-4" /></button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        { icon: Mail, label: 'E-mail', value: selectedUser.email },
                        { icon: Phone, label: 'Telefone', value: selectedUser.telefone || '—' },
                        { icon: Hash, label: 'NIF', value: selectedUser.nif || '—' },
                        { icon: Globe, label: 'Localização', value: [selectedUser.cidade, selectedUser.pais].filter(Boolean).join(', ') || '—' },
                        { icon: CalendarDays, label: 'Data de registo', value: dataHora(selectedUser.created_at) },
                      ].map(({ icon: Icon, label, value }) => (
                        <div key={label} className="flex items-start gap-3 p-3 rounded-lg border border-border/40">
                          <Icon className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                          <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-medium">{value}</p></div>
                        </div>
                      ))}
                    </div>

                    {selectedUser.rejection_reason && (
                      <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20">
                        <p className="text-sm font-semibold text-destructive mb-1">Motivo de rejeição</p>
                        <p className="text-sm text-destructive/80">{selectedUser.rejection_reason}</p>
                      </div>
                    )}

                    {scoreDoUser ? (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                        <p className="text-sm font-semibold flex items-center gap-2"><Gauge className="w-4 h-4 text-primary-ink" aria-hidden="true" />Estimativa Aptus</p>
                        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                          <div><p className="font-display text-2xl font-semibold tabular-nums">{scoreDoUser.score}</p><p className="text-xs text-muted-foreground">/ 1000</p></div>
                          <div><p className="font-display text-2xl font-semibold">{scoreDoUser.classe}</p><p className="text-xs text-muted-foreground">{classeLabel[scoreDoUser.classe]}</p></div>
                          <div><p className="font-display text-lg font-semibold tabular-nums">{kz(scoreDoUser.mediaMensal)}</p><p className="text-xs text-muted-foreground">média mensal</p></div>
                          <div><p className="font-display text-2xl font-semibold tabular-nums">{scoreDoUser.mesesAnalisados}</p><p className="text-xs text-muted-foreground">meses analisados</p></div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Esta empresa ainda não tem SAF-T validado, por isso ainda não há estimativa.</div>
                    )}

                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-4 rounded-xl bg-muted/50 border border-border/40 text-center"><p className="font-display text-2xl font-semibold">{uploadsDoUser.length}</p><p className="text-xs text-muted-foreground mt-1">Ficheiros SAF-T</p></div>
                      <div className="p-4 rounded-xl bg-muted/50 border border-border/40 text-center"><p className="font-display text-2xl font-semibold">{pedidosDoUser.length}</p><p className="text-xs text-muted-foreground mt-1">Pedidos</p></div>
                      <div className="p-4 rounded-xl bg-muted/50 border border-border/40 text-center"><p className="font-display text-lg font-semibold tabular-nums">{kz(pedidosDoUser.reduce((s, p) => s + Number(p.valor_solicitado || 0), 0))}</p><p className="text-xs text-muted-foreground mt-1">Volume pedido</p></div>
                    </div>
                  </TabsContent>

                  <TabsContent value="saft">
                    {uploadsDoUser.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground"><FileText className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="font-medium">Nenhum SAF-T enviado</p></div>
                    ) : (
                      <div className="space-y-2">
                        {uploadsDoUser.map(u => (
                          <div key={u.id} className="flex items-center justify-between p-3 rounded-lg border border-border/40">
                            <div>
                              <p className="text-sm font-semibold">{u.file_name || 'SAF-T (AO)'}</p>
                              <p className="text-xs text-muted-foreground">{mesesSaft(u.vendas_por_mes).length} meses · {dataHora(u.created_at)}</p>
                            </div>
                            {uploadBadge(u.estado)}
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="pedidos">
                    {pedidosDoUser.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground"><Send className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="font-medium">Nenhum pedido feito</p></div>
                    ) : (
                      <div className="space-y-2">
                        {pedidosDoUser.map(p => (
                          <div key={p.id} className="flex items-center justify-between p-3 rounded-lg border border-border/40">
                            <div>
                              <p className="text-sm font-semibold tabular-nums">{kz(Number(p.valor_solicitado))}</p>
                              <p className="text-xs text-muted-foreground">{p.finalidade || 'Capital de giro'} · {dataHora(p.created_at)}</p>
                            </div>
                            <Badge variant="secondary" className="capitalize text-[10px]">{rotulo(p.estado)}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="permissions" className="space-y-4">
                    <div className="p-4 rounded-xl bg-warning/15 border border-warning/30 flex items-start gap-3">
                      <AlertCircle className="w-4 h-4 text-warning-foreground mt-0.5 shrink-0" aria-hidden="true" />
                      <p className="text-sm text-warning-foreground">Controla que secções da Aptus esta empresa pode usar. As alterações têm efeito imediato.</p>
                    </div>
                    {listaPermissoes}
                    <div className="flex justify-end gap-2 pt-2 flex-wrap">
                      <Button variant="outline" onClick={() => setUserPermissions(Object.fromEntries(PLATFORM_PAGES.map(p => [p.key, false])))}><ShieldX className="w-4 h-4 mr-1" />Bloquear tudo</Button>
                      <Button variant="outline" onClick={() => setUserPermissions(Object.fromEntries(PLATFORM_PAGES.map(p => [p.key, true])))}><ShieldCheck className="w-4 h-4 mr-1" />Permitir tudo</Button>
                      <Button onClick={savePermissions} disabled={processing} className="gap-1">
                        {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}Guardar permissões
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="docs">
                    <DocumentosEmpresa profile={selectedUser} />
                  </TabsContent>
                </Tabs>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══ DIÁLOGO: REJEITAR ═══ */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="w-5 h-5" />Rejeitar — {selectedUser?.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Indica o motivo da rejeição. Fica registado no perfil da empresa.</p>
            <Textarea placeholder="Ex.: NIF inválido, documento ilegível, dados inconsistentes..." value={rejectionReason} onChange={e => setRejectionReason(e.target.value)} rows={4} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRejectDialog(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={rejectUser} disabled={processing || !rejectionReason.trim()} className="gap-1">
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}Confirmar rejeição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ DIÁLOGO: BLOQUEAR ═══ */}
      <Dialog open={showBlockDialog} onOpenChange={setShowBlockDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive"><Lock className="w-5 h-5" />Bloquear acesso — {selectedUser?.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">A empresa fica sem acesso à Aptus de imediato. Indica o motivo.</p>
            <Textarea placeholder="Ex.: SAF-T suspeito, violação dos termos, pedido da empresa..." value={blockReason} onChange={e => setBlockReason(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBlockDialog(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => selectedUser && toggleBlock(selectedUser, true)} disabled={processing || !blockReason.trim()} className="gap-1">
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}Confirmar bloqueio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ DIÁLOGO: PERMISSÕES ═══ */}
      <Dialog open={showPermissionsDialog} onOpenChange={setShowPermissionsDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Key className="w-5 h-5 text-primary-ink" />Permissões — {selectedUser?.nome}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">{listaPermissoes}</div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPermissionsDialog(false)}>Cancelar</Button>
            <Button onClick={savePermissions} disabled={processing} className="gap-1">
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </MainLayout>
  );
}

/* ───────────── Documentos de identificação da empresa ───────────── */

function DocumentosEmpresa({ profile }: { profile: Profile }) {
  const [urls, setUrls] = useState<{ label: string; url: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ativo = true;
    const carregar = async () => {
      setLoading(true);
      const itens = [
        { label: 'Documento de identificação (frente)', path: profile.id_doc_front_url },
        { label: 'Documento de identificação (verso)', path: profile.id_doc_back_url },
        { label: 'Documento do NIF', path: profile.id_doc_nif_url },
      ];
      const out: { label: string; url: string }[] = [];
      for (const it of itens) {
        if (!it.path) continue;
        const { data: signed } = await supabase.storage.from('id-documents').createSignedUrl(it.path, 300);
        if (signed?.signedUrl) out.push({ label: it.label, url: signed.signedUrl });
      }
      if (ativo) { setUrls(out); setLoading(false); }
    };
    carregar();
    return () => { ativo = false; };
  }, [profile]);

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary-ink" /></div>;

  if (urls.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <FileCheck className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="font-medium">Nenhum documento enviado</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {urls.map(({ label, url }) => (
        <div key={label} className="space-y-2">
          <p className="text-sm font-semibold flex items-center gap-2"><FileCheck className="w-4 h-4 text-primary-ink" />{label}</p>
          <img src={url} alt={label} className="w-full rounded-xl border border-border object-contain max-h-60" />
          <a href={url} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="gap-1 w-full"><ExternalLink className="w-3.5 h-3.5" />Abrir em nova aba</Button>
          </a>
        </div>
      ))}
    </div>
  );
}