import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useSegurosPedidos, useCriarSeguroPedido, useResponderSeguroPedido, useSeguradorasAtivas, useRevogarPartilhaSeguro } from '@/hooks/useSeguros';
import { useEmpresa } from '@/hooks/useCredito';
import { formatCurrency, formatDate } from '@/lib/format';
import { ShieldCheck, Loader2, Send, HeartPulse, Truck, Flame, Users } from 'lucide-react';

const TIPOS = [
  { value: 'multirriscos', label: 'Multirriscos comercial', icon: Flame,
    desc: 'Incêndio, roubo, danos por água e responsabilidade civil no teu estabelecimento.' },
  { value: 'acidentes_trabalho', label: 'Acidentes de trabalho', icon: Users,
    desc: 'Obrigatório para empresas com trabalhadores por conta de outrem.' },
  { value: 'saude', label: 'Saúde colectiva', icon: HeartPulse,
    desc: 'Plano de saúde para a equipa, com rede de clínicas parceiras.' },
  { value: 'frota', label: 'Frota automóvel', icon: Truck,
    desc: 'Cobertura para as viaturas ao serviço da empresa.' },
  { value: 'credito', label: 'Seguro de crédito', icon: ShieldCheck,
    desc: 'Ajuda a mitigar o risco de incumprimento de clientes, sujeito à análise e às condições da seguradora.' },
];

const ESTADO_LABEL: Record<string, string> = {
  pendente: 'Em análise',
  em_contacto: 'Em contacto',
  proposta: 'Proposta emitida',
  fechado: 'Concluído',
  rejeitado: 'Recusado',
};

export default function Seguros() {
  const { data: pedidos, isLoading } = useSegurosPedidos();
  const { data: seguradoras = [] } = useSeguradorasAtivas();
  const { data: empresa } = useEmpresa();
  const { workspaceRole } = useAuth();
  const criar = useCriarSeguroPedido();
  const responder = useResponderSeguroPedido();
  const revogarPartilha = useRevogarPartilhaSeguro();
  const isSeguradora = workspaceRole === 'seguradora';
  const [propostas, setPropostas] = useState<Record<string, string>>({});
  const [notasSeguradora, setNotasSeguradora] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    tipo: 'multirriscos',
    valor_seguro: '',
    num_trabalhadores: '',
    actividade: '',
    contacto: '',
    notas: '',
    seguradora_id: '',
    partilha_autorizada: false,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.seguradora_id || !form.partilha_autorizada) {
      toast.error('Escolhe uma seguradora e autoriza a partilha dos dados deste pedido.');
      return;
    }
    criar.mutate({
      tipo: form.tipo,
      valor_seguro: Number(form.valor_seguro.replace(/\D/g, '')) || 0,
      num_trabalhadores: Number(form.num_trabalhadores.replace(/\D/g, '')) || 0,
      actividade: form.actividade.trim() || null,
      contacto: form.contacto.trim() || null,
      notas: form.notas.trim() || null,
      empresa_id: empresa?.id ?? null,
      seguradora_id: form.seguradora_id,
      partilha_autorizada: true,
      empresa_nome: empresa?.nome ?? null,
      empresa_nif: empresa?.nif ?? null,
    }, {
      onSuccess: () => setForm(f => ({ ...f, valor_seguro: '', num_trabalhadores: '', notas: '', partilha_autorizada: false })),
    });
  };

  const tipoActual = TIPOS.find(t => t.value === form.tipo);

  return (
    <MainLayout
      title="Seguros PME"
      description={isSeguradora ? 'Analisa a capacidade da empresa, o score e a atividade para propor coberturas melhor adaptadas.' : 'Pede uma proposta de seguro para a tua empresa. Usamos os dados da tua faturação para acelerar a cotação.'}
      loading={isLoading}
      maxWidth="xl"
    >
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {isSeguradora && (
          <Card className="lg:col-span-2 border-warning/30 bg-warning/10">
            <CardContent className="p-5 text-sm leading-relaxed text-muted-foreground">
              A seguradora só vê pedidos encaminhados com autorização da empresa. O score financeiro não é partilhado:
              os dados SAF-T ainda não têm validação segura no servidor.
            </CardContent>
          </Card>
        )}

        {!isSeguradora && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary-ink" /> Novo pedido de seguro
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label>Tipo de seguro *</Label>
                <Select value={form.tipo} onValueChange={v => setForm(f => ({ ...f, tipo: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {tipoActual && (
                  <p className="text-xs text-muted-foreground">{tipoActual.desc}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="seguradora">Seguradora *</Label>
                <select
                  id="seguradora"
                  value={form.seguradora_id}
                  onChange={e => setForm(f => ({ ...f, seguradora_id: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                >
                  <option value="">Escolhe uma seguradora verificada</option>
                  {seguradoras.map(seguradora => <option key={seguradora.id} value={seguradora.id}>{seguradora.nome}</option>)}
                </select>
                {seguradoras.length === 0 && <p className="text-xs text-muted-foreground">Ainda não há seguradoras verificadas disponíveis.</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Valor a segurar (AOA)</Label>
                  <Input inputMode="numeric" value={form.valor_seguro}
                         onChange={e => setForm(f => ({ ...f, valor_seguro: e.target.value }))}
                         placeholder="10000000" />
                </div>
                <div className="space-y-2">
                  <Label>Nº de trabalhadores</Label>
                  <Input inputMode="numeric" value={form.num_trabalhadores}
                         onChange={e => setForm(f => ({ ...f, num_trabalhadores: e.target.value }))}
                         placeholder="12" />
                </div>
                <div className="space-y-2">
                  <Label>Actividade da empresa</Label>
                  <Input value={form.actividade}
                         onChange={e => setForm(f => ({ ...f, actividade: e.target.value }))}
                         placeholder="Comércio a retalho" />
                </div>
                <div className="space-y-2">
                  <Label>Contacto para a cotação</Label>
                  <Input value={form.contacto}
                         onChange={e => setForm(f => ({ ...f, contacto: e.target.value }))}
                         placeholder="+244 9XX XXX XXX" />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Notas</Label>
                <Textarea rows={3} value={form.notas}
                          onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
                          placeholder="Detalhes relevantes: número de lojas, viaturas, stock médio..." />
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm leading-relaxed text-muted-foreground">
                <Checkbox
                  checked={form.partilha_autorizada}
                  onCheckedChange={checked => setForm(f => ({ ...f, partilha_autorizada: checked === true }))}
                  aria-required="true"
                />
                Autorizo a seguradora escolhida a consultar os dados deste pedido para preparar uma proposta.
              </label>

              <Button type="submit" disabled={criar.isPending || seguradoras.length === 0 || !form.partilha_autorizada}>
                {criar.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Enviar pedido
              </Button>
            </form>
          </CardContent>
        </Card>

        )}

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coberturas disponíveis</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {TIPOS.map(t => (
                <div key={t.value} className="flex gap-3 rounded-xl border border-border p-3">
                  <span className="w-9 h-9 rounded-lg bg-primary/12 flex items-center justify-center shrink-0">
                    <t.icon className="w-4 h-4 text-primary-ink" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{t.label}</p>
                    <p className="text-xs text-muted-foreground">{t.desc}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Os teus pedidos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(!pedidos || pedidos.length === 0) && (
                <p className="text-sm text-muted-foreground">{isSeguradora ? 'Ainda não recebeste pedidos autorizados.' : 'Ainda não tens pedidos de seguro.'}</p>
              )}
              {pedidos?.map(p => (
                <div key={p.id} className="space-y-3 rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      {isSeguradora && <p className="text-sm font-semibold">{p.empresa_nome || 'Empresa'}{p.empresa_nif ? ` · NIF ${p.empresa_nif}` : ''}</p>}
                      <p className="text-sm font-semibold">{TIPOS.find(t => t.value === p.tipo)?.label ?? p.tipo}</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(Number(p.valor_seguro))} · {p.num_trabalhadores} trabalhadores · {formatDate(p.created_at)}</p>
                      {p.actividade && <p className="mt-1 text-xs text-muted-foreground">Actividade: {p.actividade}</p>}
                    </div>
                    <Badge variant="secondary">{ESTADO_LABEL[p.estado] ?? p.estado}</Badge>
                  </div>
                  {!isSeguradora && (
                    <div className="flex items-center justify-between gap-3 border-t pt-3">
                      <p className="text-xs text-muted-foreground">Partilha com a seguradora: {p.partilha_autorizada ? 'activa' : 'revogada'}</p>
                      {p.partilha_autorizada && <Button size="sm" variant="outline" disabled={revogarPartilha.isPending} onClick={() => revogarPartilha.mutate(p.id)}>Revogar partilha</Button>}
                    </div>
                  )}
                  {isSeguradora && <>
                    {p.notas && <p className="text-sm text-muted-foreground">{p.notas}</p>}
                    {p.proposta_valor !== null && p.proposta_valor !== undefined && <p className="text-sm font-semibold">Proposta indicativa: {formatCurrency(Number(p.proposta_valor))}</p>}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        inputMode="numeric"
                        aria-label={`Valor da proposta para ${p.empresa_nome || 'empresa'}`}
                        placeholder="Valor da proposta (AOA)"
                        value={propostas[p.id] ?? ''}
                        onChange={e => setPropostas(state => ({ ...state, [p.id]: e.target.value }))}
                      />
                      <Input
                        aria-label={`Notas da seguradora para ${p.empresa_nome || 'empresa'}`}
                        placeholder="Condições ou próximos passos"
                        value={notasSeguradora[p.id] ?? ''}
                        onChange={e => setNotasSeguradora(state => ({ ...state, [p.id]: e.target.value }))}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={responder.isPending} onClick={() => responder.mutate({ id: p.id, estado: 'em_contacto' })}>Registar contacto</Button>
                      <Button size="sm" disabled={responder.isPending || !propostas[p.id]} onClick={() => responder.mutate({ id: p.id, estado: 'proposta', proposta_valor: Number(propostas[p.id].replace(/\D/g, '')) || 0, notas_seguradora: notasSeguradora[p.id] || null })}>Registar proposta</Button>
                    </div>
                  </>}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
