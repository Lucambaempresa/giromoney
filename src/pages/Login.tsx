import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2, AlertCircle, Eye, EyeOff, LogIn,
  Gauge, ShieldCheck, Banknote,
} from 'lucide-react';
import { Elos } from '@/components/brand/Elos';
import { ReadingProgress } from '@/components/layout/ReadingProgress';
import logoAptusDark from '@/assets/aptus-logo-dark.png';
import logoAptusLight from '@/assets/aptus-logo-light.png';
import heroBusiness from '@/assets/hero-business.jpg';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendingConfirmation, setResendingConfirmation] = useState(false);

  const { signIn, resendSignupConfirmation, user, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    if (!user) return;
    const destino = from || (role === 'banco' ? '/banco' : '/dashboard');
    navigate(destino, { replace: true });
  }, [user, role, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendMessage(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) {
      setError('Indica um endereço de email válido.');
      return;
    }
    if (password.length < 6) { setError('A palavra-passe tem pelo menos 6 caracteres.'); return; }

    setLoading(true);
    try {
      const email = identifier.trim().toLowerCase();
      const { error: signInError } = await signIn(email, password);
      if (signInError) {
        const code = 'code' in signInError && typeof signInError.code === 'string' ? signInError.code : null;
        if (code === 'email_not_confirmed') {
          setError('Este email ainda não foi confirmado. Podes pedir um novo link abaixo.');
        } else {
          setError('Dados incorrectos. Tenta novamente.');
        }
      }
    } catch {
      setError('Erro de ligação. Tenta novamente.');
    }
    setLoading(false);
  };

  const reenviarConfirmacao = async () => {
    const email = identifier.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Indica um endereço de email válido antes de pedir o reenvio.');
      return;
    }
    setError(null);
    setResendMessage(null);
    setResendingConfirmation(true);
    const { error: resendError } = await resendSignupConfirmation(email);
    setResendingConfirmation(false);
    if (resendError) {
      console.error('Could not request signup confirmation email:', resendError);
      setResendMessage('Não foi possível solicitar o reenvio agora. Aguarda alguns minutos e tenta novamente.');
      return;
    }
    setResendMessage('Se esta conta ainda estiver por confirmar, será enviado um novo email. Verifica também o spam ou a quarentena da empresa.');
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
            <div className="mb-6 grid h-28 w-28 place-items-center rounded-2xl bg-icon-tile shadow-sm"><Elos size={88} animated /></div>
            <h2 className="mb-4 font-semibold leading-[1.05] tracking-tight text-background" style={{ fontSize: 'clamp(2.2rem,3.4vw,3.2rem)' }}>
              Capital de giro<br />
              <span className="text-primary dark:text-primary-ink">para a tua empresa.</span>
            </h2>
            <p className="mb-8 max-w-sm leading-relaxed text-background/80">
              O teu histórico de faturação ajuda a organizar o dossier. O financiador decide e faz o desembolso.
            </p>
            <ul className="space-y-3 max-w-sm">
              {[
                { icon: ShieldCheck, label: 'Envia o SAF-T que já geras' },
                { icon: Gauge, label: 'Vê uma estimativa com os teus dados' },
                { icon: Banknote, label: 'Escolhe um financiador; ele decide' },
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

          <h1 className="mb-2 font-display text-3xl font-semibold tracking-tight">Entrar na Aptus</h1>
          <p className="text-muted-foreground mb-8">Usa o email associado à tua conta.</p>

          {error && (
            <Alert variant="destructive" className="mb-6 rounded-2xl">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription className="text-sm">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="identifier" className="text-sm font-medium">Email</Label>
              <Input
                id="identifier"
                type="email"
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder="nome@empresa.ao"
                autoComplete="email"
                required
                disabled={loading}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm font-medium">Palavra-passe</Label>
                <Link to="/recuperar-senha" className="text-xs font-medium text-primary-ink hover:underline dark:text-primary-ink">
                  Esqueceste-te?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  disabled={loading}
                  className="h-11 rounded-xl pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LogIn className="w-4 h-4" aria-hidden="true" />}
              {loading ? 'A entrar' : 'Entrar'}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-5">
            <p className="text-sm text-muted-foreground">Não recebeste o email de confirmação?</p>
            <Button
              type="button"
              variant="link"
              className="px-0"
              onClick={reenviarConfirmacao}
              disabled={resendingConfirmation || loading}
            >
              {resendingConfirmation ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {resendingConfirmation ? 'A solicitar reenvio' : 'Reenviar confirmação'}
            </Button>
            {resendMessage && <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{resendMessage}</p>}
          </div>

          <p className="text-sm text-muted-foreground text-center mt-8">
            Ainda não tens conta?{' '}
            <Link to="/registar" className="font-semibold text-primary-ink hover:underline dark:text-primary-ink">Criar conta</Link>
          </p>
        </div>
      </div>
    </div>
  );
}