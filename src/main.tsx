import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ActiveAccountProvider } from "./contexts/ActiveAccountContext";
import { GuestProvider } from "./contexts/GuestContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { AccountSelectorModal } from "./components/account/AccountSelectorModal";
import { LoadingAptus } from "./components/brand/LoadingAptus";
import { Toaster } from "./components/ui/sonner";
import NotFound from "./pages/NotFound";
import "./index.css";
import { registerSW } from "virtual:pwa-register";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Auditoria = lazy(() => import("./pages/Auditoria"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ComunicacoesAdmin = lazy(() => import("./pages/ComunicacoesAdmin"));
const Dinheiro = lazy(() => import("./pages/Dinheiro"));
const DocumentosEmpresa = lazy(() => import("./pages/DocumentosEmpresa"));
const EmpresaMembros = lazy(() => import("./pages/EmpresaMembros"));
const EnviarSaft = lazy(() => import("./pages/EnviarSaft"));
const Explorar = lazy(() => import("./pages/Explorar"));
const Faturacao = lazy(() => import("./pages/Faturacao"));
const FinanciadorPortal = lazy(() => import("./pages/FinanciadorPortal"));
const LandingAnalytics = lazy(() => import("./pages/LandingAnalytics"));
const Login = lazy(() => import("./pages/Login"));
const MinhaEmpresa = lazy(() => import("./pages/MinhaEmpresa"));
const Notificacoes = lazy(() => import("./pages/Notificacoes"));
const PainelBanco = lazy(() => import("./pages/PainelBanco"));
const PoliticaPrivacidade = lazy(() => import("./pages/PoliticaPrivacidade"));
const PedidosCredito = lazy(() => import("./pages/PedidosCredito"));
const Perfil = lazy(() => import("./pages/Perfil"));
const Proformas = lazy(() => import("./pages/Proformas"));
const RecuperarSenha = lazy(() => import("./pages/RecuperarSenha"));
const RedefinirSenha = lazy(() => import("./pages/RedefinirSenha"));
const Registar = lazy(() => import("./pages/Registar"));
const RedeGiro = lazy(() => import("./pages/RedeGiro"));
const Sazonalidade = lazy(() => import("./pages/Sazonalidade"));
const Seguros = lazy(() => import("./pages/Seguros"));
const Simulador = lazy(() => import("./pages/Simulador"));
const TermosDeUso = lazy(() => import("./pages/TermosDeUso"));

const queryClient = new QueryClient();

// Garante que o utilizador vê sempre a última versão publicada:
// assim que existir uma nova build, o service worker é substituído e a página recarrega.
registerSW({
  immediate: true,
  onNeedRefresh() {
    window.location.reload();
  },
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AuthProvider>
        <ActiveAccountProvider>
          <GuestProvider>
            <Suspense fallback={<LoadingAptus label="A carregar a página" />}>
              <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/registar" element={<Registar />} />
              <Route path="/recuperar-senha" element={<RecuperarSenha />} />
              <Route path="/redefinir-senha" element={<RedefinirSenha />} />
              <Route path="/simulador" element={<Simulador />} />
              <Route path="/explorar" element={<Explorar />} />
              <Route path="/termos" element={<TermosDeUso />} />
              <Route path="/privacidade" element={<PoliticaPrivacidade />} />
              <Route path="/saft" element={<ProtectedRoute><EnviarSaft /></ProtectedRoute>} />
              <Route path="/proformas" element={<ProtectedRoute><Proformas /></ProtectedRoute>} />
              <Route path="/faturas" element={<ProtectedRoute><Faturacao /></ProtectedRoute>} />
              <Route path="/credito" element={<ProtectedRoute><PedidosCredito /></ProtectedRoute>} />
              <Route path="/documentos" element={<ProtectedRoute><DocumentosEmpresa /></ProtectedRoute>} />
              <Route path="/empresa/membros" element={<ProtectedRoute><EmpresaMembros /></ProtectedRoute>} />
              <Route path="/empresa" element={<ProtectedRoute><MinhaEmpresa /></ProtectedRoute>} />
              <Route path="/dinheiro" element={<ProtectedRoute><Dinheiro /></ProtectedRoute>} />
              <Route path="/sazonalidade" element={<ProtectedRoute><Sazonalidade /></ProtectedRoute>} />
              <Route path="/rede-giro" element={<ProtectedRoute allowGuest><RedeGiro /></ProtectedRoute>} />
              <Route path="/seguros" element={<ProtectedRoute><Seguros /></ProtectedRoute>} />
              <Route path="/notificacoes" element={<ProtectedRoute><Notificacoes /></ProtectedRoute>} />
              <Route path="/perfil" element={<ProtectedRoute><Perfil /></ProtectedRoute>} />
              <Route path="/configuracoes" element={<ProtectedRoute><Configuracoes /></ProtectedRoute>} />
              <Route
                path="/dashboard"
                element={<ProtectedRoute allowGuest><Dashboard /></ProtectedRoute>}
              />
              <Route
                path="/banco"
                element={<ProtectedRoute><PainelBanco /></ProtectedRoute>}
              />
              <Route
                path="/auditoria"
                element={<ProtectedRoute blockGuest><Auditoria /></ProtectedRoute>}
              />
              <Route
                path="/admin"
                element={<ProtectedRoute blockGuest><AdminDashboard /></ProtectedRoute>}
              />
              <Route
                path="/admin/landing-analytics"
                element={<ProtectedRoute blockGuest><LandingAnalytics /></ProtectedRoute>}
              />
              <Route
                path="/admin/comunicacoes"
                element={<ProtectedRoute blockGuest><ComunicacoesAdmin /></ProtectedRoute>}
              />
              <Route
                path="/financiador/pedidos/:id"
                element={<ProtectedRoute blockGuest><FinanciadorPortal /></ProtectedRoute>}
              />
              <Route
                path="/financiador/*"
                element={<ProtectedRoute blockGuest><FinanciadorPortal /></ProtectedRoute>}
              />
              <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            <AccountSelectorModal />
            <Toaster />
          </GuestProvider>
        </ActiveAccountProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>,
);
