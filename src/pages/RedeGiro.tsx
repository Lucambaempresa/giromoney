import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import {
  AlertCircle, BadgeCheck, Building2, FileText, Loader2, Mail, Package,
  Phone, Search, ShieldCheck, Store,
} from 'lucide-react';

interface EmpresaRede {
  id: string;
  nome_comercial: string;
  nif: string;
  categoria: string;
  descricao: string | null;
  contacto_email: string | null;
  contacto_telefone: string | null;
  estado: string;
}

export default function RedeGiro() {
  const { role, workspaceRole } = useAuth();
  const isFinancier = (workspaceRole ?? role) === 'banco';
  const [empresas, setEmpresas] = useState<EmpresaRede[]>([]);
  const [pesquisa, setPesquisa] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('Todas');
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  const carregarEmpresas = useCallback(async () => {
    setLoading(true);
    setErro(false);
    setEmpresas([]);
    const { data, error } = await (supabase as any)
      .from('rede_fornecedores')
      .select('id,nome_comercial,nif,categoria,descricao,contacto_email,contacto_telefone,estado')
      .eq('estado', 'verificado')
      .order('nome_comercial');

    if (error) {
      setErro(true);
      setLoading(false);
      return;
    }
    setEmpresas((data ?? []) as EmpresaRede[]);
    setLoading(false);
  }, []);

  useEffect(() => { void carregarEmpresas(); }, [carregarEmpresas]);

  const categorias = useMemo(
    () => ['Todas', ...new Set(empresas.map(empresa => empresa.categoria).filter(Boolean))],
    [empresas],
  );
  const filtradas = useMemo(() => {
    const termo = pesquisa.trim().toLocaleLowerCase('pt-AO');
    return empresas.filter(empresa => {
      const correspondeCategoria = categoriaActiva === 'Todas' || empresa.categoria === categoriaActiva;
      const correspondePesquisa = !termo || [empresa.nome_comercial, empresa.categoria, empresa.descricao, empresa.nif]
        .some(valor => valor?.toLocaleLowerCase('pt-AO').includes(termo));
      return correspondeCategoria && correspondePesquisa;
    });
  }, [empresas, pesquisa, categoriaActiva]);

  return (
    <MainLayout
      title={isFinancier ? 'Rede de fornecedores' : 'Rede Aptus'}
      description={isFinancier
        ? 'Consulta fornecedores verificados que podem surgir nos dossiers partilhados com a vossa instituição.'
        : 'Encontra fornecedores verificados de matéria-prima, produtos e serviços para o teu negócio.'}
      maxWidth="xl"
    >
      <div className="space-y-6">
        <section className="grid gap-5 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex gap-4">
            <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground sm:flex">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-primary-ink">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Fornecedores verificados
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold">
                {isFinancier ? 'Fornecedores relevantes para os dossiers' : 'Compra com mais contexto e prova'}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {isFinancier
                  ? 'Consulta os dados públicos dos fornecedores verificados da rede. A presença de um fornecedor não representa recomendação, garantia ou decisão de financiamento.'
                  : 'Contacta a empresa para pedir uma proforma de matéria-prima, stock, equipamento ou serviços. A compra na rede é opcional e a decisão de financiamento continua a ser do financiador.'}
              </p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full">
            <Link to={isFinancier ? '/financiador/pedidos' : '/credito'}>
              <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
              {isFinancier ? 'Consultar pedidos' : 'Ver pedidos de crédito'}
            </Link>
          </Button>
        </section>

        <section aria-label="Pesquisar fornecedores" className="space-y-4">
          <div className="relative max-w-xl">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={pesquisa}
              onChange={evento => setPesquisa(evento.target.value)}
              placeholder="Pesquisar empresa, actividade ou NIF"
              aria-label="Pesquisar empresas da Rede Aptus"
              className="h-11 rounded-xl pl-9"
            />
          </div>

          {categorias.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar por actividade">
              {categorias.map(categoria => (
                <Button
                  key={categoria}
                  type="button"
                  size="sm"
                  variant={categoriaActiva === categoria ? 'default' : 'outline'}
                  className="shrink-0 rounded-full"
                  aria-pressed={categoriaActiva === categoria}
                  onClick={() => setCategoriaActiva(categoria)}
                >
                  {categoria}
                </Button>
              ))}
            </div>
          )}
        </section>

        {loading ? (
          <div className="flex min-h-40 items-center justify-center text-muted-foreground" role="status">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" /> A carregar fornecedores
          </div>
        ) : erro ? (
          <Card className="rounded-2xl border-warning/40">
            <CardContent className="flex flex-col gap-3 p-5 text-sm text-muted-foreground sm:flex-row sm:items-center">
              <AlertCircle className="h-5 w-5 shrink-0 text-warning-foreground" aria-hidden="true" />
              <p className="flex-1">Não foi possível carregar os fornecedores da Rede Aptus. Tenta novamente.</p>
              <Button variant="outline" onClick={() => void carregarEmpresas()}>Tentar de novo</Button>
            </CardContent>
          </Card>
        ) : filtradas.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold">
              {empresas.length
                ? (isFinancier ? 'Não encontrámos fornecedores com esses filtros' : 'Não encontrámos empresas com esses filtros')
                : 'Ainda não há fornecedores verificados para mostrar'}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {empresas.length
                ? 'Experimenta outra pesquisa ou escolhe uma actividade diferente.'
                : isFinancier
                  ? 'Não há fornecedores verificados disponíveis na rede neste momento.'
                  : 'Ainda não há fornecedores verificados para mostrar. Podes pedir crédito e comprar a qualquer outro fornecedor.'}
            </p>
            {!empresas.length && !isFinancier && <Button asChild className="mt-4 rounded-full"><Link to="/credito">Preparar pedido de crédito</Link></Button>}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtradas.map(empresa => {
              const assunto = encodeURIComponent(`Pedido de proforma | Rede Aptus | ${empresa.nome_comercial}`);
              const mensagem = encodeURIComponent(`Olá, ${empresa.nome_comercial}.\n\nGostaria de solicitar uma proforma para uma compra da minha empresa.\n\nProduto/serviço e quantidades:\n\nObrigado.`);
              const hrefContacto = empresa.contacto_email
                ? `mailto:${empresa.contacto_email}?subject=${assunto}&body=${mensagem}`
                : empresa.contacto_telefone ? `tel:${empresa.contacto_telefone}` : '/credito';

              return (
                <Card key={empresa.id} className="rounded-2xl transition-colors hover:border-primary/40">
                  <CardContent className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                          <Building2 className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="truncate font-display font-semibold">{empresa.nome_comercial}</h2>
                          <p className="text-xs text-muted-foreground">NIF {empresa.nif}</p>
                        </div>
                      </div>
                      <Badge variant="secondary" className="shrink-0 gap-1 rounded-full">
                        <BadgeCheck className="h-3 w-3" aria-hidden="true" /> Verificado
                      </Badge>
                    </div>

                    <p className="mt-4 text-sm font-semibold text-primary-ink">{empresa.categoria}</p>
                    <p className="mt-1 flex-1 text-sm leading-relaxed text-muted-foreground">{empresa.descricao}</p>

                    <div className="mt-4 space-y-2 border-t pt-4 text-sm">
                      {empresa.contacto_email && <p className="flex items-center gap-2 break-all text-muted-foreground"><Mail className="h-4 w-4 shrink-0" aria-hidden="true" />{empresa.contacto_email}</p>}
                      {empresa.contacto_telefone && <p className="flex items-center gap-2 text-muted-foreground"><Phone className="h-4 w-4 shrink-0" aria-hidden="true" />{empresa.contacto_telefone}</p>}
                    </div>

                    <Button asChild className="mt-5 w-full rounded-full">
                      <a href={hrefContacto}>
                        <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                        {empresa.contacto_email ? 'Solicitar proforma' : empresa.contacto_telefone ? 'Contactar fornecedor' : 'Preparar pedido'}
                      </a>
                    </Button>
                    {!isFinancier && (
                      <Button asChild variant="outline" className="mt-2 w-full rounded-full">
                        <Link to="/credito">
                          <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                          Pedir financiamento desta compra
                        </Link>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          {isFinancier
            ? 'A proforma é emitida pelo fornecedor e não é uma factura fiscal. A Aptus não garante a entrega nem movimenta dinheiro; a decisão de financiamento pertence à instituição.'
            : 'A proforma é emitida pelo fornecedor e não é uma factura fiscal. A Aptus não garante a entrega, não movimenta dinheiro e não obriga a comprar na rede. Anexa a proforma ao teu pedido para o financiador a analisar.'}
        </p>
      </div>
    </MainLayout>
  );
}