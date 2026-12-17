import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import logoAptusLight from "@/assets/aptus-logo-light.png";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="animate-page-enter flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-md text-center">
        <Link
          to="/"
          className="mb-10 inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Aptus, página inicial"
        >
          <img src={logoAptusLight} alt="Aptus" className="h-10 w-auto object-contain" />
        </Link>
        <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          <p className="text-sm font-semibold text-primary-ink">Página não encontrada</p>
          <h1 className="mt-3 font-display text-5xl font-semibold">404</h1>
          <p className="mt-3 text-muted-foreground">Não encontrámos esta página.</p>
          <Button asChild className="mt-6">
            <Link to="/">
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
              Voltar ao início
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
};

export default NotFound;
