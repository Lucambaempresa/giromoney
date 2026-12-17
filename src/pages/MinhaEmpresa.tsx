import { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useEmpresa, useSaveEmpresa } from '@/hooks/useCredito';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { isCompanyAccountAdmin } from '@/lib/access-control';
import { Building2, Loader2, Save, ShieldCheck, Store, Users } from 'lucide-react';

export default function MinhaEmpresa() {
  const { data: empresa, isLoading } = useEmpresa();
  const { activeAccount } = useActiveAccount();
  const save = useSaveEmpresa();

  const [form, setForm] = useState({
    nome: '', nif: '', email: '', telefone: '', endereco: '',
    software_certificado: '', software_cert_number: '',
    iban: '', banco: '',
  });

  useEffect(() => {
    if (empresa) {
      setForm({
        nome: empresa.nome ?? '',
        nif: empresa.nif ?? '',
        email: empresa.email ?? '',
        telefone: empresa.telefone ?? '',
        endereco: empresa.endereco ?? '',
        software_certificado: empresa.software_certificado ?? '',
        software_cert_number: empresa.software_cert_number ?? '',
        iban: empresa.iban ?? '',
        banco: empresa.banco ?? '',
      });
    }
  }, [empresa]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim() || !/^\d{9,14}$/.test(form.nif.replace(/\D/g, ''))) return;
    save.mutate(form);
  };

  return (
    <MainLayout
      title="Minha empresa"
      description="Os dados que validam os teus ficheiros SAF-T e acompanham cada pedido de crédito."
      loading={isLoading}
      maxWidth="xl"
    >
      <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Estado da empresa">
        <Card className="rounded-2xl">
          <CardContent className="flex items-start gap-3 p-5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Verificação</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {empresa ? 'Os dados da empresa estão registados.' : 'Regista os dados para iniciar a validação.'}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                O estado de verificação do NIF ainda não é apresentado nesta página.
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-start gap-3 p-5">
            <Store className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Rede Aptus</p>
              <p className="mt-1 text-sm text-muted-foreground">
                A participação é opcional. Podes trabalhar com qualquer fornecedor.
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex h-full flex-col items-start gap-3 p-5">
            <Users className="h-5 w-5 text-primary-ink" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Equipa</p>
              <p className="mt-1 text-sm text-muted-foreground">Convida colegas e define a função de cada pessoa na empresa.</p>
            </div>
            {isCompanyAccountAdmin(activeAccount) && (
              <Button asChild size="sm" variant="outline" className="mt-auto rounded-full">
                <Link to="/empresa/membros">Gerir membros</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="max-w-2xl rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary-ink" /> Dados da empresa
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Nome da empresa *</Label>
                <Input value={form.nome} onChange={set('nome')} required />
              </div>
              <div className="space-y-2">
                <Label>NIF *</Label>
                <Input value={form.nif} onChange={set('nif')} inputMode="numeric" required
                       placeholder="5000000000" />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input value={form.telefone} onChange={set('telefone')} placeholder="+244 9XX XXX XXX" />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={set('email')} />
              </div>
              <div className="space-y-2">
                <Label>Endereço</Label>
                <Input value={form.endereco} onChange={set('endereco')} />
              </div>
              <div className="space-y-2">
                <Label>Software de faturação</Label>
                <Input value={form.software_certificado} onChange={set('software_certificado')}
                       placeholder="Ex.: PHC, Primavera, SAGE" />
              </div>
              <div className="space-y-2">
                <Label>Nº certificado AGT do software</Label>
                <Input value={form.software_cert_number} onChange={set('software_cert_number')}
                       placeholder="n31.1/AGT20" />
              </div>
              <div className="space-y-2">
                <Label>Banco da empresa</Label>
                <Input value={form.banco} onChange={set('banco')}
                       placeholder="Ex.: BAI, BFA, BIC, Standard Bank" />
              </div>
              <div className="space-y-2">
                <Label>IBAN</Label>
                <Input value={form.iban} onChange={set('iban')}
                       placeholder="AO06 0000 0000 0000 0000 0000 0" />
              </div>
            </div>

            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
              {save.isPending ? 'A guardar' : 'Guardar dados da empresa'}
            </Button>
          </form>
        </CardContent>
      </Card>
      </div>
    </MainLayout>
  );
}
