import { CaminhoCompra, FluxoDoDinheiro, LinhaDoTempo } from '@/components/giro/ciclo';
import { MainLayout } from '@/components/layout/MainLayout';

const fasesExemplo = [
  { id: 'venda', titulo: 'Venda', estado: 'concluida' as const },
  { id: 'dossier', titulo: 'Dossier', estado: 'concluida' as const },
  { id: 'pedido', titulo: 'Pedido', estado: 'atual' as const },
  { id: 'desembolso', titulo: 'Desembolso', estado: 'pendente' as const },
  { id: 'compra', titulo: 'Compra', estado: 'pendente' as const },
  { id: 'reembolso', titulo: 'Reembolso', estado: 'pendente' as const },
];

export default function Dinheiro() {
  return (
    <MainLayout
      title="Dinheiro"
      description="Acompanha cada fase do capital de giro, desde o pedido até ao reembolso."
    >
      <div className="space-y-5">
        <p className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
          O Giro regista, mostra e alerta. Não decide o crédito nem move dinheiro. O financiador decide e faz o desembolso.
        </p>

        <section className="space-y-4 rounded-3xl border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Exemplo ilustrativo · este fluxo não pertence a um pedido real</p>
          <FluxoDoDinheiro aprovado={2500000} pago={1800000} comprovado={1250000} documentosEmFalta={2} />
          <LinhaDoTempo fases={fasesExemplo} />
        </section>

        <section className="space-y-4 rounded-3xl border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Exemplo ilustrativo · a escolha não é guardada</p>
          <CaminhoCompra defaultValue="rede_giro" disabled />
        </section>
      </div>
    </MainLayout>
  );
}
