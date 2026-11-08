import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

export interface SeguroPedido {
  id: string;
  user_id: string;
  empresa_id: string | null;
  tipo: string;
  valor_seguro: number;
  num_trabalhadores: number;
  actividade: string | null;
  contacto: string | null;
  notas: string | null;
  estado: string;
  seguradora_id: string | null;
  partilha_autorizada: boolean;
  empresa_nome: string | null;
  empresa_nif: string | null;
  proposta_valor: number | null;
  notas_seguradora: string | null;
  created_at: string;
}

export interface SeguradoraParceira {
  id: string;
  nome: string;
  produtos: string[];
}

export interface NovoSeguroPedido {
  tipo: string;
  valor_seguro: number;
  num_trabalhadores: number;
  actividade: string | null;
  contacto: string | null;
  notas: string | null;
  empresa_id: string | null;
  seguradora_id: string;
  partilha_autorizada: true;
  empresa_nome: string | null;
  empresa_nif: string | null;
}

const SEGURO_SHARE_VERSION = '2026-11-08-v1';

export function useSeguradorasAtivas() {
  return useQuery({
    queryKey: ['seguradoras_activas'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('seguradoras_parceiras')
        .select('id,nome,produtos')
        .eq('ativo', true)
        .eq('licenca_verificada', true)
        .order('nome');
      if (error) throw error;
      return (data ?? []) as SeguradoraParceira[];
    },
  });
}

export function useSegurosPedidos() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['seguros_pedidos', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seguros_pedidos' as never)
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SeguroPedido[];
    },
  });
}

export function useCriarSeguroPedido() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: NovoSeguroPedido) => {
      const { data: pedido, error } = await (supabase as any)
        .from('seguros_pedidos' as never)
        .insert({ ...values, user_id: user!.id, partilha_autorizada: false })
        .select('id')
        .single();
      if (error) throw error;
      const { error: consentError } = await (supabase as any).rpc('record_giro_insurance_consent', {
        _request_id: pedido.id,
        _granted: true,
        _document_version: SEGURO_SHARE_VERSION,
      });
      if (consentError) throw new Error(`O pedido foi criado, mas não ficou partilhado: ${consentError.message}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['seguros_pedidos'] });
      toast.success('Pedido de seguro enviado. Entramos em contacto em breve.');
    },
    onError: (e: Error) => {
      qc.invalidateQueries({ queryKey: ['seguros_pedidos'] });
      toast.error(e.message);
    },
  });
}

export function useRevogarPartilhaSeguro() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await (supabase as any).rpc('record_giro_insurance_consent', {
        _request_id: requestId,
        _granted: false,
        _document_version: SEGURO_SHARE_VERSION,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seguros_pedidos'] });
      toast.success('Partilha revogada. A seguradora deixa de ver o pedido.');
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useResponderSeguroPedido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      estado: 'em_contacto' | 'proposta';
      proposta_valor?: number | null;
      notas_seguradora?: string | null;
    }) => {
      const { id, ...response } = input;
      const { error } = await (supabase as any)
        .from('seguros_pedidos')
        .update(response)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seguros_pedidos'] });
      toast.success('Resposta de seguro registada.');
    },
    onError: (error: Error) => toast.error(error.message),
  });
}
