import { useMemo, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFaturas, useCreateFatura, useFatura, type FaturaInput } from '@/hooks/useFaturas';
import { useClientes } from '@/hooks/useClientes';
import { useProdutos } from '@/hooks/useProdutos';
import { useEmpresa } from '@/hooks/useCredito';
import { useAgtConfig } from '@/hooks/useAgtConfig';
import { DOCUMENT_TYPES, TAX_EXEMPTION_CODES, type TipoDocumentoAGT } from '@/lib/agt-constants';
import { getAgtSoftwareLine } from '@/lib/agt-hash';
import { formatCurrency, formatDate } from '@/lib/format';
import { AlertCircle, FilePlus2, Loader2, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import aptusLogo from '@/assets/aptus-symbol.png';
import { toast } from 'sonner';

type Linha = {
  id: number;
  produtoId: string;
  quantidade: number;
  desconto: number;
  taxExemptionCode: string;
  taxExemptionReason: string;
};
type FormItem = FaturaInput['itens'][number];

const hoje = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const validadeInicial = () => {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const TIPOS = Object.entries(DOCUMENT_TYPES) as [TipoDocumentoAGT, (typeof DOCUMENT_TYPES)[TipoDocumentoAGT]][];

export default function Faturacao() {
  const { data: empresa } = useEmpresa();
  const { data: agtConfig } = useAgtConfig();
  const { data: clientes = [], isLoading: aCarregarClientes, isError: erroClientes } = useClientes();
  const { data: produtos = [], isLoading: aCarregarProdutos, isError: erroProdutos } = useProdutos();
  const { data: faturas = [], isLoading: aCarregarFaturas, isError: erroFaturas } = useFaturas();
  const criar = useCreateFatura();
  const [tipo, setTipo] = useState<TipoDocumentoAGT>('fatura');
  const [clienteId, setClienteId] = useState('');
  const [origemId, setOrigemId] = useState('');
  const [periodoInicio, setPeriodoInicio] = useState('');
  const [periodoFim, setPeriodoFim] = useState('');
  const [moradaCarga, setMoradaCarga] = useState('');
  const [moradaDescarga, setMoradaDescarga] = useState('');
  const [matriculaViatura, setMatriculaViatura] = useState('');
  const [dataTransporte, setDataTransporte] = useState('');
  const [dataEmissao, setDataEmissao] = useState(hoje);
  const [dataVencimento, setDataVencimento] = useState(validadeInicial);
  const [observacoes, setObservacoes] = useState('');
  const [linhas, setLinhas] = useState<Linha[]>([{ id: 0, produtoId: '', quantidade: 1, desconto: 0, taxExemptionCode: '', taxExemptionReason: '' }]);
  const [linhaSeguinte, setLinhaSeguinte] = useState(1);
  const [seleccionada, setSeleccionada] = useState('');
  const [formato, setFormato] = useState<'a4' | '80' | '76' | '58'>('a4');
  const detalheQuery = useFatura(seleccionada);
  const documento = detalheQuery.data;

  const tiposQueExigemOrigem = new Set<TipoDocumentoAGT>(['recibo', 'nota-credito', 'nota-debito']);
  const documentosOrigem = faturas.filter(fatura =>
    fatura.cliente_id === clienteId &&
    fatura.estado !== 'anulada' &&
    fatura.tipo !== 'proforma' &&
    fatura.tipo !== 'orcamento',
  );
  const itens = useMemo<FormItem[]>(() => linhas.flatMap(linha => {
    const produto = produtos.find(item => item.id === linha.produtoId);
    if (!produto || !Number.isFinite(linha.quantidade) || linha.quantidade <= 0) return [];
    const preco = Number(produto.preco_unitario);
    const desconto = Math.min(100, Math.max(0, linha.desconto));
    const taxa = Number(produto.taxa_iva) || 0;
    const bruto = preco * linha.quantidade * (1 - desconto / 100);
    const subtotal = produto.iva_incluido ? bruto / (1 + taxa / 100) : bruto;
    const iva = produto.iva_incluido ? bruto - subtotal : subtotal * taxa / 100;
    return [{
      produto_id: produto.id,
      quantidade: linha.quantidade,
      preco_unitario: preco,
      desconto,
      taxa_iva: taxa,
      subtotal: Number(subtotal.toFixed(2)),
      valor_iva: Number(iva.toFixed(2)),
      total: Number((subtotal + iva).toFixed(2)),
      tax_exemption_code: linha.taxExemptionCode || undefined,
      tax_exemption_reason: linha.taxExemptionReason.trim() || undefined,
    }];
  }), [linhas, produtos]);
  const total = useMemo(() => itens.reduce((suma, item) => suma + item.total, 0), [itens]);
  const ivaPorTaxa = useMemo(() => {
    const grupos = new Map<number, { base: number; iva: number }>();
    for (const item of itens) {
      const actual = grupos.get(item.taxa_iva) ?? { base: 0, iva: 0 };
      actual.base += item.subtotal;
      actual.iva += item.valor_iva;
      grupos.set(item.taxa_iva, actual);
    }
    return Array.from(grupos.entries()).sort(([a], [b]) => a - b);
  }, [itens]);

  const submeter = () => {
    if (!empresa?.nome || !empresa.nif) {
      toast.error('Regista o nome e o NIF da empresa antes de emitir documentos.');
      return;
    }
    if (!clienteId) {
      toast.error('Escolhe o adquirente do documento.');
      return;
    }
    if (!dataEmissao || !dataVencimento || dataVencimento < dataEmissao) {
      toast.error('Indica datas válidas e uma data de vencimento igual ou posterior à emissão.');
      return;
    }
    if (itens.length === 0) {
      toast.error('Adiciona pelo menos um produto ou serviço com quantidade válida.');
      return;
    }
    if (DOCUMENT_TYPES[tipo].fiscal && itens.some(item =>
      Number(item.taxa_iva) === 0 && (!item.tax_exemption_code || !item.tax_exemption_reason),
    )) {
      toast.error('Para cada linha com IVA a 0%, escolhe o código e indica o motivo de isenção.');
      return;
    }
    if (tiposQueExigemOrigem.has(tipo) && !origemId) {
      toast.error('Escolhe o documento de origem para este tipo de documento.');
      return;
    }
    if (tipo === 'fatura-global' && (!periodoInicio || !periodoFim || periodoFim < periodoInicio)) {
      toast.error('Indica um período válido para a fatura global.');
      return;
    }
    if (tipo === 'guia-remessa' && (!moradaCarga.trim() || !moradaDescarga.trim() || !matriculaViatura.trim() || !dataTransporte)) {
      toast.error('Indica as moradas de carga e descarga, a matrícula e a data do transporte.');
      return;
    }
    const origem = documentosOrigem.find(item => item.id === origemId);
    criar.mutate({
      empresa_id: empresa.id,
      tipo,
      cliente_id: clienteId,
      data_emissao: dataEmissao,
      data_vencimento: dataVencimento,
      observacoes: observacoes.trim() || undefined,
      order_reference_id: origem?.id,
      order_reference_numero: origem?.numero,
      periodo_global_inicio: tipo === 'fatura-global' ? periodoInicio : undefined,
      periodo_global_fim: tipo === 'fatura-global' ? periodoFim : undefined,
      guia_morada_carga: tipo === 'guia-remessa' ? moradaCarga.trim() : undefined,
      guia_morada_descarga: tipo === 'guia-remessa' ? moradaDescarga.trim() : undefined,
      guia_matricula_viatura: tipo === 'guia-remessa' ? matriculaViatura.trim() : undefined,
      guia_data_transporte: tipo === 'guia-remessa' ? dataTransporte : undefined,
      moeda: 'AOA',
      itens,
    }, {
      onSuccess: fatura => {
        setSeleccionada(fatura.id);
        setObservacoes('');
        setLinhas([{ id: linhaSeguinte, produtoId: '', quantidade: 1, desconto: 0, taxExemptionCode: '', taxExemptionReason: '' }]);
        setLinhaSeguinte(actual => actual + 1);
      },
    });
  };

  const imprimir = () => {
    const page = formato === 'a4' ? 'A4 portrait' : `${formato}mm 297mm`;
    const style = document.getElementById('agt-page-size');
    if (style) style.textContent = `@media print { @page { size: ${page}; margin: ${formato === 'a4' ? '12mm' : '3mm'}; } }`;
    window.print();
  };

  return (
    <MainLayout title="Faturação" description="Cria documentos comerciais e fiscais, consulta o histórico e prepara impressão em A4 ou papel térmico." maxWidth="xl">
      <style id="agt-page-size">{'@media print { @page { size: A4 portrait; margin: 12mm; } }'}</style>
      <div className="space-y-6 print:hidden">
        <p className="rounded-2xl border border-warning/30 bg-warning/15 p-4 text-sm leading-relaxed text-warning-foreground">
          Usa documentos fiscais apenas de acordo com a autorização oficial da Faktura Angola e as regras aplicáveis. A proforma e o orçamento são documentos comerciais, não fiscais.
        </p>

        {!empresa && (
          <Card className="rounded-2xl">
            <CardContent className="flex items-start gap-3 p-5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" aria-hidden="true" />
              <div><p className="font-semibold">Regista a tua empresa</p><p className="text-sm text-muted-foreground">Precisamos do nome e do NIF para identificar o emitente.</p></div>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="font-display text-lg">Criar documento</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tipo-documento">Tipo de documento</Label>
                <Select value={tipo} onValueChange={value => {
                  if (value in DOCUMENT_TYPES) setTipo(value as TipoDocumentoAGT);
                }}>
                  <SelectTrigger id="tipo-documento" className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS.map(([value, meta]) => <SelectItem key={value} value={value}>{meta.saft} · {meta.label}{meta.fiscal ? '' : ' · comercial'}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="adquirente">Adquirente</Label>
                <Select value={clienteId} onValueChange={value => { setClienteId(value); setOrigemId(''); }}>
                  <SelectTrigger id="adquirente" className="rounded-xl"><SelectValue placeholder="Escolhe o cliente" /></SelectTrigger>
                  <SelectContent>{clientes.map(cliente => <SelectItem key={cliente.id} value={cliente.id}>{cliente.nome} · NIF {cliente.nif || 'Consumidor Final'}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="emissao">Data de emissão</Label>
                <Input id="emissao" type="date" className="rounded-xl" value={dataEmissao} onChange={event => setDataEmissao(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vencimento">Data de vencimento</Label>
                <Input id="vencimento" type="date" min={dataEmissao} className="rounded-xl" value={dataVencimento} onChange={event => setDataVencimento(event.target.value)} />
              </div>
              {tiposQueExigemOrigem.has(tipo) && (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="origem">Documento de origem</Label>
                  <Select value={origemId} onValueChange={setOrigemId}>
                    <SelectTrigger id="origem" className="rounded-xl"><SelectValue placeholder="Escolhe o documento de origem" /></SelectTrigger>
                    <SelectContent>{documentosOrigem.map(item => <SelectItem key={item.id} value={item.id}>{item.numero} · {item.tipo} · {formatCurrency(Number(item.total))}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              {tipo === 'fatura-global' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="periodo-inicio">Início do período</Label>
                    <Input id="periodo-inicio" type="date" className="rounded-xl" value={periodoInicio} onChange={event => setPeriodoInicio(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="periodo-fim">Fim do período</Label>
                    <Input id="periodo-fim" type="date" min={periodoInicio || undefined} className="rounded-xl" value={periodoFim} onChange={event => setPeriodoFim(event.target.value)} />
                  </div>
                </>
              )}
              {tipo === 'guia-remessa' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="morada-carga">Morada de carga</Label>
                    <Input id="morada-carga" maxLength={250} className="rounded-xl" value={moradaCarga} onChange={event => setMoradaCarga(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="morada-descarga">Morada de descarga</Label>
                    <Input id="morada-descarga" maxLength={250} className="rounded-xl" value={moradaDescarga} onChange={event => setMoradaDescarga(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="matricula-viatura">Matrícula da viatura</Label>
                    <Input id="matricula-viatura" maxLength={30} className="rounded-xl" value={matriculaViatura} onChange={event => setMatriculaViatura(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="data-transporte">Data do transporte</Label>
                    <Input id="data-transporte" type="date" className="rounded-xl" value={dataTransporte} onChange={event => setDataTransporte(event.target.value)} />
                  </div>
                </>
              )}
            </div>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="text-sm font-semibold">Bens ou serviços</h2><p className="text-xs text-muted-foreground">IVA por linha: 0%, 5% ou 14%.</p></div>
                <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={produtos.length === 0} onClick={() => { setLinhas(actual => [...actual, { id: linhaSeguinte, produtoId: '', quantidade: 1, desconto: 0, taxExemptionCode: '', taxExemptionReason: '' }]); setLinhaSeguinte(actual => actual + 1); }}>
                  Adicionar linha
                </Button>
              </div>
              {linhas.map((linha, index) => (
                <div key={linha.id} className="grid gap-3 rounded-2xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_120px_120px_auto]">
                  <div className="space-y-2">
                    <Label htmlFor={`produto-${linha.id}`}>Produto ou serviço {index + 1}</Label>
                    <Select value={linha.produtoId} onValueChange={value => setLinhas(actual => actual.map(item => item.id === linha.id ? { ...item, produtoId: value, taxExemptionCode: '', taxExemptionReason: '' } : item))}>
                      <SelectTrigger id={`produto-${linha.id}`} className="rounded-xl"><SelectValue placeholder="Escolhe do catálogo" /></SelectTrigger>
                      <SelectContent>{produtos.map(produto => <SelectItem key={produto.id} value={produto.id}>{produto.nome} · {formatCurrency(Number(produto.preco_unitario))} · IVA {produto.taxa_iva}%</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label htmlFor={`qtd-${linha.id}`}>Quantidade</Label><Input id={`qtd-${linha.id}`} type="number" min="0.001" step="0.001" className="rounded-xl" value={linha.quantidade} onChange={event => setLinhas(actual => actual.map(item => item.id === linha.id ? { ...item, quantidade: Number(event.target.value) || 0 } : item))} /></div>
                  <div className="space-y-2"><Label htmlFor={`desc-${linha.id}`}>Desconto (%)</Label><Input id={`desc-${linha.id}`} type="number" min="0" max="100" step="0.01" className="rounded-xl" value={linha.desconto} onChange={event => setLinhas(actual => actual.map(item => item.id === linha.id ? { ...item, desconto: Number(event.target.value) || 0 } : item))} /></div>
                  <Button type="button" variant="ghost" size="sm" className="self-end" disabled={linhas.length === 1} aria-label={`Remover linha ${index + 1}`} onClick={() => setLinhas(actual => actual.filter(item => item.id !== linha.id))}>Remover</Button>
                  {produtos.find(item => item.id === linha.produtoId)?.taxa_iva === 0 && (
                    <div className="grid gap-3 sm:col-span-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor={`isencao-codigo-${linha.id}`}>Código de isenção IVA</Label>
                        <Select
                          value={linha.taxExemptionCode}
                          onValueChange={value => setLinhas(actual => actual.map(item => item.id === linha.id ? { ...item, taxExemptionCode: value } : item))}
                        >
                          <SelectTrigger id={`isencao-codigo-${linha.id}`} className="rounded-xl"><SelectValue placeholder="Escolhe o enquadramento" /></SelectTrigger>
                          <SelectContent>
                            {TAX_EXEMPTION_CODES.map(code => <SelectItem key={code.code} value={code.code}>{code.code} · {code.description}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`isencao-motivo-${linha.id}`}>Motivo da isenção</Label>
                        <Input
                          id={`isencao-motivo-${linha.id}`}
                          className="rounded-xl"
                          maxLength={250}
                          value={linha.taxExemptionReason}
                          onChange={event => setLinhas(actual => actual.map(item => item.id === linha.id ? { ...item, taxExemptionReason: event.target.value } : item))}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>

            <div className="space-y-2"><Label htmlFor="observacoes">Observações</Label><Textarea id="observacoes" className="rounded-xl" rows={3} maxLength={1000} value={observacoes} onChange={event => setObservacoes(event.target.value)} /></div>
            {ivaPorTaxa.length > 0 && (
              <div className="rounded-2xl bg-muted/40 p-4">
                <h3 className="text-sm font-semibold">IVA discriminado por taxa</h3>
                <dl className="mt-2 space-y-1 text-sm">
                  {ivaPorTaxa.map(([taxa, valor]) => <div key={taxa} className="grid grid-cols-3 gap-3"><dt>IVA {taxa}%</dt><dd className="text-right">{formatCurrency(valor.base)}</dd><dd className="text-right">{formatCurrency(valor.iva)}</dd></div>)}
                  <div className="grid grid-cols-2 gap-3 border-t border-border pt-2"><dt>Subtotal · IVA · Total</dt><dd className="text-right font-semibold">{formatCurrency(total)}</dd></div>
                </dl>
              </div>
            )}
            {(erroClientes || erroProdutos) && <p role="alert" className="text-sm text-destructive">Não foi possível carregar clientes ou produtos. Actualiza a página e tenta novamente.</p>}
            <Button type="button" size="lg" className="rounded-full" disabled={!empresa || !clienteId || itens.length === 0 || criar.isPending || aCarregarClientes || aCarregarProdutos} onClick={submeter}>
              {criar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <FilePlus2 className="mr-2 h-4 w-4" aria-hidden="true" />}
              {criar.isPending ? 'A criar documento' : 'Criar documento'}
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="font-display text-lg">Documentos emitidos</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {erroFaturas && <p role="alert" className="text-sm text-destructive">Não foi possível carregar o histórico de documentos.</p>}
            {aCarregarFaturas ? <Loader2 className="h-5 w-5 animate-spin text-primary-ink" aria-label="A carregar documentos" /> :
              faturas.length === 0 ? <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Ainda não há documentos emitidos.</p> :
              faturas.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                <div><p className="font-semibold">{item.numero} · {DOCUMENT_TYPES[item.tipo]?.label ?? item.tipo}</p><p className="text-xs text-muted-foreground">{formatDate(item.data_emissao)} · {formatCurrency(Number(item.total))}</p></div>
                <div className="flex items-center gap-2"><Badge variant={item.estado === 'anulada' ? 'destructive' : 'secondary'}>{item.estado}</Badge><Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setSeleccionada(item.id)}>Ver e imprimir</Button></div>
              </div>)}
          </CardContent>
        </Card>
      </div>

      {detalheQuery.isError && <p role="alert" className="print:hidden text-sm text-destructive">Não foi possível abrir o documento.</p>}
      {documento && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div><Label htmlFor="formato-impressao">Formato de impressão</Label><Select value={formato} onValueChange={value => { if (value === 'a4' || value === '80' || value === '76' || value === '58') setFormato(value); }}><SelectTrigger id="formato-impressao" className="w-48 rounded-xl"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="a4">A4 · 210 × 297 mm</SelectItem><SelectItem value="80">Térmico · 80 mm</SelectItem><SelectItem value="76">Térmico · 76 mm</SelectItem><SelectItem value="58">Térmico · 58 mm</SelectItem></SelectContent></Select></div>
            <Button type="button" variant="outline" className="rounded-full" onClick={imprimir}><Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Imprimir ou guardar PDF</Button>
          </div>
          <article
            id="documento-fiscal"
            className={`relative mx-auto overflow-hidden border border-border bg-background p-5 text-foreground print:border-0 print:p-0 ${formato === 'a4' ? 'max-w-[210mm]' : 'w-full'}`}
            style={formato === 'a4' ? undefined : { maxWidth: `${formato}mm` }}
          >
            {documento.estado === 'anulada' && <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center -rotate-30 text-5xl font-semibold text-destructive/30 print:text-destructive/40" aria-hidden="true">ANULADO</div>}
            {(documento.tipo === 'proforma' || documento.tipo === 'orcamento') && <p className="mb-3 rounded border border-warning px-3 py-2 text-center font-semibold text-warning-foreground">{documento.tipo === 'proforma' ? 'PROFORMA' : 'ORÇAMENTO'} — DOCUMENTO NÃO FISCAL</p>}
            <header className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-start gap-3">
                <img src={agtConfig?.logo_url || aptusLogo} alt={agtConfig?.logo_url ? `Logótipo ${agtConfig.nome_empresa || empresa?.nome || 'da empresa'}` : 'Logótipo Aptus'} className="h-10 w-10 object-contain print:h-8 print:w-8" />
                <div>
                  <p className="font-semibold">{empresa?.nome}</p>
                  <p className="text-xs">NIF {empresa?.nif}</p>
                  {empresa?.endereco && <p className="text-xs">{empresa.endereco}</p>}
                  {empresa?.telefone && <p className="text-xs">Telefone {empresa.telefone}</p>}
                  {empresa?.email && <p className="text-xs">{empresa.email}</p>}
                </div>
              </div>
              {documento.qr_code && <QRCodeSVG value={documento.qr_code} size={formato === 'a4' ? 100 : 76} level="M" aria-label="QR Code do documento" />}
            </header>
            <div className="py-3">
              <h2 className="text-xl font-semibold">{DOCUMENT_TYPES[documento.tipo]?.label ?? documento.tipo} {documento.numero}</h2>
              <p className="text-xs">ATCUD: {documento.serie}-{documento.numero.split('/')[2] ?? '000001'} · Período: {documento.periodo_contabilistico ?? documento.data_emissao.slice(0, 7)}</p>
              {documento.periodo_global_inicio && documento.periodo_global_fim && <p className="text-xs">Período global: {formatDate(documento.periodo_global_inicio)} a {formatDate(documento.periodo_global_fim)}</p>}
              {documento.tipo === 'guia-remessa' && <p className="text-xs">Transporte: {documento.guia_morada_carga} → {documento.guia_morada_descarga} · {documento.guia_matricula_viatura} · {documento.guia_data_transporte && formatDate(documento.guia_data_transporte)}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2 border-y border-border py-3 text-xs">
              <div>
                <p className="font-semibold">Adquirente</p>
                <p>{documento.cliente?.nome ?? 'Consumidor Final'}</p>
                <p>NIF {documento.cliente?.nif || '999999999'}</p>
                {documento.cliente?.endereco && <p>{documento.cliente.endereco}</p>}
                {documento.cliente?.telefone && <p>Telefone {documento.cliente.telefone}</p>}
                {documento.cliente?.email && <p>{documento.cliente.email}</p>}
              </div>
              <div><p>Emissão: {formatDate(documento.data_emissao)}</p><p>Vencimento: {formatDate(documento.data_vencimento)}</p><p>Estado: {documento.estado}</p></div>
            </div>
            {formato === 'a4' ? (
              <table className="mt-3 w-full border-collapse text-xs">
                <thead><tr className="border-b border-border text-left"><th className="py-2">Bem ou serviço</th><th className="py-2">Un.</th><th className="py-2 text-right">Qtd.</th><th className="py-2 text-right">Preço</th><th className="py-2 text-right">Desc.</th><th className="py-2 text-right">IVA</th><th className="py-2 text-right">Total</th></tr></thead>
                <tbody>{documento.itens?.map(item => <tr key={item.id} className="border-b border-border"><td className="py-2">{item.produto?.nome}{item.taxa_iva === 0 && item.tax_exemption_code && <span className="block text-[9px]">{item.tax_exemption_code} · {item.tax_exemption_reason}</span>}</td><td className="py-2">{item.produto?.unidade}</td><td className="py-2 text-right">{item.quantidade}</td><td className="py-2 text-right">{formatCurrency(Number(item.preco_unitario))}</td><td className="py-2 text-right">{item.desconto}%</td><td className="py-2 text-right">{item.taxa_iva}%</td><td className="py-2 text-right">{formatCurrency(Number(item.total))}</td></tr>)}</tbody>
              </table>
            ) : (
              <div className="mt-3 space-y-2 text-[10px]">
                {documento.itens?.map(item => (
                  <div key={item.id} className="border-b border-border pb-2">
                    <p className="font-semibold">{item.produto?.nome}</p>
                    <p>{item.quantidade} {item.produto?.unidade} × {formatCurrency(Number(item.preco_unitario))} · Desc. {item.desconto}% · IVA {item.taxa_iva}%</p>
                    {item.taxa_iva === 0 && item.tax_exemption_code && <p>{item.tax_exemption_code} · {item.tax_exemption_reason}</p>}
                    <p className="text-right font-semibold">{formatCurrency(Number(item.total))}</p>
                  </div>
                ))}
              </div>
            )}
            <dl className="ml-auto mt-3 grid max-w-xs grid-cols-2 gap-1 text-xs">
              {documento.itens && Array.from(new Set(documento.itens.map(item => Number(item.taxa_iva)))).sort((a, b) => a - b).map(taxa => {
                const taxaItens = documento.itens!.filter(item => Number(item.taxa_iva) === taxa);
                const desconto = Number(documento.desconto_global || 0) / 100;
                const base = taxaItens.reduce((sum, item) => {
                  const linhaBase = Number(item.subtotal) * (1 - desconto);
                  return sum + Math.round((linhaBase + Number.EPSILON) * 100) / 100;
                }, 0);
                const iva = taxaItens.reduce((sum, item) => {
                  const linhaBase = Number(item.subtotal) * (1 - desconto);
                  const baseArredondada = Math.round((linhaBase + Number.EPSILON) * 100) / 100;
                  return sum + Math.round((baseArredondada * taxa / 100 + Number.EPSILON) * 100) / 100;
                }, 0);
                return <div key={taxa} className="col-span-2 grid grid-cols-3 gap-2"><dt>IVA {taxa}%</dt><dd className="text-right">Base {formatCurrency(base)}</dd><dd className="text-right">IVA {formatCurrency(iva)}</dd></div>;
              })}
              {Number(documento.desconto_global_valor || 0) > 0 && <><dt>Desconto global</dt><dd className="text-right">−{formatCurrency(Number(documento.desconto_global_valor))}</dd></>}
              <dt>{Number(documento.desconto_global_valor || 0) > 0 ? 'Subtotal após desconto' : 'Subtotal'}</dt><dd className="text-right">{formatCurrency(Number(documento.subtotal))}</dd><dt>IVA</dt><dd className="text-right">{formatCurrency(Number(documento.total_iva))}</dd><dt className="font-semibold">Total a pagar</dt><dd className="text-right font-semibold">{formatCurrency(Number(documento.total))}</dd>
            </dl>
            {documento.observacoes && <p className="mt-3 whitespace-pre-wrap text-xs">{documento.observacoes}</p>}
            <footer className="mt-4 border-t border-border pt-2 text-center text-[9px] leading-relaxed text-muted-foreground">
              <p>{getAgtSoftwareLine(documento.hash_extracto || '----')}</p>
              <p>Hash SHA-256: {documento.hash_doc || '—'}</p>
            </footer>
          </article>
        </div>
      )}
    </MainLayout>
  );
}
