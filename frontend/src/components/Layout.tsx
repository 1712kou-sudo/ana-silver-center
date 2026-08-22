import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { ToastContainer } from './Toast';
import { useToast } from '../hooks/useToast';
import type { ToastType } from '../hooks/useToast';
import { createContext, useContext } from 'react';

interface ToastContextValue {
  addToast: (type: ToastType, message: string) => void;
}

export const ToastContext = createContext<ToastContextValue>({ addToast: () => {} });

export function useToastContext() {
  return useContext(ToastContext);
}

export function Layout() {
  const { toasts, addToast, removeToast } = useToast();
  return (
    <ToastContext.Provider value={{ addToast }}>
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="max-w-7xl mx-auto px-4 py-6">
          <Outlet />
        </main>
        <ToastContainer toasts={toasts} onRemove={removeToast} />
      </div>
    </ToastContext.Provider>
  );
}
