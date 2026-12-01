import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Truck, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
  meta?: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 5500);
    return () => clearTimeout(timer);
  }, [toast.id, paused, onDismiss]);

  const borderClass =
    toast.type === 'error'
      ? 'border-red-700/25 border-l-red-600'
      : toast.type === 'info'
        ? 'border-orange-600/25 border-l-[#EA580C]'
        : 'border-emerald-700/25 border-l-emerald-700';

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto bg-white border border-l-4 ${borderClass} rounded-xl shadow-lg p-4 flex items-start gap-3 transition-all`}
    >
      <div className="shrink-0 mt-0.5">
        {toast.type === 'error' ? (
          <AlertCircle className="w-5 h-5 text-red-600" />
        ) : toast.type === 'info' ? (
          <Truck className="w-5 h-5 text-[#EA580C]" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-emerald-700" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="font-display text-sm font-semibold text-[#0F2419]">
          {toast.title}
        </p>
        <p className="text-xs sm:text-sm text-[#3B5246] mt-0.5 leading-snug">
          {toast.message}
        </p>
        {toast.meta && (
          <p className="text-[11px] text-emerald-800 font-medium mt-1.5 leading-snug">
            {toast.meta}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="p-1 rounded-lg text-[#3B5246] hover:text-[#0F2419] hover:bg-emerald-50 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
