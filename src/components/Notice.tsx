import { Clock, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Aviso discreto em âmbar: mês em andamento (clock) ou inconsistência de cadastro (alert). */
export function Notice({ children, icon = "clock", className, discreto }: { children: React.ReactNode; icon?: "clock" | "alert"; className?: string; discreto?: boolean }) {
  const Icon = icon === "clock" ? Clock : TriangleAlert;
  // Discreto: uma linha de apoio, sem caixa, para avisos que se repetem em todas as telas (mês em andamento).
  if (discreto) return (
    <p role="status" className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <Icon className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
  return (
    <div role="status" className={cn("flex items-start gap-2.5 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground", className)}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
