import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';

export interface PedidoBanco {
  id: string;
  user_id: string;
  valor_solicitado: number;
  valor_sugerido: number | null;
  finalidade: string | null;
  score_no_pedido: number | null;
  estado: string;
  banco_id: string | null;
  notas_analista: string | null;
  dossier: Record<string, unknown> | null;
  created_at: string;
}

export type RequisitoDocumentoCredito =
  Database['public']['Tables']['bank_credit_requirements']['Row'];

const QUERY_PAGE_SIZE = 500;

export function useMeuBanco() {
  const { user, role, workspaceRole } = useAuth();
  return useQuery({
    queryKey: ['meu_banco', user?.id],
    enabled: !!user && (role === 'banco' || workspaceRole === 'banco'),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bancos_parceiros')
        .select('*')
        .eq('owner_user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useRequisitosBanco(bankId?: string, includeInactive = false) {
  return useQuery({
    queryKey: ['requisitos_credito_banco', bankId, includeInactive],
    enabled: !!bankId,
    queryFn: async () => {
      let query = supabase
        .from('bank_credit_requirements')
        .select('*')
        .eq('bank_id', bankId!)
        .order('sort_order')
        .order('created_at');
      if (!includeInactive) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function usePedidosBanco(bancoId?: string, polling = false) {
  return useQuery({
    queryKey: ['pedidos_banco', bancoId],
    enabled: !!bancoId,
    queryFn: async () => {
      const pedidos: PedidoBanco[] = [];
      for (let from = 0; ; from += QUERY_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('pedidos_credito')
          .select('*')
          .eq('banco_id', bancoId!)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + QUERY_PAGE_SIZE - 1);
        if (error) throw error;
        const page = (data ?? []) as unknown as PedidoBanco[];
        pedidos.push(...page);
        if (page.length < QUERY_PAGE_SIZE) return pedidos;
      }
    },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === bancoId ? previousData : undefined,
    refetchInterval: polling ? 30_000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useDecidirPedido() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      pedido: PedidoBanco;
      decisao: 'aprovado' | 'rejeitado' | 'mais_info';
      observacoes: string;
      valorAprovado?: number;
      prazoMeses?: number;
      taxaJuro?: number;
      taxaJuroPeriodo?: string;
    }) => {
      const { error } = await supabase.rpc('decide_giro_credit_request_v2', {
        _pedido_id: input.pedido.id,
        _decisao: input.decisao,
        _observacoes: input.observacoes || null,
        _valor_aprovado: input.decisao === 'aprovado'
          ? input.valorAprovado ?? input.pedido.valor_solicitado
          : null,
        _prazo_meses: input.decisao === 'aprovado' ? input.prazoMeses ?? null : null,
        _taxa_juro: input.decisao === 'aprovado' ? input.taxaJuro ?? null : null,
        _taxa_juro_periodo: input.decisao === 'aprovado' ? input.taxaJuroPeriodo ?? null : null,
      });
      if (error) throw error;
    },
    onMutate: async ({ pedido, decisao }) => {
      await qc.cancelQueries({ queryKey: ['pedidos_banco'] });
      const previousPedidos = qc.getQueriesData<PedidoBanco[]>({ queryKey: ['pedidos_banco'] });
      qc.setQueriesData<PedidoBanco[]>({ queryKey: ['pedidos_banco'] }, current =>
        current?.map(item => item.id === pedido.id ? { ...item, estado: decisao } : item),
      );
      return { previousPedidos };
    },
    onError: (error: Error, _input, context) => {
      context?.previousPedidos.forEach(([queryKey, previous]) => {
        qc.setQueryData(queryKey, previous);
      });
      toast.error(error.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['pedidos_banco'] });
      qc.invalidateQueries({ queryKey: ['desembolsos_banco'] });
      qc.invalidateQueries({ queryKey: ['papel_eventos'] });
    },
    onSuccess: () => {
      toast.success('Decisão registada na Aptus.');
    },
  });
}

export interface Desembolso {
  id: string;
  pedido_id: string;
  valor: number;
  estado: string;
  iban_destino: string | null;
  banco_destino: string | null;
  referencia: string | null;
  pago_em: string | null;
  created_at: string;
}

export type ReembolsoParcela = Database['public']['Tables']['reembolso_parcelas']['Row'];
export type ReembolsoPagamento = Database['public']['Tables']['reembolso_pagamentos']['Row'];

export interface DesembolsoComReembolsos extends Desembolso {
  parcelas: (ReembolsoParcela & { pagamentos: ReembolsoPagamento[] })[];
}

export interface CondicoesCredito {
  prazo_meses: number | null;
  taxa_juro: number | null;
  taxa_juro_periodo: string | null;
  valor_aprovado: number | null;
}

export function useDesembolsosBanco(bancoId?: string) {
  return useQuery({
    queryKey: ['desembolsos_banco', bancoId],
    enabled: !!bancoId,
    queryFn: async () => {
      const desembolsos: Desembolso[] = [];
      for (let from = 0; ; from += QUERY_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('desembolsos')
          .select('*')
          .eq('banco_id', bancoId!)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + QUERY_PAGE_SIZE - 1);
        if (error) throw error;
        const page = (data ?? []) as unknown as Desembolso[];
        desembolsos.push(...page);
        if (page.length < QUERY_PAGE_SIZE) return desembolsos;
      }
    },
  });
}

export function useReembolsosBanco(desembolsos: Desembolso[]) {
  const ids = desembolsos.map(item => item.id);
  return useQuery({
    queryKey: ['reembolsos_banco', ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      if (ids.length === 0) return [];
      const parcelas: ReembolsoParcela[] = [];
      for (let idFrom = 0; idFrom < ids.length; idFrom += QUERY_PAGE_SIZE) {
        const desembolsoIds = ids.slice(idFrom, idFrom + QUERY_PAGE_SIZE);
        for (let from = 0; ; from += QUERY_PAGE_SIZE) {
          const { data, error } = await supabase
            .from('reembolso_parcelas')
            .select('*')
            .in('desembolso_id', desembolsoIds)
            .order('numero_parcela')
            .order('id')
            .range(from, from + QUERY_PAGE_SIZE - 1);
          if (error) throw error;
          parcelas.push(...(data ?? []));
          if ((data ?? []).length < QUERY_PAGE_SIZE) break;
        }
      }
      const parcelaIds = parcelas.map(item => item.id);
      const pagamentos: ReembolsoPagamento[] = [];
      for (let from = 0; from < parcelaIds.length; from += QUERY_PAGE_SIZE) {
        const batchIds = parcelaIds.slice(from, from + QUERY_PAGE_SIZE);
        for (let pageFrom = 0; ; pageFrom += QUERY_PAGE_SIZE) {
          const { data, error } = await supabase
            .from('reembolso_pagamentos')
            .select('*')
            .in('parcela_id', batchIds)
            .order('id')
            .range(pageFrom, pageFrom + QUERY_PAGE_SIZE - 1);
          if (error) throw error;
          pagamentos.push(...(data ?? []));
          if ((data ?? []).length < QUERY_PAGE_SIZE) break;
        }
      }
      return parcelas.map(parcela => ({
        ...parcela,
        pagamentos: pagamentos.filter(item => item.parcela_id === parcela.id),
      }));
    },
  });
}

export function useMeusDesembolsosComReembolsos() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['meus_desembolsos_reembolsos', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: desembolsos, error: desembolsosError } = await supabase
        .from('desembolsos')
        .select('*')
        .eq('beneficiario_user_id', user!.id)
        .order('created_at', { ascending: false });
      if (desembolsosError) throw desembolsosError;
      const ids = (desembolsos ?? []).map(item => item.id);
      const decisaoIds = (desembolsos ?? [])
        .map(item => item.decisao_id)
        .filter((id): id is string => !!id);
      const { data: decisoes, error: decisoesError } = decisaoIds.length
        ? await supabase
          .from('credito_decisoes')
          .select('id,prazo_meses,taxa_juro,taxa_juro_periodo,valor_aprovado')
          .in('id', decisaoIds)
        : { data: [], error: null };
      if (decisoesError) throw decisoesError;
      const { data: parcelas, error: parcelasError } = ids.length
        ? await supabase.from('reembolso_parcelas').select('*').in('desembolso_id', ids).order('numero_parcela')
        : { data: [], error: null };
      if (parcelasError) throw parcelasError;
      const parcelaIds = (parcelas ?? []).map(item => item.id);
      const { data: pagamentos, error: pagamentosError } = parcelaIds.length
        ? await supabase.from('reembolso_pagamentos').select('*').in('parcela_id', parcelaIds)
        : { data: [], error: null };
      if (pagamentosError) throw pagamentosError;
      return (desembolsos ?? []).map(disbursement => ({
        ...disbursement,
        condicoes: decisoes?.find(decisao => decisao.id === disbursement.decisao_id) ?? null,
        parcelas: (parcelas ?? [])
          .filter(parcela => parcela.desembolso_id === disbursement.id)
          .map(parcela => ({
            ...parcela,
            pagamentos: (pagamentos ?? []).filter(pagamento => pagamento.parcela_id === parcela.id),
          })),
      }));
    },
  });
}

export function useRegistarCronogramaReembolso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      desembolsoId: string;
      parcelas: { data_vencimento: string; valor_capital: number; valor_juros: number }[];
    }) => {
      const { error } = await supabase.rpc('registar_cronograma_reembolso', {
        _desembolso_id: input.desembolsoId,
        _parcelas: input.parcelas,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reembolsos_banco'] });
      qc.invalidateQueries({ queryKey: ['meus_desembolsos_reembolsos'] });
      qc.invalidateQueries({ queryKey: ['papel_eventos'] });
      toast.success('Calendário contratual registado.');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSubmeterComprovativoReembolso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      parcelaId: string;
      pagamentoId: string;
      valor: number;
      comprovativoPath: string;
      notas?: string;
    }) => {
      const { error } = await supabase.rpc('submeter_comprovativo_reembolso', {
        _parcela_id: input.parcelaId,
        _pagamento_id: input.pagamentoId,
        _valor: input.valor,
        _comprovativo_path: input.comprovativoPath,
        _notas: input.notas ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reembolsos_banco'] });
      qc.invalidateQueries({ queryKey: ['meus_desembolsos_reembolsos'] });
      toast.success('Comprovativo enviado para validação do financiador.');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useValidarComprovativoReembolso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { pagamentoId: string; decisao: 'confirmado' | 'rejeitado'; notas?: string }) => {
      const { error } = await supabase.rpc('validar_comprovativo_reembolso', {
        _pagamento_id: input.pagamentoId,
        _decisao: input.decisao,
        _notas: input.notas ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reembolsos_banco'] });
      qc.invalidateQueries({ queryKey: ['meus_desembolsos_reembolsos'] });
      qc.invalidateQueries({ queryKey: ['papel_eventos'] });
      toast.success('Comprovativo revisto.');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useActualizarDesembolso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: string }) => {
      const { error } = await supabase
        .from('desembolsos')
        .update(estado === 'pago'
          ? { estado, pago_em: new Date().toISOString() }
          : { estado })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['desembolsos_banco'] });
      qc.invalidateQueries({ queryKey: ['papel_eventos'] });
      toast.success('Estado actualizado e registado na Aptus.');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useGiroEventos(bancoId?: string) {
  return useQuery({
    queryKey: ['papel_eventos', bancoId],
    enabled: !!bancoId,
    queryFn: async () => {
      const eventos = [];
      for (let from = 0; ; from += QUERY_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('papel_eventos')
          .select('*')
          .eq('banco_id', bancoId!)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + QUERY_PAGE_SIZE - 1);
        if (error) throw error;
        eventos.push(...(data ?? []));
        if ((data ?? []).length < QUERY_PAGE_SIZE) return eventos;
      }
    },
  });
}
