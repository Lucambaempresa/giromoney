import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useMeusDesembolsosComReembolsos, useSubmeterComprovativoReembolso } from '@/hooks/useBanco';
import { formatCurrency, formatDate } from '@/lib/format';
import { Banknote, CalendarClock, CircleCheck, CircleX, FileText, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const estadoLabel: Record<string, string> = {
  pendente: 'Pendente',
  em_validacao: 'Em validação',
  paga: 'Paga',
  aguarda_validacao: 'A aguardar validação',
  confirmado: 'Confirmado',
  rejeitado: 'Rejeitado',
};

const estadoClass: Record<string, string> = {
  pendente: 'bg-muted text-muted-foreground',
  em_validacao: 'bg-warning/15 text-warning-foreground',
  paga: 'bg-primary/15 text-primary-ink',
  aguarda_validacao: 'bg-warning/15 text-warning-foreground',
  confirmado: 'bg-primary/15 text-primary-ink',
  rejeitado: 'bg-destructive/15 text-destructive',
};

const periodoJuroLabel: Record<string, string> = {
  mensal: 'mensal',
  anual: 'anual',
  flat: 'flat',
  outro: 'conforme contrato',
  sem_juros: 'sem juros',
};

export default function Dinheiro() {
  const { user } = useAuth();
  const { data: desembolsos = [], isLoading, isError } = useMeusDesembolsosComReembolsos();
  const submeterComprovativo = useSubmeterComprovativoReembolso();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [ficheiros, setFicheiros] = useState<Record<string, File | undefined>>({});
  const [aEnviar, setAEnviar] = useState<string | null>(null);

  const enviarComprovativo = async (parcelaId: string) => {
    const file = ficheiros[parcelaId];
    const value = Number((valores[parcelaId] ?? '').replace(/\s/g, '').replace(',', '.'));
    if (!file || !Number.isFinite(value) || value <= 0) {
      toast.error('Indica o valor pago e escolhe o comprovativo em PDF, JPG ou PNG.');
      return;
    }

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const contentType = FILE_TYPES[extension];
    if (!contentType || file.size === 0 || file.size > MAX_FILE_SIZE) {
      toast.error('O comprovativo deve ser PDF, JPG ou PNG e não pode exceder 10 MB.');
      return;
    }

    const pagamentoId = crypto.randomUUID();
    const safeName = file.name.replace(/[^\w.-]/g, '_');
    const path = `${user!.id}/reembolsos/${pagamentoId}/${safeName}`;
    setAEnviar(parcelaId);
    const { error: uploadError } = await supabase.storage
      .from('documentos-adicionais')
      .upload(path, file, { contentType, upsert: false });
    if (uploadError) {
      setAEnviar(null);
      toast.error(`Não foi possível carregar o comprovativo: ${uploadError.message}`);
      return;
    }

    try {
      await submeterComprovativo.mutateAsync({
        parcelaId,
        pagamentoId,
        valor: value,
        comprovativoPath: path,
        notas: notas[parcelaId],
      });
      setValores(current => ({ ...current, [parcelaId]: '' }));
      setNotas(current => ({ ...current, [parcelaId]: '' }));
      setFicheiros(current => ({ ...current, [parcelaId]: undefined }));
    } catch {
      const { error: cleanupError } = await supabase.storage
        .from('documentos-adicionais')
        .remove([path]);
      if (cleanupError) {
        console.error('Could not remove unreferenced repayment proof', cleanupError);
        toast.error('O envio do comprovativo falhou e não foi possível limpar o ficheiro. Contacta o suporte.');
      }
    } finally {
      setAEnviar(null);
    }
  };

  return (
    <MainLayout
      title="Dinheiro"
      description="Acompanha os desembolsos, as prestações do contrato e os comprovativos de reembolso."
    >
      <div className="space-y-5">
        <p className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
          A Aptus regista e acompanha o que tu e o financiador submetem. Não decide o crédito, não calcula juros e não movimenta dinheiro. Confirma os valores e as datas no contrato.
        </p>

        {isLoading ? (
          <div className="flex justify-center py-12" role="status" aria-label="A carregar desembolsos">
            <Loader2 className="h-6 w-6 animate-spin text-primary-ink" aria-hidden="true" />
          </div>
        ) : isError ? (
          <p className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
            Não foi possível carregar os teus desembolsos. Actualiza a página ou tenta novamente mais tarde.
          </p>
        ) : desembolsos.length === 0 ? (
          <section className="rounded-2xl border border-dashed p-8 text-center">
            <Banknote className="mx-auto h-8 w-8 text-primary-ink" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold">Ainda não há desembolsos registados</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Quando um financiador registar um desembolso, vais poder acompanhar aqui o calendário e os comprovativos.
            </p>
          </section>
        ) : desembolsos.map(desembolso => (
          <article key={desembolso.id} className="space-y-4 rounded-2xl border bg-card p-5">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Desembolso registado</p>
                <h2 className="font-display text-xl font-semibold">{formatCurrency(Number(desembolso.valor))}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pedido {desembolso.pedido_id.slice(0, 8)} · {desembolso.pago_em ? formatDate(desembolso.pago_em) : 'Data de pagamento por registar'}
                </p>
              </div>
              <Badge variant="secondary" className={estadoClass[desembolso.estado] ?? ''}>
                {estadoLabel[desembolso.estado] ?? desembolso.estado.replace(/_/g, ' ')}
              </Badge>
            </header>

            {desembolso.condicoes && (
              <section className="grid gap-3 rounded-2xl bg-muted/40 p-4 text-sm sm:grid-cols-3" aria-label="Condições do contrato">
                <p><span className="text-muted-foreground">Valor aprovado:</span> {formatCurrency(Number(desembolso.condicoes.valor_aprovado ?? desembolso.valor))}</p>
                <p><span className="text-muted-foreground">Prazo:</span> {desembolso.condicoes.prazo_meses ?? '—'} meses</p>
                <p><span className="text-muted-foreground">Taxa do contrato:</span> {desembolso.condicoes.taxa_juro ?? '—'}% {periodoJuroLabel[desembolso.condicoes.taxa_juro_periodo ?? ''] ?? ''}</p>
              </section>
            )}

            {!desembolso.pago_em && (
              <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
                O financiador ainda não registou este desembolso como pago. O calendário de reembolso aparece depois desse registo.
              </p>
            )}

            {desembolso.parcelas.length === 0 && desembolso.pago_em && (
              <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
                O financiador ainda não registou o calendário de prestações conforme o contrato.
              </p>
            )}

            {desembolso.parcelas.length > 0 && (
              <section className="space-y-3" aria-label={`Prestações do pedido ${desembolso.pedido_id.slice(0, 8)}`}>
                <h3 className="text-sm font-semibold">Calendário contratual</h3>
                {desembolso.parcelas.map(parcela => {
                  const pagamentoPendente = parcela.pagamentos.some(pagamento => pagamento.estado === 'aguarda_validacao');
                  const restantes = Math.max(
                    0,
                    Number(parcela.valor_total) - parcela.pagamentos
                      .filter(pagamento => pagamento.estado === 'confirmado')
                      .reduce((sum, pagamento) => sum + Number(pagamento.valor), 0),
                  );
                  return (
                    <div key={parcela.id} className="space-y-3 rounded-2xl border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">Prestação {parcela.numero_parcela}</p>
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            Vencimento {formatDate(parcela.data_vencimento)}
                          </p>
                        </div>
                        <Badge variant="secondary" className={estadoClass[parcela.estado] ?? ''}>
                          {estadoLabel[parcela.estado] ?? parcela.estado.replace(/_/g, ' ')}
                        </Badge>
                      </div>

                      <div className="grid gap-2 rounded-xl bg-muted/40 p-3 text-sm sm:grid-cols-3">
                        <p><span className="text-muted-foreground">Capital:</span> {formatCurrency(Number(parcela.valor_capital))}</p>
                        <p><span className="text-muted-foreground">Juros do contrato:</span> {formatCurrency(Number(parcela.valor_juros))}</p>
                        <p className="font-semibold"><span className="text-muted-foreground">Total:</span> {formatCurrency(Number(parcela.valor_total))}</p>
                      </div>

                      {parcela.pagamentos.map(pagamento => (
                        <div key={pagamento.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                          <div>
                            <p className="text-sm font-medium">{formatCurrency(Number(pagamento.valor))}</p>
                            <p className="text-xs text-muted-foreground">
                              Enviado em {formatDate(pagamento.submetido_em)} · {estadoLabel[pagamento.estado] ?? pagamento.estado}
                            </p>
                            {pagamento.notas_financiador && (
                              <p className="mt-1 text-xs text-muted-foreground">Nota do financiador: {pagamento.notas_financiador}</p>
                            )}
                          </div>
                          {pagamento.estado === 'confirmado' ? (
                            <CircleCheck className="h-5 w-5 text-primary-ink" aria-label="Pagamento confirmado" />
                          ) : pagamento.estado === 'rejeitado' ? (
                            <CircleX className="h-5 w-5 text-destructive" aria-label="Pagamento rejeitado" />
                          ) : (
                            <FileText className="h-5 w-5 text-muted-foreground" aria-label="Comprovativo em validação" />
                          )}
                        </div>
                      ))}

                      {parcela.estado !== 'paga' && !pagamentoPendente && restantes > 0 && (
                        <div className="space-y-3 rounded-xl border border-primary/20 p-3">
                          <h4 className="text-sm font-semibold">Enviar comprovativo de pagamento</h4>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor={`valor-reembolso-${parcela.id}`}>Valor pago (Kz)</Label>
                              <Input
                                id={`valor-reembolso-${parcela.id}`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={valores[parcela.id] ?? ''}
                                onChange={event => setValores(current => ({ ...current, [parcela.id]: event.target.value }))}
                                aria-describedby={`saldo-reembolso-${parcela.id}`}
                              />
                              <p id={`saldo-reembolso-${parcela.id}`} className="text-xs text-muted-foreground">
                                Saldo por confirmar: {formatCurrency(restantes)}
                              </p>
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor={`comprovativo-${parcela.id}`}>Comprovativo (PDF, JPG ou PNG)</Label>
                              <Input
                                id={`comprovativo-${parcela.id}`}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                onChange={event => setFicheiros(current => ({ ...current, [parcela.id]: event.target.files?.[0] }))}
                              />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`nota-reembolso-${parcela.id}`}>Nota (opcional)</Label>
                            <Textarea
                              id={`nota-reembolso-${parcela.id}`}
                              value={notas[parcela.id] ?? ''}
                              onChange={event => setNotas(current => ({ ...current, [parcela.id]: event.target.value }))}
                              rows={2}
                            />
                          </div>
                          <Button
                            onClick={() => enviarComprovativo(parcela.id)}
                            disabled={aEnviar === parcela.id || submeterComprovativo.isPending}
                          >
                            {aEnviar === parcela.id ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
                            )}
                            Enviar comprovativo
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </article>
        ))}
      </div>
    </MainLayout>
  );
}
