import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Bell, CheckCircle, AlertCircle, AlertTriangle, Info, X, CheckCheck, Trash2, Clock, Search,
  Loader2, Settings, ArrowRight,
} from 'lucide-react';

/* Rota da página de configurações (onde se escolhem os avisos). Ajusta se for outra. */
const ROTA_CONFIGURACOES = '/configuracoes';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  /* Opcional: caminho interno para abrir, por exemplo /saft ou /credito */
  link?: string | null;
}

const typeConfig: Record<string, { icon: typeof Info; label: string; color: string; bg: string }> = {
  success: { icon: CheckCircle, label: 'Sucesso', color: 'text-primary-ink', bg: 'bg-primary/10 border-primary/20' },
  warning: { icon: AlertTriangle, label: 'Aviso', color: 'text-warning-foreground', bg: 'bg-warning/15 border-warning/30' },
  error: { icon: AlertCircle, label: 'Erro', color: 'text-destructive', bg: 'bg-destructive/10 border-destructive/20' },
  info: { icon: Info, label: 'Info', color: 'text-primary-ink', bg: 'bg-primary/10 border-primary/20' },
};

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  const diffH = Math.floor(diffMin / 60);
  const diffD = Math.floor(diffH / 24);
  if (diffMin < 1) return 'Agora mesmo';
  if (diffMin < 60) return `Há ${diffMin} min`;
  if (diffH < 24) return `Há ${diffH}h`;
  if (diffD === 1) return 'Ontem';
  if (diffD < 7) return `Há ${diffD} dias`;
  return date.toLocaleDateString('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' });
};

function Notificacoes() {
  const { user, role, workspaceRole } = useAuth();
  const isFinancier = (workspaceRole ?? role) === 'banco';
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Erro ao carregar as notificações');
      setNotifications([]);
      setLoadError(true);
    } else if (data) setNotifications(data as Notification[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  /* As alterações aparecem logo. Se a gravação falhar, voltamos a carregar. */
  const markAsRead = async (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
    if (error) { toast.error('Não foi possível marcar como lida'); fetchNotifications(); }
  };

  const markAllAsRead = async () => {
    if (!user) return;
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false);
    if (error) { toast.error('Não foi possível marcar como lidas'); fetchNotifications(); }
  };

  const deleteNotification = async (id: string) => {
    if (!user) return;
    setNotifications(prev => prev.filter(n => n.id !== id));
    const { error } = await supabase.from('notifications').delete().eq('id', id).eq('user_id', user.id);
    if (error) { toast.error('Não foi possível apagar'); fetchNotifications(); }
  };

  const deleteAllRead = async () => {
    if (!user) return;
    const readIds = notifications.filter(n => n.read).map(n => n.id);
    if (readIds.length === 0) return;
    setNotifications(prev => prev.filter(n => !n.read));
    const { error } = await supabase.from('notifications').delete().in('id', readIds).eq('user_id', user.id);
    if (error) { toast.error('Não foi possível limpar as lidas'); fetchNotifications(); }
  };

  const unreadCount = useMemo(() => notifications.filter(n => !n.read).length, [notifications]);
  const readCount = notifications.length - unreadCount;

  const filtered = useMemo(() => {
    const porFiltro =
      filter === 'all' ? notifications
        : filter === 'unread' ? notifications.filter(n => !n.read)
          : notifications.filter(n => n.type === filter);
    const query = search.trim().toLowerCase();
    if (!query) return porFiltro;
    return porFiltro.filter(n => `${n.title} ${n.message}`.toLowerCase().includes(query));
  }, [notifications, filter, search]);

  const vazioTexto = search.trim()
    ? 'Nenhum resultado para a tua pesquisa'
    : filter === 'all'
      ? 'Ainda não tens notificações'
      : filter === 'unread'
        ? 'Estás em dia!'
        : 'Nenhuma notificação nesta categoria';
  const pageDescription = isFinancier
    ? 'Novos pedidos, informação recebida das empresas e reembolsos em atraso.'
    : 'Avisos sobre os teus SAF-T, o teu score e os teus pedidos.';

  return (
    <MainLayout
      title="Notificações"
      description={pageDescription}
    >
      <div className="w-full space-y-6">
        {/* Resumo e ações */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Bell className="h-4 w-4 text-primary-ink" aria-hidden="true" />
            <span>
              {notifications.length} no total
              {unreadCount > 0 && <> · </>}
            </span>
            {unreadCount > 0 && (
              <Badge variant="destructive">{unreadCount} {unreadCount === 1 ? 'nova' : 'novas'}</Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllAsRead}>
                <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Marcar todas como lidas
              </Button>
            )}
            {readCount > 0 && (
              <Button variant="outline" size="sm" onClick={deleteAllRead} className="text-destructive hover:text-destructive">
                <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Limpar lidas
              </Button>
            )}
            {!isFinancier && (
              <Button asChild variant="ghost" size="sm">
                <Link to={ROTA_CONFIGURACOES}><Settings className="mr-1.5 h-4 w-4" aria-hidden="true" />Gerir avisos</Link>
              </Button>
            )}
          </div>
        </div>

        {/* Pesquisa */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Pesquisar notificações..."
            className="h-10 rounded-xl pl-9"
            aria-label="Pesquisar notificações"
          />
        </div>

        {/* Filtros */}
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="h-auto flex-wrap gap-1 p-1">
            <TabsTrigger value="all" className="text-xs">Todas</TabsTrigger>
            <TabsTrigger value="unread" className="text-xs">
              Não lidas
              {unreadCount > 0 && <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{unreadCount}</Badge>}
            </TabsTrigger>
            {(['success', 'info', 'warning', 'error'] as const).map(t => {
              const c = typeConfig[t];
              const Icon = c.icon;
              return (
                <TabsTrigger key={t} value={t} className="gap-1 text-xs">
                  <Icon className={cn('h-3.5 w-3.5', c.color)} aria-hidden="true" />
                  {c.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        {/* Lista */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary-ink" aria-label="A carregar" />
          </div>
        ) : loadError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
              <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Não foi possível carregar as notificações. Tenta novamente.</p>
              <Button variant="outline" onClick={() => void fetchNotifications()}>Tentar de novo</Button>
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 rounded-full bg-muted p-4">
                <Bell className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="font-medium text-muted-foreground">{vazioTexto}</p>
              {notifications.length === 0 && (
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  {isFinancier
                    ? 'Quando chegar um pedido, uma empresa enviar informação ou houver uma actualização de reembolso, vais ver aqui um aviso.'
                    : 'Quando um SAF-T for validado ou um pedido mudar de estado, vais ver aqui um aviso.'}
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-2">
            {filtered.map(n => {
              const config = typeConfig[n.type] || typeConfig.info;
              const Icon = config.icon;
              return (
                <li key={n.id}>
                  <Card className={cn('group border transition-shadow hover:shadow-md', !n.read && 'border-primary/30 bg-primary/5')}>
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className={cn('shrink-0 rounded-lg border p-2', config.bg)}>
                          <Icon className={cn('h-5 w-5', config.color)} aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-foreground">{n.title}</p>
                              {!n.read && (
                                <>
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                                  <span className="sr-only">Não lida</span>
                                </>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 shrink-0 p-0 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                              onClick={() => deleteNotification(n.id)}
                              aria-label={`Apagar a notificação ${n.title}`}
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{n.message}</p>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Clock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                            <span className="text-xs text-muted-foreground">{formatDate(n.created_at)}</span>
                            <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{config.label}</Badge>
                            <span className="flex-1" />
                            {!n.read && (
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => markAsRead(n.id)}>
                                Marcar como lida
                              </Button>
                            )}
                            {n.link && (
                              <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                                <Link to={n.link} onClick={() => !n.read && markAsRead(n.id)}>
                                  Ver <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                                </Link>
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </MainLayout>
  );
}

export default Notificacoes;