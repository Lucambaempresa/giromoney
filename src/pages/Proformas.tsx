import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCreateFatura, useFatura, useFaturas } from '@/hooks/useFaturas';
import { useConvertProforma, useProformaConversions } from '@/hooks/useProformaConversion';
import { useCreateCliente, useClientes } from '@/hooks/useClientes';
import { useCreateProduto, useProdutos } from '@/hooks/useProdutos';
import { useEmpresa } from '@/hooks/useCredito';
import { TAX_EXEMPTION_CODES } from '@/lib/agt-constants';
import { formatCurrency, formatDate } from '@/lib/format';
import { AlertCircle, FilePlus2, Loader2, Plus, Printer, ReceiptText, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface LinhaProforma {
  id: number;
  produtoId: string;
  quantidade: number;
  taxExemptionCode: string;
  taxExemptionReason: string;
}

const hoje = () => {
  const data = new Date();
  data.setMinutes(data.getMinutes() - data.getTimezoneOffset());
  return data.toISOString().slice(0, 10);
};

const dataValidadeInicial = () => {
  const data = new Date();
  data.setDate(data.getDate() + 14);
  data.setMinutes(data.getMinutes() - data.getTimezoneOffset());
  return data.toISOString().slice(0, 10);
};

const dataLegivel = (value: string) => formatDate(new Date(`${value}T12:00:00`));

export default function Proformas() {
  const { data: empresa } = useEmpresa();
  const clientesQuery = useClientes();
  const produtosQuery = useProdutos();
  const faturasQuery = useFaturas();
  const criarCliente = useCreateCliente();
  const criarProduto = useCreateProduto();
  const criarProforma = useCreateFatura();
  const converterProforma = useConvertProforma();
  const [clienteId, setClienteId] = useState('');
  const [dataEmissao, setDataEmissao] = useState(hoje);
  const [dataValidade, setDataValidade] = useState(dataValidadeInicial);
  const [observacoes, setObservacoes] = useState('');
  const [linhas, setLinhas] = useState<LinhaProforma[]>([{ id: 0, produtoId: '', quantidade: 1, taxExemptionCode: '', taxExemptionReason: '' }]);
  const [proximaLinhaId, setProximaLinhaId] = useState(1);
  const [proformaSeleccionada, setProformaSeleccionada] = useState('');
  const [clienteDialog, setClienteDialog] = useState(false);
  const [produtoDialog, setProdutoDialog] = useState(false);
  const [clienteForm, setClienteForm] = useState({ nome: '', nif: '', endereco: '', telefone: '', email: '' });
  const [produtoForm, setProdutoForm] = useState({
    codigo: '',
    nome: '',
    tipo: 'produto' as 'produto' | 'servico',
    preco_unitario: '',
    unidade: 'un',
    taxa_iva: '14',
  });

  const clientes = clientesQuery.data ?? [];
  const produtos = useMemo(() => produtosQuery.data ?? [], [produtosQuery.data]);
  const proformas = (faturasQuery.data ?? []).filter(fatura => fatura.tipo === 'proforma');
  const detalheQuery = useFatura(proformaSeleccionada);
  const detalhe = detalheQuery.data;
  const conversoesQuery = useProformaConversions(proformaSeleccionada || undefined);
  const conversao = conversoesQuery.data?.[0];

  const valores = useMemo(() => linhas.reduce((soma, linha) => {
    const produto = produtos.find(item => item.id === linha.produtoId);
    if (!produto || linha.quantidade <= 0) return soma;

    const taxa = Number(produto.taxa_iva) || 0;
    const brutoLinha = linha.quantidade * Number(produto.preco_unitario);
    const subtotalLinha = produto.iva_incluido ? brutoLinha / (1 + taxa / 100) : brutoLinha;
    const ivaLinha = produto.iva_incluido ? brutoLinha - subtotalLinha : subtotalLinha * taxa / 100;
    return {
      subtotal: soma.subtotal + subtotalLinha,
      iva: soma.iva + ivaLinha,
      total: soma.total + subtotalLinha + ivaLinha,
    };
  }, { subtotal: 0, iva: 0, total: 0 }), [linhas, produtos]);

  const actualizarLinha = (id: number, patch: Partial<LinhaProforma>) => {
    setLinhas(actual => actual.map(linha => linha.id === id ? { ...linha, ...patch } : linha));
  };

  const adicionarLinha = () => {
    setLinhas(actual => [...actual, { id: proximaLinhaId, produtoId: '', quantidade: 1, taxExemptionCode: '', taxExemptionReason: '' }]);
    setProximaLinhaId(actual => actual + 1);
  };

  const submeterProforma = () => {
    if (!empresa) {
      toast.error('Regista os dados da tua empresa antes de criar a proforma.');
      return;
    }
    if (!clienteId) {
      toast.error('Escolhe o cliente ou fornecedor da proforma.');
      return;
    }
    if (!dataEmissao || !dataValidade) {
      toast.error('Indica a data de emissão e a validade da proforma.');
      return;
    }
    if (dataValidade < dataEmissao) {
      toast.error('A validade tem de ser igual ou posterior à data de emissão.');
      return;
    }
    const linhasValidas = linhas
      .map(linha => ({ linha, produto: produtos.find(item => item.id === linha.produtoId) }))
      .filter((item): item is { linha: LinhaProforma; produto: (typeof produtos)[number] } =>
        Boolean(item.produto) && item.linha.quantidade > 0,
      );
    if (linhasValidas.length === 0) {
      toast.error('Adiciona pelo menos um produto ou serviço com quantidade válida.');
      return;
    }

    criarProforma.mutate({
      empresa_id: empresa.id,
      tipo: 'proforma',
      cliente_id: clienteId,
      data_emissao: dataEmissao,
      data_vencimento: dataValidade,
      observacoes: observacoes.trim() || undefined,
      moeda: 'AOA',
      itens: linhasValidas.map(({ linha, produto }) => {
        const preco = Number(produto.preco_unitario);
        const subtotalBruto = preco * linha.quantidade;
        const taxa = Number(produto.taxa_iva) || 0;
        const subtotal = produto.iva_incluido ? subtotalBruto / (1 + taxa / 100) : subtotalBruto;
        const valorIva = produto.iva_incluido ? subtotalBruto - subtotal : subtotal * taxa / 100;
        return {
          produto_id: produto.id,
          quantidade: linha.quantidade,
          preco_unitario: preco,
          desconto: 0,
          taxa_iva: taxa,
          subtotal: Number(subtotal.toFixed(4)),
          valor_iva: Number(valorIva.toFixed(4)),
          total: Number((subtotal + valorIva).toFixed(4)),
          tax_exemption_code: linha.taxExemptionCode || undefined,
          tax_exemption_reason: linha.taxExemptionReason.trim() || undefined,
        };
      }),
    }, {
      onSuccess: fatura => {
        setProformaSeleccionada(fatura.id);
        setObservacoes('');
        setLinhas([{ id: proximaLinhaId, produtoId: '', quantidade: 1, taxExemptionCode: '', taxExemptionReason: '' }]);
        setProximaLinhaId(actual => actual + 1);
      },
    });
  };

  const guardarCliente = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nif = clienteForm.nif.replace(/\D/g, '');
    if (!/^\d{9,14}$/.test(nif)) {
      toast.error('Indica um NIF com 9 a 14 algarismos.');
      return;
    }
    try {
      const cliente = await criarCliente.mutateAsync({
        nome: clienteForm.nome.trim(),
        nif,
        endereco: clienteForm.endereco.trim(),
        telefone: clienteForm.telefone.trim() || undefined,
        email: clienteForm.email.trim() || undefined,
        tipo: 'empresa',
        whatsapp_consent: false,
        whatsapp_enabled: false,
      });
      setClienteId(cliente.id);
      setClienteForm({ nome: '', nif: '', endereco: '', telefone: '', email: '' });
      setClienteDialog(false);
    } catch {
      // A mutação apresenta o erro ao utilizador.
    }
  };

  const guardarProduto = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const preco = Number(produtoForm.preco_unitario);
    if (!Number.isFinite(preco) || preco <= 0) {
      toast.error('Indica um preço unitário maior que zero.');
      return;
    }
    try {
      const produto = await criarProduto.mutateAsync({
        codigo: produtoForm.codigo.trim(),
        nome: produtoForm.nome.trim(),
        tipo: produtoForm.tipo,
        preco_unitario: preco,
        unidade: produtoForm.unidade.trim() || 'un',
        taxa_iva: Number(produtoForm.taxa_iva),
        iva_incluido: false,
      });
      setLinhas(actual => actual.map((linha, index) =>
        index === actual.length - 1 && !linha.produtoId
          ? { ...linha, produtoId: produto.id }
          : linha,
      ));
      setProdutoForm({
        codigo: '',
        nome: '',
        tipo: 'produto',
        preco_unitario: '',
        unidade: 'un',
        taxa_iva: '14',
      });
      setProdutoDialog(false);
    } catch {
      // A mutação apresenta o erro ao utilizador.
    }
  };

  return (
    <MainLayout
      title="Proformas"
      description="Cria propostas comerciais para organizar uma compra e preparar um pedido de financiamento."
      maxWidth="xl"
    >
      <style>{`@media print { body * { visibility: hidden !important; } #proforma-print, #proforma-print * { visibility: visible !important; } #proforma-print { position: absolute; inset: 0; width: 100%; } }`}</style>

      <div className="space-y-6">
        <p className="rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground print:hidden">
          A proforma é um documento comercial para negociação. Não é uma fatura fiscal, não substitui o SAF-T e não confirma certificação da AGT.
        </p>

        {!empresa && (
          <Card className="rounded-2xl print:hidden">
            <CardContent className="flex items-start gap-3 p-5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" aria-hidden="true" />
              <div>
                <p className="font-semibold">Regista os dados da tua empresa</p>
                <p className="mt-1 text-sm text-muted-foreground">Precisamos do nome e do NIF para identificar quem emite a proforma.</p>
                <Button asChild size="sm" variant="outline" className="mt-3 rounded-full">
                  <Link to="/empresa">Abrir dados da empresa</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl print:hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display text-lg">
              <ReceiptText className="h-5 w-5 text-primary-ink" aria-hidden="true" /> Nova proforma
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="proforma-cliente">Cliente ou fornecedor</Label>
                <Select value={clienteId} onValueChange={setClienteId}>
                  <SelectTrigger id="proforma-cliente" className="rounded-xl">
                    <SelectValue placeholder="Escolhe a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {clientes.map(cliente => (
                      <SelectItem key={cliente.id} value={cliente.id}>{cliente.nome} · NIF {cliente.nif}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setClienteDialog(true)}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Registar cliente
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="proforma-emissao">Data de emissão</Label>
                  <Input id="proforma-emissao" type="date" className="rounded-xl" value={dataEmissao} onChange={event => setDataEmissao(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="proforma-validade">Válida até</Label>
                  <Input id="proforma-validade" type="date" className="rounded-xl" min={dataEmissao} value={dataValidade} onChange={event => setDataValidade(event.target.value)} />
                </div>
              </div>
            </div>

            <section className="space-y-3" aria-labelledby="proforma-itens-titulo">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="proforma-itens-titulo" className="text-sm font-semibold">Produtos ou serviços</h2>
                  <p className="text-xs text-muted-foreground">Os preços e o IVA vêm do catálogo da tua empresa.</p>
                </div>
                <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setProdutoDialog(true)}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Registar produto
                </Button>
              </div>

              {linhas.map((linha, index) => {
                const produto = produtos.find(item => item.id === linha.produtoId);
                return (
                  <div key={linha.id} className="grid gap-3 rounded-2xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_120px_140px_auto] sm:items-end">
                    <div className="space-y-2">
                      <Label htmlFor={`produto-${linha.id}`}>Produto ou serviço {index + 1}</Label>
                      <Select value={linha.produtoId} onValueChange={value => {
                        actualizarLinha(linha.id, { produtoId: value, quantidade: linha.quantidade });
                      }}>
                        <SelectTrigger id={`produto-${linha.id}`} className="rounded-xl">
                          <SelectValue placeholder="Escolhe do catálogo" />
                        </SelectTrigger>
                        <SelectContent>
                          {produtos.map(item => (
                            <SelectItem key={item.id} value={item.id}>{item.nome} · {formatCurrency(Number(item.preco_unitario))}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`quantidade-${linha.id}`}>Quantidade</Label>
                      <Input id={`quantidade-${linha.id}`} type="number" min="0.01" step="0.01" className="rounded-xl" value={linha.quantidade} onChange={event => actualizarLinha(linha.id, { quantidade: Number(event.target.value) || 0 })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Preço unitário</Label>
                      <p className="flex h-10 items-center rounded-xl bg-muted/40 px-3 text-sm">
                        {produto ? formatCurrency(Number(produto.preco_unitario)) : '—'}
                      </p>
                    </div>
                    <Button type="button" size="icon" variant="ghost" aria-label={`Remover produto ${index + 1}`} disabled={linhas.length === 1} onClick={() => setLinhas(actual => actual.filter(item => item.id !== linha.id))}>
                      <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                    </Button>
                    {Number(produto?.taxa_iva) === 0 && (
                      <div className="grid gap-3 sm:col-span-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor={`proforma-isencao-codigo-${linha.id}`}>Código de isenção IVA</Label>
                          <Select
                            value={linha.taxExemptionCode}
                            onValueChange={value => actualizarLinha(linha.id, { taxExemptionCode: value })}
                          >
                            <SelectTrigger id={`proforma-isencao-codigo-${linha.id}`} className="rounded-xl"><SelectValue placeholder="Escolhe o enquadramento" /></SelectTrigger>
                            <SelectContent>{TAX_EXEMPTION_CODES.map(code => <SelectItem key={code.code} value={code.code}>{code.code} · {code.description}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`proforma-isencao-motivo-${linha.id}`}>Motivo da isenção</Label>
                          <Input
                            id={`proforma-isencao-motivo-${linha.id}`}
                            maxLength={250}
                            className="rounded-xl"
                            value={linha.taxExemptionReason}
                            onChange={event => actualizarLinha(linha.id, { taxExemptionReason: event.target.value })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={adicionarLinha}>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Adicionar linha
              </Button>
            </section>

            <div className="space-y-2">
              <Label htmlFor="proforma-observacoes">Observações da proposta</Label>
              <Textarea id="proforma-observacoes" rows={3} className="rounded-xl" maxLength={1000} value={observacoes} onChange={event => setObservacoes(event.target.value)} placeholder="Prazo de entrega, condições ou informação útil para a negociação." />
            </div>

            <div className="rounded-2xl bg-muted/40 p-4">
              <dl className="ml-auto grid max-w-sm grid-cols-2 gap-2 text-sm">
                <dt className="text-muted-foreground">Subtotal</dt><dd className="text-right font-medium">{formatCurrency(valores.subtotal)}</dd>
                <dt className="text-muted-foreground">IVA indicado</dt><dd className="text-right font-medium">{formatCurrency(valores.iva)}</dd>
                <dt className="font-semibold">Total da proposta</dt><dd className="text-right font-semibold">{formatCurrency(valores.total)}</dd>
              </dl>
            </div>

            {clientesQuery.isError || produtosQuery.isError ? (
              <p role="alert" className="text-sm text-destructive print:hidden">Não foi possível carregar o catálogo. Actualiza a página e tenta novamente.</p>
            ) : null}
            {dataEmissao && dataValidade && dataValidade < dataEmissao && (
              <p role="alert" className="text-sm text-destructive print:hidden">A validade tem de ser igual ou posterior à data de emissão.</p>
            )}

            <Button type="button" size="lg" className="w-full rounded-full sm:w-auto" disabled={!empresa || !clienteId || !dataEmissao || !dataValidade || !linhas.some(linha => linha.produtoId && linha.quantidade > 0) || dataValidade < dataEmissao || criarProforma.isPending} onClick={submeterProforma}>
              {criarProforma.isPending
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                : <FilePlus2 className="mr-2 h-4 w-4" aria-hidden="true" />}
              {criarProforma.isPending ? 'A guardar proforma' : 'Guardar proforma'}
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-2xl print:hidden">
          <CardHeader>
            <CardTitle className="font-display text-lg">Proformas guardadas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {faturasQuery.isError && <p role="alert" className="text-sm text-destructive print:hidden">Não foi possível carregar as proformas guardadas.</p>}
            {faturasQuery.isLoading ? (
              <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary-ink" aria-label="A carregar proformas" /></div>
            ) : proformas.length === 0 ? (
              <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Ainda não guardaste proformas. Cria uma para preparar uma compra ou um pedido de financiamento.</p>
            ) : proformas.map(proforma => (
              <div key={proforma.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{proforma.numero}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(proforma.data_emissao)} · válida até {formatDate(proforma.data_vencimento)} · {formatCurrency(Number(proforma.total))}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{proforma.estado}</Badge>
                  <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setProformaSeleccionada(proforma.id)}>
                    <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Abrir proforma
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {detalheQuery.isError && (
          <p role="alert" className="text-sm text-destructive print:hidden">Não foi possível abrir esta proforma. Actualiza a página e tenta novamente.</p>
        )}
        {detalhe && (
          <section id="proforma-print" className="space-y-5 rounded-2xl border border-border bg-background p-6 print:rounded-none print:border-0 print:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Aptus · documento comercial</p>
                <h2 className="mt-1 font-display text-2xl font-semibold">Proforma {detalhe.numero}</h2>
              </div>
              <Button type="button" variant="outline" className="rounded-full print:hidden" disabled={detalheQuery.isLoading} onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Imprimir ou guardar PDF
              </Button>
            </div>

            <div className="grid gap-4 border-y border-border py-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Emitente</p>
                <p className="font-semibold">{empresa?.nome}</p>
                <p className="text-sm">NIF {empresa?.nif}</p>
                {empresa?.endereco && <p className="text-sm">{empresa.endereco}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Destinatário</p>
                <p className="font-semibold">{detalhe.cliente?.nome ?? 'Cliente'}</p>
                {detalhe.cliente?.nif && <p className="text-sm">NIF {detalhe.cliente.nif}</p>}
                {detalhe.cliente?.endereco && <p className="text-sm">{detalhe.cliente.endereco}</p>}
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-3 text-sm">
              <p>Emitida em {dataLegivel(detalhe.data_emissao)}</p>
              <p>Válida até {dataLegivel(detalhe.data_vencimento)}</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-2 pr-3 font-semibold">Descrição</th>
                    <th className="px-3 py-2 text-right font-semibold">Quantidade</th>
                    <th className="px-3 py-2 text-right font-semibold">Preço unitário</th>
                    <th className="py-2 pl-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detalhe.itens?.map(item => (
                    <tr key={item.id} className="border-b border-border">
                      <td className="py-3 pr-3">{item.produto?.nome ?? 'Produto ou serviço'}</td>
                      <td className="px-3 py-3 text-right">{item.quantidade}</td>
                      <td className="px-3 py-3 text-right">{formatCurrency(Number(item.preco_unitario))}</td>
                      <td className="py-3 pl-3 text-right">{formatCurrency(Number(item.total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="ml-auto grid max-w-sm grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">Subtotal</dt><dd className="text-right">{formatCurrency(Number(detalhe.subtotal))}</dd>
              <dt className="text-muted-foreground">IVA indicado</dt><dd className="text-right">{formatCurrency(Number(detalhe.total_iva))}</dd>
              <dt className="font-semibold">Total da proposta</dt><dd className="text-right font-semibold">{formatCurrency(Number(detalhe.total))}</dd>
            </dl>

            {detalhe.observacoes && <p className="whitespace-pre-wrap text-sm">{detalhe.observacoes}</p>}
            <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
              Exemplo de documento comercial para negociação. Esta proforma não é uma fatura fiscal, não comprova pagamento e não substitui um documento emitido por software de faturação certificado pela AGT.
            </p>
            <p className="text-xs text-muted-foreground print:hidden">
              Para anexar ao pedido, guarda esta página em PDF e carrega o ficheiro em{' '}
              <Link to="/credito" className="font-medium text-primary-ink underline-offset-4 hover:underline">Financiamento e compras</Link>.
              A associação automática da proforma ao pedido ainda não está disponível.
            </p>
            <div className="flex flex-wrap gap-3 print:hidden">
              {!conversao ? (
                <Button
                  type="button"
                  className="rounded-full"
                  disabled={converterProforma.isPending || detalhe.estado === 'anulada' || conversoesQuery.isLoading || conversoesQuery.isError}
                  onClick={() => converterProforma.mutate(detalhe.id)}
                >
                  {converterProforma.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Gerar fatura fiscal
                </Button>
              ) : (
                <p className="flex items-center rounded-full bg-primary/10 px-4 py-2 text-sm text-primary-ink">
                  Proforma convertida em {conversao.fatura_id.slice(0, 8)}.
                </p>
              )}
              <Button asChild variant="outline" className="rounded-full">
                <Link to="/faturas">{conversao ? 'Abrir faturação' : 'Ver documentos fiscais'}</Link>
              </Button>
            </div>
            {conversoesQuery.isError && <p role="alert" className="text-sm text-destructive print:hidden">Não foi possível verificar se esta proforma já foi convertida. Actualiza a página e tenta novamente.</p>}
          </section>
        )}
      </div>

      <Dialog open={clienteDialog} onOpenChange={setClienteDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader><DialogTitle>Registar cliente</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={guardarCliente}>
            <div className="space-y-2"><Label htmlFor="cliente-nome">Nome da empresa *</Label><Input id="cliente-nome" required maxLength={160} className="rounded-xl" value={clienteForm.nome} onChange={event => setClienteForm(actual => ({ ...actual, nome: event.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="cliente-nif">NIF *</Label><Input id="cliente-nif" required inputMode="numeric" pattern="[0-9 ]{9,18}" className="rounded-xl" value={clienteForm.nif} onChange={event => setClienteForm(actual => ({ ...actual, nif: event.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="cliente-endereco">Endereço</Label><Input id="cliente-endereco" className="rounded-xl" value={clienteForm.endereco} onChange={event => setClienteForm(actual => ({ ...actual, endereco: event.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="cliente-telefone">Telefone</Label><Input id="cliente-telefone" className="rounded-xl" value={clienteForm.telefone} onChange={event => setClienteForm(actual => ({ ...actual, telefone: event.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="cliente-email">Email</Label><Input id="cliente-email" type="email" className="rounded-xl" value={clienteForm.email} onChange={event => setClienteForm(actual => ({ ...actual, email: event.target.value }))} /></div>
            <Button type="submit" className="w-full rounded-full" disabled={criarCliente.isPending}>
              {criarCliente.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Guardar cliente
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={produtoDialog} onOpenChange={setProdutoDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader><DialogTitle>Registar produto ou serviço</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={guardarProduto}>
            <div className="space-y-2"><Label htmlFor="produto-codigo">Código *</Label><Input id="produto-codigo" required maxLength={40} className="rounded-xl" value={produtoForm.codigo} onChange={event => setProdutoForm(actual => ({ ...actual, codigo: event.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="produto-nome">Nome *</Label><Input id="produto-nome" required maxLength={160} className="rounded-xl" value={produtoForm.nome} onChange={event => setProdutoForm(actual => ({ ...actual, nome: event.target.value }))} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="produto-tipo">Tipo</Label>
                <Select value={produtoForm.tipo} onValueChange={value => {
                  if (value === 'produto' || value === 'servico') {
                    setProdutoForm(actual => ({ ...actual, tipo: value }));
                  }
                }}>
                  <SelectTrigger id="produto-tipo" className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="produto">Produto</SelectItem><SelectItem value="servico">Serviço</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label htmlFor="produto-unidade">Unidade</Label><Input id="produto-unidade" required maxLength={12} className="rounded-xl" value={produtoForm.unidade} onChange={event => setProdutoForm(actual => ({ ...actual, unidade: event.target.value }))} /></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="produto-preco">Preço unitário (Kz) *</Label><Input id="produto-preco" required type="number" min="0" step="0.01" className="rounded-xl" value={produtoForm.preco_unitario} onChange={event => setProdutoForm(actual => ({ ...actual, preco_unitario: event.target.value }))} /></div>
              <div className="space-y-2">
                <Label htmlFor="produto-iva">Taxa de IVA</Label>
                <Select value={produtoForm.taxa_iva} onValueChange={value => setProdutoForm(actual => ({ ...actual, taxa_iva: value }))}>
                  <SelectTrigger id="produto-iva" className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="0">0%</SelectItem><SelectItem value="5">5%</SelectItem><SelectItem value="14">14%</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full rounded-full" disabled={criarProduto.isPending}>
              {criarProduto.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Guardar produto
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
