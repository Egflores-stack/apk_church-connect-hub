import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import ModulosPage from "./pages/ModulosPage";
import DashboardPage from "./pages/DashboardPage";
import IngresoDatosPage from "./pages/IngresoDatosPage";
import LoginPage from "./pages/LoginPage";
import MaestrosPage from "./pages/MaestrosPage";
import NinosPage from "./pages/NinosPage";
import AsistenciaPage from "./pages/AsistenciaPage";
import ReportesPage from "./pages/ReportesPage";
import ConfiguracionPage from "./pages/ConfiguracionPage";
import UsuariosPage from "./pages/UsuariosPage";
import StaffPage from "./pages/StaffPage";
import ChatsPage from "./pages/ChatsPage";
import EventosPage from "./pages/EventosPage";
import EventoDetailPage from "./pages/EventoDetailPage";
import CheckinPage from "./pages/CheckinPage";
import RetiroPage from "./pages/RetiroPage";
import AsistenteIaPage from "./pages/AsistenteIaPage";
import CoordinadoresPage from "./pages/CoordinadoresPage";
import MinisterioInfantilPage from "./pages/MinisterioInfantilPage";
import PublicRegistroPage from "./pages/PublicRegistroPage";
import FormacionCristianaPage from "./pages/FormacionCristianaPage";
import FormacionMaestrosPage from "./pages/FormacionMaestrosPage";
import PublicFormacionPage from "./pages/PublicFormacionPage";
import NotFound from "./pages/NotFound";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { GuestRoute } from "./components/GuestRoute";

const queryClient = new QueryClient();

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/registro-publico" element={<PublicRegistroPage />} />
      <Route path="/registro-publico/formacion-cristiana" element={<PublicFormacionPage />} />
      <Route path="/" element={<ProtectedRoute><ModulosPage /></ProtectedRoute>} />
      <Route path="/formacion-cristiana" element={<ProtectedRoute><FormacionCristianaPage /></ProtectedRoute>} />
      <Route path="/formacion-cristiana/maestros" element={<ProtectedRoute><FormacionMaestrosPage /></ProtectedRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/ministerio-infantil" element={<ProtectedRoute><MinisterioInfantilPage /></ProtectedRoute>} />
      <Route path="/servidores" element={<ProtectedRoute><Navigate to="/" replace /></ProtectedRoute>} />
      <Route path="/ofrendas-diezmo" element={<ProtectedRoute><Navigate to="/" replace /></ProtectedRoute>} />
      <Route path="/ingreso-datos" element={<ProtectedRoute><IngresoDatosPage /></ProtectedRoute>} />
      <Route path="/maestros" element={<ProtectedRoute><MaestrosPage /></ProtectedRoute>} />
      <Route path="/ninos" element={<ProtectedRoute><NinosPage /></ProtectedRoute>} />
      <Route path="/staff" element={<ProtectedRoute><StaffPage /></ProtectedRoute>} />
      <Route path="/asistencia" element={<ProtectedRoute><AsistenciaPage /></ProtectedRoute>} />
      <Route path="/eventos" element={<ProtectedRoute><EventosPage /></ProtectedRoute>} />
      <Route path="/eventos/:id" element={<ProtectedRoute><EventoDetailPage /></ProtectedRoute>} />
      <Route path="/eventos/:id/checkin" element={<ProtectedRoute><CheckinPage /></ProtectedRoute>} />
      <Route path="/eventos/:id/retiro" element={<ProtectedRoute><RetiroPage /></ProtectedRoute>} />
      <Route path="/coordinadores" element={<ProtectedRoute><CoordinadoresPage /></ProtectedRoute>} />
      <Route path="/walkie-talkie" element={<ProtectedRoute><ChatsPage /></ProtectedRoute>} />
      <Route path="/asistente-ia" element={<ProtectedRoute><AsistenteIaPage /></ProtectedRoute>} />
      <Route path="/reportes" element={<ProtectedRoute><ReportesPage /></ProtectedRoute>} />
      <Route path="/usuarios" element={<ProtectedRoute><UsuariosPage /></ProtectedRoute>} />
      <Route path="/parametrizacion" element={<ProtectedRoute><ConfiguracionPage /></ProtectedRoute>} />
      <Route path="/configuracion" element={<ProtectedRoute><ConfiguracionPage /></ProtectedRoute>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
