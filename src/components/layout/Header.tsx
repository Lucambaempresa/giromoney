import { useState, useEffect, useCallback } from 'react';
import { 
  Bell, 
  User, 
  Building2, 
  LogOut, 
  Shield, 
  Settings,
  ChevronDown,
  X,
  CheckCircle,
  AlertCircle,
  Info,
  TrendingUp,
  Package,
  UserPlus,
  Clock,
  Landmark,
  Search,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { AccountSwitcher } from '@/components/account/AccountSwitcher';
import { useMeuBanco } from '@/hooks/useBanco';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

interface Notification {
  id: string;
  type: 'info' | 'warning' | 'success' | 'error';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
}

export function Header() {
  const { user, profile, role, workspaceRole, signOut } = useAuth();
  const navigate = useNavigate();
  const activeRole = workspaceRole ?? role;
  const isFinancier = activeRole === 'banco';
  const { data: bank } = useMeuBanco();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!isFinancier) return;
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input, textarea, select, [role="combobox"]'));
      if ((event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)) ||
        (event.key === '/' && !isTyping)) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [isFinancier]);

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotificationsLoading(false);
      return;
    }
    setNotificationsLoading(true);
    setNotificationsError(false);
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) {
      console.error('Could not load header notifications', error);
      setNotifications([]);
      setNotificationsError(true);
    } else {
      setNotifications((data ?? []).map(n => ({
        id: n.id,
        type: n.type as Notification['type'],
        title: n.title,
        message: n.message,
        timestamp: new Date(n.created_at),
        read: n.read,
      })));
    }
    setNotificationsLoading(false);
  }, [user]);

  useEffect(() => {
    fetchNotifications();

    if (!user) return;
    const channel = supabase
      .channel('notifications-realtime')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${user.id}`,
      }, () => {
        fetchNotifications();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, fetchNotifications]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleConfig = (role: string) => {
    switch (role) {
      case 'banco':
        return {
          label: 'Financiador',
          variant: 'secondary' as const,
          className: 'border-border bg-muted text-foreground',
        };
      case 'admin':
        return {
          label: 'Administrador',
          variant: 'default' as const,
          className: 'bg-primary text-primary-foreground',
        };
      case 'contador':
        return {
          label: 'Contador',
          variant: 'secondary' as const,
          className: 'border-border bg-muted text-muted-foreground',
        };
      case 'vendedor':
        return {
          label: 'Vendedor',
          variant: 'outline' as const,
          className: 'border-primary/30 bg-primary/10 text-primary-ink',
        };
      default:
        return {
          label: 'Utilizador',
          variant: 'outline' as const,
          className: 'bg-muted text-muted-foreground',
        };
    }
  };

  const getNotificationIcon = (type: Notification['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle className="h-5 w-5 text-primary-ink" aria-hidden="true" />;
      case 'warning':
        return <AlertCircle className="h-5 w-5 text-warning-foreground" aria-hidden="true" />;
      case 'error':
        return <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />;
      default:
        return <Info className="h-5 w-5 text-primary-ink" aria-hidden="true" />;
    }
  };

  const getNotificationBgColor = (type: Notification['type']) => {
    switch (type) {
      case 'success':
        return 'bg-primary/10 border-primary/20';
      case 'warning':
        return 'bg-warning/15 border-warning/30';
      case 'error':
        return 'bg-destructive/10 border-destructive/20';
      default:
        return 'bg-muted border-border';
    }
  };

  const formatTimestamp = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (hours < 1) return 'Agora mesmo';
    if (hours < 24) return `Há ${hours}h`;
    if (days === 1) return 'Ontem';
    return `Há ${days} dias`;
  };

  const markAsRead = async (id: string) => {
    setNotifications(prev =>
      prev.map(notif =>
        notif.id === id ? { ...notif, read: true } : notif
      )
    );
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
    if (error) {
      toast.error('Não foi possível marcar a notificação como lida.');
      await fetchNotifications();
    }
  };

  const markAllAsRead = async () => {
    setNotifications(prev =>
      prev.map(notif => ({ ...notif, read: true }))
    );
    if (user) {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false);
      if (error) {
        toast.error('Não foi possível marcar as notificações como lidas.');
        await fetchNotifications();
      }
    }
  };

  const clearNotification = async (id: string) => {
    setNotifications(prev => prev.filter(notif => notif.id !== id));
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (error) {
      toast.error('Não foi possível apagar a notificação.');
      await fetchNotifications();
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;
  const roleConfig = getRoleConfig(activeRole || '');
  const bankNavigation = [
    { label: 'Visão geral', href: '/financiador/dashboard', keywords: 'dashboard resumo' },
    { label: 'Pedidos', href: '/financiador/pedidos', keywords: 'dossiers candidaturas análise' },
    { label: 'Carteira', href: '/financiador/carteira', keywords: 'desembolsos reembolsos' },
    { label: 'Acessos', href: '/auditoria', keywords: 'auditoria eventos' },
    { label: 'Critérios da instituição', href: '/financiador/configuracoes', keywords: 'documentos requisitos' },
    { label: 'Equipa', href: '/financiador/equipa', keywords: 'membros utilizadores' },
    { label: 'Notificações', href: '/notificacoes', keywords: 'avisos' },
    { label: 'Definições', href: '/configuracoes', keywords: 'preferências conta' },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-border bg-background">
      <div className="flex items-center justify-between h-full px-4 lg:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {isFinancier && (
            <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <Landmark className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{bank?.nome || 'Instituição financeira'}</span>
            </div>
          )}
          {isFinancier && (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto hidden w-full max-w-xs justify-between text-muted-foreground sm:flex"
              onClick={() => setSearchOpen(true)}
              aria-label="Pesquisar na plataforma"
            >
              <span className="flex items-center gap-2"><Search className="h-4 w-4" />Pesquisar</span>
              <kbd className="pointer-events-none rounded border bg-muted px-1.5 py-0.5 text-[10px]">/</kbd>
            </Button>
          )}
          {isFinancier && (
            <Button
              variant="ghost"
              size="icon"
              className="sm:hidden"
              onClick={() => setSearchOpen(true)}
              aria-label="Pesquisar secções"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* Right side */}
        <div className="flex items-center gap-2 ml-4">
          {!isFinancier && <AccountSwitcher />}

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button 
                variant="ghost" 
                size="icon" 
                className="relative hover:bg-muted text-foreground transition-colors"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <Badge 
                    variant="destructive" 
                    className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 flex items-center justify-center text-[10px] font-semibold shadow-sm"
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[380px] p-0">
              <div className="flex items-center justify-between p-4 border-b bg-muted/30">
                <div>
                  <h3 className="font-semibold text-base">Notificações</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {unreadCount > 0 
                      ? `${unreadCount} não ${unreadCount === 1 ? 'lida' : 'lidas'}`
                      : isFinancier ? 'A instituição está em dia' : 'Todas as notificações lidas'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={markAllAsRead}
                    className="text-xs h-8"
                  >
                    Marcar todas como lidas
                  </Button>
                )}
              </div>
              
              <div className="max-h-[400px] overflow-y-auto">
                {notificationsLoading ? (
                  <div className="flex items-center justify-center py-12" role="status" aria-busy="true">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="A carregar notificações" />
                  </div>
                ) : notificationsError ? (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
                    <p className="px-4 text-sm text-muted-foreground">Não foi possível carregar as notificações.</p>
                    <Button size="sm" variant="outline" onClick={() => void fetchNotifications()}>Tentar de novo</Button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="p-3 rounded-full bg-muted mb-3">
                      <Bell className="w-6 h-6 text-muted-foreground" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-medium text-muted-foreground">
                      {isFinancier ? 'Ainda não há notificações para a instituição' : 'Ainda não tens notificações'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isFinancier
                        ? 'Novos pedidos, informação das empresas e reembolsos actualizados aparecem aqui.'
                        : 'Quando houver novidades, vais encontrá-las aqui.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={cn(
                          "group relative p-4 hover:bg-muted/50 transition-colors cursor-pointer",
                          !notification.read && "bg-primary/5"
                        )}
                        onClick={() => markAsRead(notification.id)}
                      >
                        <div className="flex items-start gap-3">
                          <div className={cn(
                            "p-2 rounded-lg border",
                            getNotificationBgColor(notification.type)
                          )}>
                            {getNotificationIcon(notification.type)}
                          </div>
                          <div className="flex-1 min-w-0 pr-6">
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <p className="font-medium text-sm leading-tight">
                                {notification.title}
                              </p>
                              {!notification.read && (
                                <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground leading-snug line-clamp-2">
                              {notification.message}
                            </p>
                            <div className="flex items-center gap-2 mt-2">
                              <Clock className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
                              <span className="text-xs text-muted-foreground">
                                {formatTimestamp(notification.timestamp)}
                              </span>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              clearNotification(notification.id);
                            }}
                            className="absolute top-3 right-3 h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {notifications.length > 0 && (
                <div className="p-2 border-t bg-muted/20">
                  <Button 
                    variant="ghost" 
                    className="w-full justify-center text-sm font-medium hover:bg-primary hover:text-primary-foreground"
                    onClick={() => navigate('/notificacoes')}
                  >
                    Ver todas as notificações
                  </Button>
                </div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button 
                variant="ghost" 
                className="flex items-center gap-2 h-10 px-3 hover:bg-muted transition-colors"
              >
                <Avatar className="w-8 h-8 border-2 border-primary/20">
                  <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary-ink">
                    {profile ? getInitials(profile.nome) : 'U'}
                  </AvatarFallback>
                </Avatar>
                <ChevronDown className="w-4 h-4 text-muted-foreground hidden sm:block" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 p-2">
              <div className="px-2 py-3 mb-2">
                <div className="flex items-center gap-3 mb-3">
                  <Avatar className="w-12 h-12 border-2 border-primary/20">
                    <AvatarFallback className="bg-primary/10 font-semibold text-primary-ink">
                      {profile ? getInitials(profile.nome) : 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">
                      {profile?.nome || 'Utilizador'}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {profile?.email}
                    </p>
                  </div>
                </div>
                {role && (
                  <Badge 
                    variant={roleConfig.variant}
                    className={cn('w-full justify-center font-medium', roleConfig.className)}
                  >
                    <Shield className="w-3 h-3 mr-1.5" aria-hidden="true" />
                    {roleConfig.label}
                  </Badge>
                )}
              </div>
              
              <Separator className="my-2" />
              
              <DropdownMenuItem 
                className="cursor-pointer py-2.5 rounded-xl"
                onClick={() => navigate('/perfil')}
              >
                <User className="w-4 h-4 mr-3 text-muted-foreground" />
                <span className="font-medium">O meu perfil</span>
              </DropdownMenuItem>
              
              <DropdownMenuItem 
                className="cursor-pointer py-2.5 rounded-xl"
                onClick={() => navigate('/configuracoes')}
              >
                <Settings className="w-4 h-4 mr-3 text-muted-foreground" />
                <span className="font-medium">{isFinancier ? 'Definições da instituição' : 'Definições'}</span>
              </DropdownMenuItem>

              {!isFinancier && (
                <>
                  <DropdownMenuItem
                    className="cursor-pointer py-2.5 rounded-xl"
                    onClick={() => navigate('/empresa')}
                  >
                    <Building2 className="w-4 h-4 mr-3 text-muted-foreground" />
                    <span className="font-medium">Dados da empresa</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className="cursor-pointer py-2.5 rounded-xl"
                    onClick={() => navigate('/empresa/membros')}
                  >
                    <UserPlus className="w-4 h-4 mr-3 text-muted-foreground" />
                    <span className="font-medium">Membros da equipa</span>
                  </DropdownMenuItem>
                </>
              )}
              
              <Separator className="my-2" />
              
              <DropdownMenuItem 
                className="cursor-pointer py-2.5 rounded-xl text-destructive focus:text-destructive focus:bg-destructive/10"
                onClick={handleSignOut}
              >
                <LogOut className="w-4 h-4 mr-3" />
                <span className="font-medium">Terminar sessão</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {isFinancier && (
        <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
          <CommandInput placeholder="Pesquisar secções..." />
          <CommandList>
            <CommandEmpty>Nenhuma secção encontrada.</CommandEmpty>
            <CommandGroup heading="Navegação">
              {bankNavigation.map(item => (
                <CommandItem
                  key={item.href}
                  value={`${item.label} ${item.keywords}`}
                  onSelect={() => {
                    navigate(item.href);
                    setSearchOpen(false);
                  }}
                >
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </CommandDialog>
      )}
    </header>
  );
}