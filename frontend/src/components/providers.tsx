"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { createContext, useCallback, useContext, useState } from "react";

type Toast = { id: number; text: string; bad?: boolean };
const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 7000 : 4000);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <ToastContext value={push}>
        {children}
        <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-[70] flex flex-col items-center gap-2 lg:bottom-6">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.p key={t.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className={`max-w-md px-5 py-3 text-sm text-white ${t.bad ? "bg-danger" : "bg-ink"}`}>
                {t.text}
              </motion.p>
            ))}
          </AnimatePresence>
        </div>
      </ToastContext>
    </MotionConfig>
  );
}
