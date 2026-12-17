import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2, AlertCircle, CheckCircle2, Lock, ArrowLeft,
} from 'lucide-react';
import logoAptusDark from '@/assets/aptus-logo-dark.png';
import logoAptusLight from '@/assets/aptus-logo-light.png';
import { toast } from 'sonner';
import { ReadingProgress } from '@/components/layout/ReadingProgress';

function getStrength(password: string): { level: number; label: string } {
  if (password.length === 0) return { level: 0, label: '' };
  if (password.length < 6) return { level: 1, label: 'Fraca — mínimo 6 caracteres' };
  if (password.length < 8) return { level: 2, label: 'Razoável — tenta usar mais caracteres' };
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) {
    return { level: 4, label: 'Muito forte' };
  }
  return { level: 3, label: 'Boa — considera usar maiúsculas e números' };
}

export default function RedefinirSenha() {
  const [password, setPassword]             = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError]                   = useState<string | null>(null);
  const [success, setSuccess]               = useState(false);
  const [loading, setLoading]               = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { /* valid session */ }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) { setError('As palavras-passe não coincidem.'); return; }
    if (password.length < 6)          { setError('A palavra-passe deve ter pelo menos 6 caracteres.'); return; }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { setError(error.message); setLoading(false); return; }
    setSuccess(true);
    setLoading(false);
    toast.success('Palavra-passe atualizada com sucesso!');
    setTimeout(() => navigate('/dashboard'), 2000);
  };

  const strength = getStrength(password);
  const pwMatch  = confirmPassword.length > 0 && confirmPassword !== password;

  return (
    <div className="animate-page-enter min-h-screen bg-background lg:grid lg:grid-cols-[0.85fr_1.15fr]">
      <ReadingProgress />

      <aside className="hidden min-h-screen flex-col justify-between bg-foreground p-10 text-background lg:flex xl:p-14">
        <Link to="/" className="self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img src={logoAptusDark} alt="Aptus" className="h-9 object-contain" />
        </Link>
        <div className="my-auto max-w-lg space-y-6 py-12">
          <p className="text-sm font-semibold text-primary dark:text-primary-ink">Segurança da conta</p>
          <h2 className="font-display text-4xl font-semibold leading-tight xl:text-5xl">
            Protege o teu acesso.
          </h2>
          <p className="max-w-md leading-relaxed text-background/80">
            Define uma palavra-passe nova para continuares a usar a Aptus.
          </p>
          <ul className="space-y-3 text-sm text-background/85">
            <li className="flex items-center gap-3"><Lock className="h-4 w-4 text-primary dark:text-primary-ink" aria-hidden="true" /> Usa pelo menos 6 caracteres.</li>
            <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-primary dark:text-primary-ink" aria-hidden="true" /> Confirma a palavra-passe antes de guardar.</li>
          </ul>
        </div>
        <p className="text-xs text-background/70">Aptus · Faktura Angola</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-md">

          {/* Logo mobile */}
          <div className="mb-8 flex justify-center lg:hidden">
            <Link to="/" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <img src={logoAptusLight} alt="Aptus" className="h-10 object-contain" />
            </Link>
          </div>

          {success ? (
            <div className="space-y-5 text-center" role="status" aria-live="polite">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-ink">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight">
                Palavra-passe actualizada
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A tua palavra-passe foi alterada. A redireccionar para o painel...
              </p>
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>A redireccionar...</span>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-8 space-y-2">
                <p className="text-sm font-semibold text-primary-ink">Acesso à conta</p>
                <h1 className="font-display text-3xl font-semibold tracking-tight">
                  Nova palavra-passe
                </h1>
                <p className="text-sm text-muted-foreground">Define uma palavra-passe segura para a tua conta.</p>
              </div>

              {error && (
                <Alert variant="destructive" className="mb-5">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="password">Nova palavra-passe</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    required
                    disabled={loading}
                  />
                  {password.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div
                        className="flex gap-1"
                        role="progressbar"
                        aria-label={`Força da palavra-passe: ${strength.label}`}
                        aria-valuemin={0}
                        aria-valuemax={4}
                        aria-valuenow={strength.level}
                      >
                        {Array.from({ length: 4 }, (_, index) => (
                          <span
                            key={index}
                            className={`h-1 flex-1 rounded-full ${index < strength.level
                              ? strength.level === 1 ? 'bg-destructive' : strength.level === 2 ? 'bg-warning' : strength.level === 3 ? 'bg-primary' : 'bg-success'
                              : 'bg-muted'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">{strength.label}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirmar palavra-passe</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)}
                    required
                    disabled={loading}
                    aria-invalid={pwMatch}
                    aria-describedby={pwMatch ? 'password-mismatch' : undefined}
                  />
                  {pwMatch && (
                    <p id="password-mismatch" className="text-xs text-destructive">
                      As palavras-passe não coincidem.
                    </p>
                  )}
                  {confirmPassword.length > 0 && !pwMatch && (
                    <p className="flex items-center gap-1 text-xs font-semibold text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Coincidem.
                    </p>
                  )}
                </div>

                <Button type="submit" disabled={loading} className="h-12 w-full gap-2">
                  {loading ? (
                    <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> A actualizar...</>
                  ) : (
                    <><Lock className="h-4 w-4" aria-hidden="true" /> Actualizar palavra-passe</>
                  )}
                </Button>
              </form>

              <div className="mt-5 text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Voltar ao início de sessão
                </Link>
              </div>

              <p className="mt-7 text-center text-xs text-muted-foreground">
                Não partilhes a ligação de recuperação com outras pessoas.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}