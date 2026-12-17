import { useEffect, useMemo, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAuditoria, type AuditRow } from '@/hooks/useAuditoria';
import { exportToCSV } from '@/lib/csv-export';
import { formatCurrency, formatDate } from '@/lib/format';
import { Search, Download, ScrollText, FileSpreadsheet, AlertCircle } from 'lucide-react';

const CATEGORIAS = ['Todas', 'Evento', 'Decisão', 'Desembolso'] as const;
const PAGE_SIZE = 25;

const badgeVariant = (categoria: AuditRow['categoria']) =>
  categoria === 'Decisão' ? 'default' : categoria === 'Desembolso' ? 'secondary' : 'outline';

export default function Auditoria() {
  const { data: rows = [], isLoading, isError, refetch } = useAuditoria();
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState<string>('Todas');
  const [empresa, setEmpresa] = useState('Todas');
  const [banco, setBanco] = useState('Todos');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [pagina, setPagina] = useState(0);

  useEffect(() => { setPagina(0); }, [q, categoria, empresa, banco, de, ate]);

  const empresas = useMemo(() => ['Todas', ...Array.from(new Set(rows.map(row => row.pme))).filter(value => value !== '—').sort()], [rows]);
  const bancos = useMemo(() => ['Todos', ...Array.from(new Set(rows.map(row => row.banco))).filter(value => value !== '—').sort()], [rows]);

  const filtered = useMemo(() => rows.filter(row => {
    if (categoria !== 'Todas' && row.categoria !== categoria) return false;
    if (empresa !== 'Todas' && row.pme !== empresa) return false;
    if (banco !== 'Todos' && row.banco !== banco) return false;
    if (de && row.data < de) return false;
    if (ate && row.data > `${ate}T23:59:59`) return false;
    if (q) {
      const target = `${row.tipo} ${row.pme} ${row.banco} ${row.estado} ${row.detalhe}`.toLowerCase();
      if (!target.includes(q.toLowerCase())) return false;
    }
    return true;
  }), [rows, q, categoria, empresa, banco, de, ate]);

  const totalDesembolsado = filtered
    .filter(row => row.categoria === 'Desembolso' && row.estado === 'pago')
    .reduce((sum, row) => sum + (row.valor ?? 0), 0);
  const paginaActual = Math.min(pagina, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  const linhasVisiveis = filtered.slice(paginaActual * PAGE_SIZE, (paginaActual + 1) * PAGE_SIZE);

  const exportar = () => {
    exportToCSV(
      filtered.map(row => ({
        data: formatDate(row.data),
        categoria: row.categoria,
        tipo: row.tipo,
        empresa: row.pme,
        banco: row.banco,
        valor: row.valor ?? '',
        estado: row.estado,
        detalhe: row.detalhe,
      })),
      [
        { key: 'data', label: 'Data' },
        { key: 'categoria', label: 'Categoria' },
        { key: 'tipo', label: 'Tipo' },
        { key: 'empresa', label: 'Empresa' },
        { key: 'banco', label: 'Banco' },
        { key: 'valor', label: 'Valor (Kz)' },
        { key: 'estado', label: 'Estado' },
        { key: 'detalhe', label: 'Detalhe' },
      ],
      `aptus-auditoria-${new Date().toISOString().slice(0, 10)}`,
    );
  };

  return (
    <MainLayout
      title="Acessos e auditoria"
      description="Consulta os eventos, decisões e desembolsos registados para a vossa instituição. As aberturas individuais de dossier ainda não são registadas."
      maxWidth="full"
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Registos no filtro</p>
            <p className="text-2xl font-semibold tabular-nums">{filtered.length}</p>
          </CardContent></Card>
          <Card><CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Decisões de crédito</p>
            <p className="text-2xl font-semibold tabular-nums">{filtered.filter(row => row.categoria === 'Decisão').length}</p>
          </CardContent></Card>
          <Card><CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Desembolsos pagos</p>
            <p className="text-2xl font-semibold tabular-nums">{formatCurrency(totalDesembolsado)}</p>
          </CardContent></Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="h-4 w-4 text-primary-ink" aria-hidden="true" /> Trilho de auditoria
            </CardTitle>
            <Button onClick={exportar} disabled={filtered.length === 0 || isError} size="sm" className="gap-2">
              <Download className="h-4 w-4" aria-hidden="true" /> Exportar CSV
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-12">
              <div className="relative xl:col-span-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input value={q} onChange={event => setQ(event.target.value)} placeholder="Pesquisar registos" className="pl-9" aria-label="Pesquisar registos de auditoria" />
              </div>
              <div className="space-y-1 xl:col-span-2">
                <Label className="text-xs">Tipo de evento</Label>
                <Select value={categoria} onValueChange={setCategoria}>
                  <SelectTrigger aria-label="Tipo de evento"><SelectValue placeholder="Tipo de evento" /></SelectTrigger>
                  <SelectContent>{CATEGORIAS.map(value => <SelectItem key={value} value={value}>{value === 'Todas' ? 'Todos os eventos' : value}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1 xl:col-span-2">
                <Label className="text-xs">Empresa</Label>
                <Select value={empresa} onValueChange={setEmpresa}>
                  <SelectTrigger aria-label="Empresa"><SelectValue placeholder="Empresa" /></SelectTrigger>
                  <SelectContent>{empresas.map(value => <SelectItem key={value} value={value}>{value === 'Todas' ? 'Todas as empresas' : value}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1 xl:col-span-2">
                <Label className="text-xs">Instituição</Label>
                <Select value={banco} onValueChange={setBanco}>
                  <SelectTrigger aria-label="Instituição"><SelectValue placeholder="Instituição" /></SelectTrigger>
                  <SelectContent>{bancos.map(value => <SelectItem key={value} value={value}>{value === 'Todos' ? 'Todas as instituições' : value}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-3">
                <label className="space-y-1 text-xs text-muted-foreground">
                  <span>De</span>
                  <Input type="date" value={de} onChange={event => setDe(event.target.value)} aria-label="Data inicial" />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  <span>Até</span>
                  <Input type="date" value={ate} onChange={event => setAte(event.target.value)} aria-label="Data final" />
                </label>
              </div>
            </div>

            {isError ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 p-8 text-center">
                <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Não foi possível carregar o trilho de auditoria. Um erro de consulta não é apresentado como ausência de registos.</p>
                <Button variant="outline" onClick={() => void refetch()}>Tentar de novo</Button>
              </div>
            ) : isLoading ? (
              <div className="space-y-3 py-4" role="status" aria-busy="true">
                {[1, 2, 3, 4, 5].map(row => <div key={row} className="h-12 animate-pulse rounded-lg bg-muted" />)}
                <span className="sr-only">A carregar registos de auditoria</span>
              </div>
            ) : filtered.length === 0 ? (
              <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" /> Não há registos para os filtros escolhidos.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[850px] text-sm">
                  <thead className="sticky top-16 z-10 bg-muted/80 text-xs text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="p-3 text-left">Data</th>
                      <th className="p-3 text-left">Categoria</th>
                      <th className="p-3 text-left">Tipo</th>
                      <th className="p-3 text-left">Empresa</th>
                      <th className="p-3 text-left">Instituição</th>
                      <th className="p-3 text-right">Valor</th>
                      <th className="p-3 text-left">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {linhasVisiveis.map(row => (
                      <tr key={row.id} className="hover:bg-muted/30">
                        <td className="whitespace-nowrap px-3 py-4" title={formatDate(row.data)}>{formatDate(row.data)}</td>
                        <td className="px-3 py-4"><Badge variant={badgeVariant(row.categoria)}>{row.categoria}</Badge></td>
                        <td className="px-3 py-4">
                          <span className="font-medium">{row.tipo}</span>
                          {row.detalhe && <span className="block text-xs text-muted-foreground">{row.detalhe}</span>}
                        </td>
                        <td className="px-3 py-4">{row.pme}</td>
                        <td className="px-3 py-4">{row.banco}</td>
                        <td className="whitespace-nowrap px-3 py-4 text-right font-medium tabular-nums">{row.valor !== null ? formatCurrency(row.valor) : '—'}</td>
                        <td className="px-3 py-4 capitalize">{row.estado}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{filtered.length} registos</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={paginaActual === 0} onClick={() => setPagina(paginaActual - 1)}>Anterior</Button>
                    <Button variant="outline" size="sm" disabled={(paginaActual + 1) * PAGE_SIZE >= filtered.length} onClick={() => setPagina(paginaActual + 1)}>Seguinte</Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
