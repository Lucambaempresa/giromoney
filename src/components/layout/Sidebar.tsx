import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth, type AppRole } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard, FileText, FolderOpen, Wallet, Network, BarChart3, Umbrella, ReceiptText,
  Building2, CreditCard, Landmark, History, Bell, Settings, ShieldCheck, Users,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import logoGiroSymbol from '@/assets/giro-symbol.svg';

/* ─── Tipos e configuração ─────────────────────────── */
type Grupo = 'credito' | 'empresa' | 'financiador' | 'sistema';

interface NavItem {
  icon: React.ElementType;
  label: string;
  href: string;
  grupo: Grupo;
  /* Mostra o número de notificações por ler neste item */
  contaAvisos?: boolean;
}

const NAV: NavItem[] = [
  { icon: LayoutDashboard, label: 'Resumo',             href: '/dashboard',     grupo: 'credito' },
  { icon: FileText,        label: 'Enviar SAF-T',       href: '/saft',          grupo: 'credito' },
  { icon: ReceiptText,     label: 'Criar proforma',     href: '/proformas',     grupo: 'credito' },
  { icon: FileText,        label: 'Emitir fatura',      href: '/faturas',       grupo: 'credito' },
  { icon: CreditCard,      label: 'Financiamento e compras', href: '/credito',    grupo: 'credito' },
  { icon: FolderOpen,      label: 'Documentos',         href: '/documentos',    grupo: 'credito' },

  { icon: Building2,       label: 'Minha empresa',      href: '/empresa',       grupo: 'empresa' },
  { icon: Users,           label: 'Membros da empresa', href: '/empresa/membros', grupo: 'empresa' },
  { icon: Wallet,          label: 'Dinheiro',           href: '/dinheiro',      grupo: 'empresa' },
  { icon: BarChart3,       label: 'Sazonalidade',       href: '/sazonalidade',  grupo: 'empresa' },
  { icon: Network,         label: 'Rede Giro',          href: '/rede-giro',     grupo: 'empresa' },
  { icon: Umbrella,        label: 'Seguros PME',        href: '/seguros',       grupo: 'empresa' },

  { icon: Landmark,        label: 'Pedidos recebidos',  href: '/banco',         grupo: 'financiador' },
  { icon: History,         label: 'Acessos',            href: '/auditoria',     grupo: 'financiador' },

  { icon: Bell,            label: 'Notificações',       href: '/notificacoes',  grupo: 'sistema', contaAvisos: true },
  { icon: ShieldCheck,     label: 'Utilizadores e alertas', href: '/admin',     grupo: 'sistema' },
  { icon: Settings,        label: 'Configurações',      href: '/configuracoes', grupo: 'sistema' },
];

const GRUPOS: { id: Grupo; label: string }[] = [
  { id: 'credito', label: 'Crédito' },
  { id: 'empresa', label: 'Empresa' },
  { id: 'financiador', label: 'Financiador' },
  { id: 'sistema', label: 'Conta' },
];

const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  operador: 'Empresa (MPME)',
  contador: 'Contabilista',
  comprador: 'Particular',
  banco: 'Financiador',
  seguradora: 'Seguradora',
};

const CAMINHOS_EMPRESA = ['/saft', '/proformas', '/faturas', '/credito', '/documentos', '/dinheiro', '/sazonalidade', '/seguros', '/empresa'];

/* Mantém as regras de visibilidade que já tinhas, só organizadas numa função. */
function visivel(item: NavItem, perfil: AppRole | null | undefined): boolean {
  const empresa = perfil === 'operador' || perfil === 'contador';

  if (perfil === 'seguradora') return ['/rede-giro', '/seguros', '/notificacoes', '/configuracoes'].includes(item.href);
  if (perfil && CAMINHOS_EMPRESA.includes(item.href) && !empresa) return false;
  if (item.href === '/dashboard' && perfil === 'banco') return false;
  if ((item.href === '/banco' || item.href === '/auditoria') && perfil !== 'banco' && perfil !== 'admin') return false;
  if (item.href === '/admin' && perfil !== 'admin') return false;
  return true;
}

const iniciais = (nome?: string | null) => {
  const partes = (nome || '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'U';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
};

const CHAVE_RECOLHIDA = 'giro.sidebar.recolhida';

/* ─── Item de navegação ─────────────────────────────
   Definido fora do Sidebar para não ser recriado a cada render. */
function NavLink({
  item, ativo, recolhida, avisos,
}: { item: NavItem; ativo: boolean; recolhida: boolean; avisos: number }) {
  const Icon = item.icon;
  const temAvisos = item.contaAvisos && avisos > 0;

  const link = (
    <Link
      to={item.href}
      aria-current={ativo ? 'page' : undefined}
      aria-label={recolhida && temAvisos ? `${item.label} (${avisos} por ler)` : undefined}
      className={cn(
        'relative flex items-center gap-3 rounded-xl text-sm font-medium outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
        recolhida ? 'mx-auto h-10 w-10 justify-center' : 'w-full px-3 py-2',
        ativo
          ? 'bg-primary/10 font-semibold text-primary'
          : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground',
      )}
    >
      {/* Barra de destaque do item ativo */}
      {ativo && !recolhida && (
        <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" aria-hidden="true" />
      )}
      <Icon className="h-4 w-4 shrink-0" strokeWidth={ativo ? 2.25 : 2} aria-hidden="true" />
      {!recolhida && <span className="truncate">{item.label}</span>}

      {temAvisos && !recolhida && (
        <span className="ml-auto min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-primary-foreground">
          {avisos > 9 ? '9+' : avisos}
          <span className="sr-only"> por ler</span>
        </span>
      )}
      {temAvisos && recolhida && (
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-sidebar" aria-hidden="true" />
      )}
    </Link>
  );

  if (!recolhida) return link;
  return (
    <Tooltip delayDuration={0}>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" className="rounded-xl px-3 py-1.5 text-xs font-semibold">
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}

/* ═══════════════════════════════════════════════════ */
export function Sidebar() {
  const location = useLocation();
  const { workspaceRole, profile, role, user } = useAuth();

  const [recolhida, setRecolhida] = useState(() => {
    try { return localStorage.getItem(CHAVE_RECOLHIDA) === '1'; } catch { return false; }
  });
  const [avisos, setAvisos] = useState(0);

  const alternar = () => {
    setRecolhida(v => {
      const novo = !v;
      try { localStorage.setItem(CHAVE_RECOLHIDA, novo ? '1' : '0'); } catch { /* sem armazenamento: ignora */ }
      return novo;
    });
  };

  /* Conta as notificações por ler. Atualiza sempre que se muda de página. */
  useEffect(() => {
    if (!user?.id) return;
    let cancelado = false;
    (async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('read', false);
      if (!cancelado && !error) setAvisos(count ?? 0);
    })();
    return () => { cancelado = true; };
  }, [user?.id, location.pathname]);

  const perfilAtivo = (workspaceRole ?? role) as AppRole | null | undefined;
  const itens = NAV.filter(i => visivel(i, workspaceRole as AppRole | null | undefined));

  const estaAtivo = (href: string) =>
    location.pathname === href || location.pathname.startsWith(`${href}/`);

  const nomeDoPerfil = perfilAtivo ? ROLE_LABELS[perfilAtivo] ?? perfilAtivo : 'Utilizador';

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-sidebar-border bg-sidebar',
        'transition-[width] duration-300 motion-reduce:transition-none',
        recolhida ? 'w-[68px]' : 'w-[232px]',
      )}
    >
      {/* Cabeçalho */}
      <div className={cn('flex h-[60px] shrink-0 items-center px-3', recolhida && 'justify-center')}>
        <Link
          to="/dashboard"
          aria-label="Giro, ir para o resumo"
          className="flex min-w-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <img src={logoGiroSymbol} alt="" className="h-9 w-9 object-contain" />
          </span>
          {!recolhida && (
            <span className="flex min-w-0 flex-col leading-none">
              <span className="font-display text-[15px] font-bold tracking-tight text-sidebar-foreground">Giro</span>
              <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/60">Angola</span>
            </span>
          )}
        </Link>
      </div>

      {/* Navegação */}
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-2 [scrollbar-width:thin]"
        aria-label="Navegação principal"
      >
        {GRUPOS.map(g => {
          const doGrupo = itens.filter(i => i.grupo === g.id);
          if (doGrupo.length === 0) return null;
          return (
            <section key={g.id} aria-label={g.label}>
              {!recolhida ? (
                <h2 className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
                  {g.label}
                </h2>
              ) : (
                <div className="mx-2 mb-2 h-px bg-sidebar-border" aria-hidden="true" />
              )}
              <ul className="space-y-0.5">
                {doGrupo.map(item => (
                  <li key={item.href}>
                    <NavLink item={item} ativo={estaAtivo(item.href)} recolhida={recolhida} avisos={avisos} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>

      {/* Rodapé */}
      <div className="shrink-0 space-y-1.5 border-t border-sidebar-border px-3 pb-3 pt-3">
        {!recolhida ? (
          <Link
            to="/perfil"
            className="flex items-center gap-2.5 rounded-2xl border border-sidebar-border bg-sidebar-accent/50 px-2.5 py-2 outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar className="h-8 w-8 ring-1 ring-sidebar-border">
              <AvatarFallback className="bg-primary/10 text-[11px] font-semibold text-primary">
                {iniciais(profile?.nome)}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight text-sidebar-foreground">
                {profile?.nome || 'Utilizador'}
              </span>
              <span className="mt-0.5 block truncate text-xs text-sidebar-foreground/65">{nomeDoPerfil}</span>
            </span>
          </Link>
        ) : (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <Link
                to="/perfil"
                aria-label="Abrir perfil"
                className="flex justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Avatar className="h-9 w-9 ring-1 ring-sidebar-border transition-colors hover:ring-primary/40">
                  <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                    {iniciais(profile?.nome)}
                  </AvatarFallback>
                </Avatar>
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">{profile?.nome || 'Utilizador'}</TooltipContent>
          </Tooltip>
        )}

        <button
          type="button"
          onClick={alternar}
          aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
          aria-expanded={!recolhida}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-transparent py-2 text-[11px] font-medium text-sidebar-foreground/60 outline-none transition-colors hover:border-sidebar-border hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {recolhida
            ? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            : <><ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /><span>Recolher</span></>}
        </button>
      </div>
    </aside>
  );
}