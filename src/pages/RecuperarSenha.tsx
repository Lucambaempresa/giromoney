import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2, AlertCircle, CheckCircle2, Mail, Shield, Lock, LogIn, Home,
} from 'lucide-react';
import { Anel } from '@/components/brand/Anel';
import { ReadingProgress } from '@/components/layout/ReadingProgress';
import { APP_URL } from '@/lib/app-url';
import logoAptusDark from '@/assets/aptus-logo-dark.png';
import logoAptusLight from '@/assets/aptus-logo-light.png';
import heroBusiness from '@/assets/hero-business.jpg';

export default function RecuperarSenha() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${APP_URL}/redefinir-senha`,
    });
    if (error) { setError(error.message); setLoading(false); return; }
    setSuccess(true);
    setLoading(false);
  };

  return (
    <div className="animate-page-enter min-h-screen flex bg-background">
      <ReadingProgress />
      {/* Painel lateral */}
      <div className="hidden lg:flex lg:w-[46%] relative flex-col overflow-hidden">
        <img src={heroBusiness} alt="Empresários angolanos" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-foreground/75" />
        <div className="relative z-10 flex flex-col justify-between h-full p-12">
          <Link to="/"><img src={logoAptusDark} alt="Aptus" className="h-14 object-contain" /></Link>
          <div>
            <div className="mb-6 max-w-[240px]"><Anel /></div>
            <h2 className="mb-4 font-semibold leading-[1.05] tracking-tight text-background" style={{ fontSize: 'clamp(2.2rem,3.4vw,3.2rem)' }}>
              Recupera o<br />
              <span className="text-primary dark:text-primary-ink">teu acesso.</span>
            </h2>
            <p className="mb-8 max-w-sm leading-relaxed text-background/80">
              Pede uma ligação para o email associado à tua conta e segue os passos para redefinir a palavra-passe.
            </p>
            <ul className="space-y-3 max-w-sm">
              {[
                { icon: Mail, label: 'Usa o email associado à conta' },
                { icon: Shield, label: 'Segue a ligação recebida por email' },
                { icon: Lock, label: 'Define uma palavra-passe nova' },
              ].map(({ icon: I, label }) => (
                <li key={label} className="flex items-center gap-3 text-sm text-background/90">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-background/10">
                    <I className="w-4 h-4 text-primary dark:text-primary-ink" aria-hidden="true" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-background/60">Aptus · Faktura Angola · NIF 5002964031</p>
        </div>
      </div>

      {/* Formulário */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex justify-center mb-8">
            <Link to="/"><img src={logoAptusLight} alt="Aptus" className="h-16 object-contain" /></Link>
          </div>

          {success ? (
            <div key="ok" className="text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                <CheckCircle2 className="w-8 h-8 text-success" aria-hidden="true" />
              </div>
              <h1 className="text-3xl font-semibold tracking-tight mb-3">Email enviado</h1>
              <p className="text-muted-foreground leading-relaxed">
                Enviámos o link de recuperação para{' '}
                <strong className="text-foreground">{email}</strong>.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mt-3 mb-8">
                Verifica a caixa de entrada e clica no link para redefinires a palavra-passe.
                Se não encontrares a mensagem, confirma o endereço e verifica a pasta de spam.
              </p>
              <Button asChild className="w-full h-12 text-base font-semibold">
                <Link to="/login">
                  <LogIn className="w-4 h-4" aria-hidden="true" /> Voltar ao login
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <h1 className="mb-2 font-display text-3xl font-semibold tracking-tight">Recuperar palavra-passe</h1>
              <p className="text-muted-foreground mb-8">
                Indica o email associado à tua conta.
              </p>

              {error && (
                <Alert variant="destructive" className="mb-6 rounded-2xl">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-sm font-medium">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="nome@empresa.ao"
                    autoComplete="email"
                    required
                    disabled={loading}
                    className="h-11 rounded-xl"
                  />
                </div>

                <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading}>
                  {loading ? (
                    <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> A enviar</>
                  ) : (
                    <><Mail className="w-4 h-4" aria-hidden="true" /> Enviar link de recuperação</>
                  )}
                </Button>
              </form>

              <div className="mt-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground">
                  Lembraste-te da palavra-passe?{' '}
                  <Link to="/login" className="font-semibold text-primary-ink hover:underline dark:text-primary-ink">Entrar</Link>
                </p>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Home className="w-3.5 h-3.5" aria-hidden="true" /> Página inicial
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}