import { useState, useCallback } from 'react';

export type ToastType = 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
}

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastType, message: string) => {
    const id = crypto.randomUUID();
    setToasts(prev => [...prev, { id, type, message }]);

    if (type === 'success') {
      setTimeout(() => removeToast(id), 3000);
    } else if (type === 'warning') {
      setTimeout(() => removeToast(id), 5000);
    }
    // error は手動解除のみ
  }, [removeToast]);

  return { toasts, addToast, removeToast };
}
