import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { useEmpresa } from '@/hooks/useCredito';

export function useConvertProforma() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: empresa } = useEmpresa();

  return useMutation({
    mutationFn: async (proformaId: string) => {
      if (!user) throw new Error('Não autenticado');

      const { data: proforma, error: pErr } = await supabase
        .from('faturas')
        .select('*, cliente:clientes(*)')
        .eq('id', proformaId)
        .single();
      if (pErr) throw pErr;
      if (proforma.tipo !== 'proforma') throw new Error('Documento não é uma proforma');

      if (!empresa) throw new Error('Regista a empresa emitente antes de converter a proforma.');
      const agora = new Date();
      agora.setMinutes(agora.getMinutes() - agora.getTimezoneOffset());
      const dataEmissao = agora.toISOString().slice(0, 10);
      const dataVencimento = proforma.data_vencimento < dataEmissao
        ? dataEmissao
        : proforma.data_vencimento;
      const observacoesOrigem = (proforma.observacoes || '')
        .replace(/^DOCUMENTO PROFORMA\s*[–-]\s*NÃO VÁLIDO COMO DOCUMENTO FISCAL\s*\n?/i, '')
        .trim();

      const { data: invoiceId, error: issueError } = await supabase
        .rpc('issue_agt_document', {
          _empresa_id: empresa.id,
          _document: {
            tipo: 'fatura',
            cliente_id: proforma.cliente_id,
            data_emissao: dataEmissao,
            data_vencimento: dataVencimento,
            observacoes: `Convertida da proforma ${proforma.numero}${observacoesOrigem ? `\n${observacoesOrigem}` : ''}`,
            metodo_pagamento: proforma.metodo_pagamento,
            moeda: proforma.moeda || 'AOA',
            taxa_cambio: proforma.taxa_cambio || 1,
            proforma_id: proforma.id,
          },
          _items: [],
        });
      if (issueError) throw issueError;
      if (!invoiceId) throw new Error('O servidor não devolveu a identificação da fatura.');

      const { data: fatura, error: fErr } = await supabase
        .from('faturas')
        .select()
        .eq('id', invoiceId)
        .single();
      if (fErr) throw fErr;

      return { proforma, fatura };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['faturas'] });
      queryClient.invalidateQueries({ queryKey: ['proforma-conversions', data.proforma.id] });
      toast.success(`Proforma convertida em fatura ${data.fatura.numero}!`);
    },
    onError: (error: Error) => {
      toast.error('Erro ao converter proforma: ' + error.message);
    },
  });
}

export function useProformaConversions(proformaId?: string) {
  return useQuery({
    queryKey: ['proforma-conversions', proformaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proforma_conversions')
        .select('*')
        .eq('proforma_id', proformaId!);
      if (error) throw error;
      return data;
    },
    enabled: !!proformaId,
  });
}
