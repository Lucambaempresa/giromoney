import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AuditRow {
  id: string;
  data: string;
  categoria: 'Evento' | 'Decisão' | 'Desembolso';
  tipo: string;
  pme: string;
  banco: string;
  valor: number | null;
  estado: string;
  detalhe: string;
}

interface NameMaps {
  pmes: Record<string, string>;
  bancos: Record<string, string>;
}

type PageResponse<T> = { data: T[] | null; error: { message: string } | null };
const PAGE_SIZE = 500;

async function carregarTodasAsPaginas<T>(
  carregar: (from: number, to: number) => PromiseLike<PageResponse<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await carregar(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) return rows;
  }
}

async function carregarNomes(userIds: string[], bancoIds: string[]): Promise<NameMaps> {
  const pmes: Record<string, string> = {};
  const bancos: Record<string, string> = {};

  for (let from = 0; from < userIds.length; from += PAGE_SIZE) {
    const ids = userIds.slice(from, from + PAGE_SIZE);
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, nome, instituicao_nome')
      .in('user_id', ids);
    if (error) throw error;
    (data ?? []).forEach(profile => {
      pmes[profile.user_id] = profile.instituicao_nome || profile.nome || profile.user_id.slice(0, 8);
    });
  }
  for (let from = 0; from < bancoIds.length; from += PAGE_SIZE) {
    const ids = bancoIds.slice(from, from + PAGE_SIZE);
    const { data, error } = await supabase
      .from('bancos_parceiros')
      .select('id, nome')
      .in('id', ids);
    if (error) throw error;
    (data ?? []).forEach(b => { bancos[b.id] = b.nome; });
  }
  return { pmes, bancos };
}

export function useAuditoria() {
  return useQuery({
    queryKey: ['auditoria'],
    queryFn: async (): Promise<AuditRow[]> => {
      const [eventos, decisoes, desembolsos] = await Promise.all([
        carregarTodasAsPaginas((from, to) => supabase
          .from('papel_eventos').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        carregarTodasAsPaginas((from, to) => supabase
          .from('credito_decisoes').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        carregarTodasAsPaginas((from, to) => supabase
          .from('desembolsos').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
      ]);

      const pedidoIds = [...new Set([
        ...decisoes.map(decisao => decisao.pedido_id),
        ...eventos.map(evento => evento.pedido_id),
        ...desembolsos.map(desembolso => desembolso.pedido_id),
      ].filter((id): id is string => !!id))];
      const pedidos: { id: string; user_id: string; valor_solicitado: number; finalidade: string | null }[] = [];
      for (let from = 0; from < pedidoIds.length; from += PAGE_SIZE) {
        const ids = pedidoIds.slice(from, from + PAGE_SIZE);
        const { data, error } = await supabase
          .from('pedidos_credito')
          .select('id, user_id, valor_solicitado, finalidade')
          .in('id', ids);
        if (error) throw error;
        pedidos.push(...(data ?? []));
      }
      const pedidosPorId = new Map(pedidos.map(pedido => [pedido.id, pedido]));

      const userIds = new Set<string>();
      const bancoIds = new Set<string>();
      eventos.forEach(e => {
        if (e.empresa_user_id) userIds.add(e.empresa_user_id);
        if (e.banco_id) bancoIds.add(e.banco_id);
      });
      decisoes.forEach(d => { if (d.banco_id) bancoIds.add(d.banco_id); });
      desembolsos.forEach(d => {
        if (d.beneficiario_user_id) userIds.add(d.beneficiario_user_id);
        if (d.banco_id) bancoIds.add(d.banco_id);
      });
      pedidos.forEach(p => userIds.add(p.user_id));

      const nomes = await carregarNomes([...userIds], [...bancoIds]);
      const pmeNome = (id?: string | null) => (id ? nomes.pmes[id] ?? id.slice(0, 8) : '—');
      const bancoNome = (id?: string | null) => (id ? nomes.bancos[id] ?? id.slice(0, 8) : '—');

      const rows: AuditRow[] = [];

      eventos.forEach(e => {
        const payload = (e.payload ?? {}) as Record<string, unknown>;
        rows.push({
          id: `ev-${e.id}`,
          data: e.created_at,
          categoria: 'Evento',
          tipo: e.tipo,
          pme: pmeNome(e.empresa_user_id),
          banco: bancoNome(e.banco_id),
          valor: typeof payload.valor === 'number' ? payload.valor
            : typeof payload.valor_aprovado === 'number' ? payload.valor_aprovado : null,
          estado: String(payload.estado ?? payload.decisao ?? '—'),
          detalhe: String(payload.observacoes ?? payload.iban ?? ''),
        });
      });

      decisoes.forEach(d => {
        const p = pedidosPorId.get(d.pedido_id);
        rows.push({
          id: `dec-${d.id}`,
          data: d.created_at,
          categoria: 'Decisão',
          tipo: `Decisão de crédito · ${d.decisao}`,
          pme: pmeNome(p?.user_id),
          banco: bancoNome(d.banco_id),
          valor: d.valor_aprovado !== null ? Number(d.valor_aprovado) : null,
          estado: d.decisao,
          detalhe: [d.observacoes, d.prazo_meses ? `${d.prazo_meses} meses` : null, d.taxa_juro ? `${d.taxa_juro}%` : null]
            .filter(Boolean).join(' · '),
        });
      });

      desembolsos.forEach(d => {
        rows.push({
          id: `des-${d.id}`,
          data: d.created_at,
          categoria: 'Desembolso',
          tipo: 'Desembolso',
          pme: pmeNome(d.beneficiario_user_id),
          banco: bancoNome(d.banco_id),
          valor: Number(d.valor),
          estado: d.estado,
          detalhe: [d.referencia, d.iban_destino, d.banco_destino].filter(Boolean).join(' · '),
        });
      });

      return rows.sort((a, b) => (a.data < b.data ? 1 : -1));
    },
  });
}
