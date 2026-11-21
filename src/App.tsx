import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { lazy, Suspense, type ReactNode } from "react";
import { AuthProvider, type AppRole } from "@/contexts/AuthContext";
import { ActiveAccountProvider } from "@/contexts/ActiveAccountContext";
import { GuestProvider } from "@/contexts/GuestContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { CookieConsentBanner } from "@/components/legal/CookieConsentBanner";
import { LoadingGiro } from "@/components/brand/LoadingGiro";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const Simulador = lazy(() => import("./pages/Simulador"));
const Explorar = lazy(() => import("./pages/Explorar"));
const Login = lazy(() => import("./pages/Login"));
const Registar = lazy(() => import("./pages/Registar"));
const RecuperarSenha = lazy(() => import("./pages/RecuperarSenha"));
const RedefinirSenha = lazy(() => import("./pages/RedefinirSenha"));
const TermosDeUso = lazy(() => import("./pages/TermosDeUso"));
const PoliticaPrivacidade = lazy(() => import("./pages/PoliticaPrivacidade"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const EnviarSaft = lazy(() => import("./pages/EnviarSaft"));
const DocumentosEmpresa = lazy(() => import("./pages/DocumentosEmpresa"));
const PedidosCredito = lazy(() => import("./pages/PedidosCredito"));
const Sazonalidade = lazy(() => import("./pages/Sazonalidade"));
const Seguros = lazy(() => import("./pages/Seguros"));
const MinhaEmpresa = lazy(() => import("./pages/MinhaEmpresa"));
const PainelBanco = lazy(() => import("./pages/PainelBanco"));
const FinanciadorPortal = lazy(() => import("./pages/FinanciadorPortal"));
const Dinheiro = lazy(() => import("./pages/Dinheiro"));
const Proformas = lazy(() => import("./pages/Proformas"));
const Faturacao = lazy(() => import("./pages/Faturacao"));
const RedeGiro = lazy(() => import("./pages/RedeGiro"));
const Auditoria = lazy(() => import("./pages/Auditoria"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Notificacoes = lazy(() => import("./pages/Notificacoes"));
const EmpresaMembros = lazy(() => import("./pages/EmpresaMembros"));
const Perfil = lazy(() => import("./pages/Perfil"));
const NotFound = lazy(() => import("./pages/NotFound"));

const PrivatePage = ({
  children,
  allowedRoles,
  blockGuest = false,
}: {
  children: ReactNode;
  allowedRoles?: AppRole[];
  blockGuest?: boolean;
}) => (
  <ProtectedRoute allowedRoles={allowedRoles} blockGuest={blockGuest}>
    {children}
  </ProtectedRoute>
);

const PageLoader = () => <LoadingGiro label="A carregar o Giro" />;
const queryClient = new QueryClient();
const EMPRESA_ROLES: AppRole[] = ["operador", "contador"];
const DASHBOARD_ROLES: AppRole[] = ["operador", "contador", "comprador"];
const REDE_GIRO_ROLES: AppRole[] = ["admin", "operador", "contador", "comprador", "banco", "seguradora"];

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner position="top-right" richColors />
        <BrowserRouter>
          <AuthProvider>
            <ActiveAccountProvider>
              <GuestProvider>
                <Suspense fallback={<PageLoader />}>
                  <CookieConsentBanner />
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/simulador" element={<Simulador />} />
                    <Route path="/explorar" element={<Explorar />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/registar" element={<Registar />} />
                    <Route path="/recuperar-senha" element={<RecuperarSenha />} />
                    <Route path="/mudar-palavrapasse" element={<RedefinirSenha />} />
                    <Route path="/redefinir-senha" element={<RedefinirSenha />} />
                    <Route path="/termos" element={<TermosDeUso />} />
                    <Route path="/privacidade" element={<PoliticaPrivacidade />} />
                    <Route path="/dashboard" element={<PrivatePage allowedRoles={DASHBOARD_ROLES}><Dashboard /></PrivatePage>} />
                    <Route path="/saft" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><EnviarSaft /></PrivatePage>} />
                    <Route path="/documentos" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><DocumentosEmpresa /></PrivatePage>} />
                    <Route path="/proformas" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><Proformas /></PrivatePage>} />
                    <Route path="/faturas" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><Faturacao /></PrivatePage>} />
                    <Route path="/credito" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><PedidosCredito /></PrivatePage>} />
                    <Route path="/dinheiro" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><Dinheiro /></PrivatePage>} />
                    <Route path="/rede-giro" element={<PrivatePage allowedRoles={REDE_GIRO_ROLES}><RedeGiro /></PrivatePage>} />
                    <Route path="/sazonalidade" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><Sazonalidade /></PrivatePage>} />
                    <Route path="/seguros" element={<PrivatePage allowedRoles={["operador", "contador", "seguradora"]}><Seguros /></PrivatePage>} />
                    <Route path="/empresa" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><MinhaEmpresa /></PrivatePage>} />
                    <Route path="/empresa/membros" element={<PrivatePage allowedRoles={EMPRESA_ROLES}><EmpresaMembros /></PrivatePage>} />
                    <Route path="/banco" element={<PainelBanco />} />
                    <Route path="/financiador/dashboard" element={<FinanciadorPortal />} />
                    <Route path="/financiador/pedidos" element={<FinanciadorPortal />} />
                    <Route path="/financiador/pedidos/:id" element={<FinanciadorPortal />} />
                    <Route path="/financiador/carteira" element={<FinanciadorPortal />} />
                    <Route path="/financiador/desembolsos" element={<FinanciadorPortal />} />
                    <Route path="/financiador/cobranca" element={<FinanciadorPortal />} />
                    <Route path="/financiador/reconciliacao" element={<FinanciadorPortal />} />
                    <Route path="/financiador/configuracoes" element={<FinanciadorPortal />} />
                    <Route path="/auditoria" element={<PrivatePage allowedRoles={["banco"]} blockGuest><Auditoria /></PrivatePage>} />
                    <Route path="/admin" element={<PrivatePage allowedRoles={["admin"]} blockGuest><AdminDashboard /></PrivatePage>} />
                    <Route path="/configuracoes" element={<PrivatePage><Configuracoes /></PrivatePage>} />
                    <Route path="/notificacoes" element={<PrivatePage><Notificacoes /></PrivatePage>} />
                    <Route path="/perfil" element={<PrivatePage><Perfil /></PrivatePage>} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </GuestProvider>
            </ActiveAccountProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
