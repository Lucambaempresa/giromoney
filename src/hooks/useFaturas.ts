import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { Cliente } from './useClientes';
import type { Produto } from './useProdutos';
import type { TipoDocumentoAGT } from '@/lib/agt-constants';

export interface ItemFatura {
  id: string;
  fatura_id: string;
  produto_id: string;
  produto?: Produto;
  quantidade: number;
  preco_unitario: number;
  desconto: number;
  taxa_iva: number;
  subtotal: number;
  valor_iva: number;
  total: number;
  tax_exemption_code?: string | null;
  tax_exemption_reason?: string | null;
  created_at: string;
}

export interface Fatura {
  id: string;
  user_id: string;
  numero: string;
  serie: string;
  tipo: TipoDocumentoAGT;
  estado: 'rascunho' | 'emitida' | 'paga' | 'anulada' | 'vencida';
  cliente_id: string;
  cliente?: Cliente;
  data_emissao: string;
  data_vencimento: string;
  data_pagamento?: string;
  subtotal: number;
  total_iva: number;
  total: number;
  observacoes?: string;
  metodo_pagamento?: string;
  referencia_pagamento?: string;
  qr_code?: string;
  assinatura_digital?: string;
  signature_hash?: string;
  buyer_user_id?: string;
  buyer_faktura_id?: string;
  certificate_number?: string;
  // AGT 312/18
  hash_doc?: string;
  hash_extracto?: string;
  hash_anterior?: string;
  periodo_contabilistico?: string;
  system_entry_date?: string;
  desconto_global?: number;
  desconto_global_valor?: number;
  moeda?: string;
  taxa_cambio?: number;
  order_reference_id?: string;
  order_reference_numero?: string;
  guia_morada_carga?: string;
  guia_morada_descarga?: string;
  guia_matricula_viatura?: string;
  guia_data_transporte?: string;
  periodo_global_inicio?: string;
  periodo_global_fim?: string;
  incluir_saft?: boolean;
  itens?: ItemFatura[];
  created_at: string;
  updated_at: string;
}

export interface FaturaInput {
  empresa_id: string;
  tipo: Fatura['tipo'];
  cliente_id: string;
  data_emissao: string;
  data_vencimento: string;
  observacoes?: string;
  metodo_pagamento?: string;
  buyer_user_id?: string;
  buyer_faktura_id?: string;
  // AGT 312/18 — optional
  desconto_global?: number;
  moeda?: string;
  taxa_cambio?: number;
  order_reference_id?: string;
  order_reference_numero?: string;
  guia_morada_carga?: string;
  guia_morada_descarga?: string;
  guia_matricula_viatura?: string;
  guia_data_transporte?: string;
  periodo_global_inicio?: string;
  periodo_global_fim?: string;
  itens: Array<{
    produto_id: string;
    quantidade: number;
    preco_unitario: number;
    desconto: number;
    taxa_iva: number;
    subtotal: number;
    valor_iva: number;
    total: number;
    tax_exemption_code?: string;
    tax_exemption_reason?: string;
  }>;
}

export function useFaturas() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['faturas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('faturas')
        .select(`
          *,
          cliente:clientes(*)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as Fatura[];
    },
    enabled: !!user,
  });
}

export function useFatura(id: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['faturas', id],
    queryFn: async () => {
      const { data: fatura, error: faturaError } = await supabase
        .from('faturas')
        .select(`
          *,
          cliente:clientes(*)
        `)
        .eq('id', id)
        .single();

      if (faturaError) throw faturaError;

      const { data: itens, error: itensError } = await supabase
        .from('itens_fatura')
        .select(`
          *,
          produto:produtos(*)
        `)
        .eq('fatura_id', id);

      if (itensError) throw itensError;

      return { ...fatura, itens } as Fatura;
    },
    enabled: !!user && !!id,
  });
}

export function useCreateFatura() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: FaturaInput) => {
      if (!user) throw new Error('Inicia sessão para emitir o documento.');
      const { data: invoiceId, error: issueError } = await supabase.rpc('issue_agt_document', {
        _empresa_id: input.empresa_id,
        _document: {
          tipo: input.tipo,
          cliente_id: input.cliente_id,
          data_emissao: input.data_emissao,
          data_vencimento: input.data_vencimento,
          observacoes: input.observacoes ?? null,
          metodo_pagamento: input.metodo_pagamento ?? null,
          buyer_user_id: input.buyer_user_id ?? null,
          buyer_faktura_id: input.buyer_faktura_id ?? null,
          desconto_global: input.desconto_global ?? 0,
          moeda: input.moeda ?? 'AOA',
          taxa_cambio: input.taxa_cambio ?? 1,
          order_reference_id: input.order_reference_id ?? null,
          order_reference_numero: input.order_reference_numero ?? null,
          guia_morada_carga: input.guia_morada_carga ?? null,
          guia_morada_descarga: input.guia_morada_descarga ?? null,
          guia_matricula_viatura: input.guia_matricula_viatura ?? null,
          guia_data_transporte: input.guia_data_transporte ?? null,
          periodo_global_inicio: input.periodo_global_inicio ?? null,
          periodo_global_fim: input.periodo_global_fim ?? null,
        },
        _items: input.itens.map(item => ({
          produto_id: item.produto_id,
          quantidade: item.quantidade,
          desconto: item.desconto,
          tax_exemption_code: item.tax_exemption_code ?? null,
          tax_exemption_reason: item.tax_exemption_reason ?? null,
        })),
      });

      if (issueError) throw issueError;
      if (!invoiceId) throw new Error('O servidor não devolveu a identificação do documento emitido.');

      const { data: fatura, error: fetchError } = await supabase
        .from('faturas')
        .select('*')
        .eq('id', invoiceId)
        .single();
      if (fetchError) throw fetchError;
      return fatura as Fatura;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['faturas'] });
      toast.success('Documento criado com sucesso.');
    },
    onError: (error: Error) => {
      toast.error('Erro ao criar documento: ' + error.message);
    },
  });
}

export function useUpdateFaturaEstado() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, estado, data_pagamento }: { id: string; estado: Fatura['estado']; data_pagamento?: string }) => {
      const updateData: Record<string, unknown> = { estado };
      if (data_pagamento) {
        updateData.data_pagamento = data_pagamento;
      }

      const { data, error } = await supabase
        .from('faturas')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['faturas'] });
      toast.success('Estado da fatura atualizado!');
    },
    onError: (error: Error) => {
      toast.error('Erro ao atualizar fatura: ' + error.message);
    },
  });
}

export function useDashboardStats() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const currentDate = new Date();
      const currentMonth = currentDate.getMonth() + 1;
      const currentYear = currentDate.getFullYear();
      const firstDayOfMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`;
      const firstDayOfYear = `${currentYear}-01-01`;

      // Previous month
      const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
      const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
      const firstDayPrevMonth = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const lastDayPrevMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`;

      // Get all faturas
      const { data: faturas, error } = await supabase
        .from('faturas')
        .select('*')
        .neq('estado', 'anulada');

      if (error) throw error;

      // Get clientes count
      const { count: totalClientes } = await supabase
        .from('clientes')
        .select('*', { count: 'exact', head: true });

      const faturasArray = faturas || [];

      // Calculate stats
      const faturasEmitidas = faturasArray.filter(f => f.estado === 'emitida').length;
      const faturasPendentes = faturasArray.filter(f => f.estado === 'emitida').length;
      const faturasVencidas = faturasArray.filter(f => 
        f.estado === 'emitida' && new Date(f.data_vencimento) < currentDate
      ).length;

      const faturasMes = faturasArray.filter(f => f.data_emissao >= firstDayOfMonth);
      const faturasMesAnterior = faturasArray.filter(f => f.data_emissao >= firstDayPrevMonth && f.data_emissao < lastDayPrevMonth);
      const faturasAno = faturasArray.filter(f => f.data_emissao >= firstDayOfYear);

      const faturacaoMensal = faturasMes.reduce((sum, f) => sum + Number(f.total), 0);
      const faturacaoMesAnterior = faturasMesAnterior.reduce((sum, f) => sum + Number(f.total), 0);
      const faturacaoAnual = faturasAno.reduce((sum, f) => sum + Number(f.total), 0);
      const ivaMensal = faturasMes.reduce((sum, f) => sum + Number(f.total_iva), 0);
      const ivaAnual = faturasAno.reduce((sum, f) => sum + Number(f.total_iva), 0);

      // Trend calculation
      const trendPercentage = faturacaoMesAnterior > 0
        ? Math.round(((faturacaoMensal - faturacaoMesAnterior) / faturacaoMesAnterior) * 100)
        : faturacaoMensal > 0 ? 100 : 0;

      return {
        faturacaoMensal,
        faturacaoAnual,
        faturacaoMesAnterior,
        trendPercentage,
        ivaMensal,
        ivaAnual,
        totalClientes: totalClientes || 0,
        faturasEmitidas,
        faturasPendentes,
        faturasVencidas,
      };
    },
    enabled: !!user,
  });
}
