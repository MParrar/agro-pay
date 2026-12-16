import { useEffect, useRef, useState } from 'react';
import { useOnline } from '../lib/connection.js';

const RESTORED_VISIBLE_MS = 3000;

/** Warns when there's no internet, and briefly confirms when it comes back. */
export default function ConnectionBanner() {
  const online = useOnline();
  const [showRestored, setShowRestored] = useState(false);
  const wasOffline = useRef(!online);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setShowRestored(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setShowRestored(true);
    const timer = setTimeout(() => setShowRestored(false), RESTORED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [online]);

  if (!online) {
    return (
      <div role="alert" className="bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-amber-950 print:hidden">
        ⚠️ Sin conexión a internet. Los cambios no se guardarán hasta que vuelva la señal.
      </div>
    );
  }

  if (showRestored) {
    return (
      <div role="status" className="bg-green-600 px-4 py-2 text-center text-sm font-semibold text-white print:hidden">
        ✅ Conexión restablecida
      </div>
    );
  }

  return null;
}
