import type { Toast as ToastType, ToastType as TType } from '../hooks/useToast';

const COLORS: Record<TType, string> = {
  success: 'bg-green-50 border-green-400 text-green-800',
  warning: 'bg-yellow-50 border-yellow-400 text-yellow-800',
  error: 'bg-red-50 border-red-400 text-red-800',
};

interface Props {
  toasts: ToastType[];
  onRemove: (id: string) => void;
}

export function ToastContainer({ toasts, onRemove }: Props) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-80">
      {toasts.map(t => (
        <div key={t.id} className={`flex items-start justify-between p-3 border-l-4 rounded shadow-md ${COLORS[t.type]}`}>
          <span className="text-sm">{t.message}</span>
          <button onClick={() => onRemove(t.id)} className="ml-2 text-gray-400 hover:text-gray-600 text-xs">✕</button>
        </div>
      ))}
    </div>
  );
}
