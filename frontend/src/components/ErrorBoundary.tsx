import { Component, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { clearAuthSession } from "@/lib/auth";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("Frontend runtime error:", error);
  }

  handleGoHome = () => {
    window.location.assign("/");
  };

  handleLogout = () => {
    clearAuthSession();
    window.location.assign("/login");
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6">
          <div className="w-full max-w-md space-y-6 rounded-2xl border border-destructive/20 bg-card p-8 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
              <span className="text-2xl">⚠️</span>
            </div>
            
            <div className="space-y-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Ups, algo salió mal en esta sección
              </h1>
              <p className="text-sm text-muted-foreground">
                Ha ocurrido un error inesperado. Puedes intentar recargar la página, volver al inicio o cerrar sesión si el problema persiste.
              </p>
            </div>
            
            <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:justify-center">
              <Button type="button" onClick={this.handleGoHome}>
                Volver al Inicio
              </Button>
              <Button type="button" variant="outline" onClick={this.handleLogout}>
                Cerrar sesión
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
