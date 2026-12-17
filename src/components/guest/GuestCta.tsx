import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sparkles, UserPlus } from 'lucide-react';

interface Props {
  minutesLeft?: number;
}

export function GuestCta({ minutesLeft }: Props) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-background p-6 md:flex-row md:items-center md:p-8">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
        <Sparkles className="w-5 h-5 text-primary-ink" />
      </span>
      <div className="flex-1">
        <h3 className="font-display font-semibold">Cria uma conta para explorar melhor</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Estás em modo visitante: nada é guardado no servidor e os dados desaparecem
          {typeof minutesLeft === 'number' && minutesLeft > 0 ? ` em ${minutesLeft} min` : ' ao fim de 2 horas'}.
          Com conta vês funcionalidades em tempo real, envias o teu SAF-T e podes pedir crédito.
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/login">Entrar</Link>
        </Button>
        <Button asChild className="rounded-full">
          <Link to="/registar">
            <UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />
            Criar conta
          </Link>
        </Button>
      </div>
    </div>
  );
}
