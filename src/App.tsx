import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import CasperParallaxBackground from './components/parallax/CasperParallaxBackground';
import { CatalogProvider, useCatalog, scrollBus } from './lib/store';
import { haptic, setBackButton, startParam } from './lib/tg';
import type { Product } from './lib/api';
import { ToastProvider, usePresence } from './components/ui';
import { IconHanger, IconParcel } from './components/icons';
import StockScreen from './screens/StockScreen';
import CustomScreen from './screens/CustomScreen';
import ProductSheet from './screens/ProductSheet';
import RequestSheet, { TermsSheet } from './screens/RequestSheet';

const AdminScreen = lazy(() => import('./screens/admin/AdminScreen'));

type Tab = 'stock' | 'custom';

function TabBar({ tab, hidden, onChange }: { tab: Tab; hidden: boolean; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" data-active={tab} data-hidden={hidden} role="tablist" aria-label="Разделы">
      <span className="tabbar__pill" aria-hidden="true" />
      <button className="tabbar__tab" role="tab" aria-selected={tab === 'stock'} onClick={() => onChange('stock')}>
        <IconHanger size={20} /> Наличие
      </button>
      <button className="tabbar__tab" role="tab" aria-selected={tab === 'custom'} onClick={() => onChange('custom')}>
        <IconParcel size={20} /> Под заказ
      </button>
    </nav>
  );
}

function Shell() {
  const { data, loading, reload } = useCatalog();
  const [tab, setTab] = useState<Tab>('stock');
  const [product, setProduct] = useState<Product | null>(null);
  const [productOpen, setProductOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [admin, setAdmin] = useState<{ open: boolean; route: string }>({ open: false, route: '' });
  const adminBack = useRef<(() => boolean) | null>(null);
  const stockRef = useRef<HTMLDivElement>(null);
  const customRef = useRef<HTMLDivElement>(null);

  const pd = usePresence(productOpen, 320);
  const adminPresence = usePresence(admin.open, 280);

  const switchTab = useCallback((t: Tab) => {
    setTab((cur) => {
      if (cur === t) {
        // повторный тап по вкладке — наверх
        const el = t === 'stock' ? stockRef.current : customRef.current;
        el?.scrollTo({ top: 0, behavior: 'smooth' });
        return cur;
      }
      haptic.select();
      const el = t === 'stock' ? stockRef.current : customRef.current;
      scrollBus.report(t, el?.scrollTop || 0);
      return t;
    });
  }, []);

  const openProduct = useCallback((p: Product) => { setProduct(p); setProductOpen(true); }, []);
  const closeProduct = useCallback(() => {
    setProductOpen(false);
    const el = tab === 'stock' ? stockRef.current : customRef.current;
    scrollBus.report(tab, el?.scrollTop || 0);
  }, [tab]);

  // глубокие ссылки: ?open=admin, ?open=product-edit-12, ?open=p-12
  const handledStart = useRef(false);
  useEffect(() => {
    // ждём свежий ответ сервера: в локальном кэше isAdmin всегда false
    if (handledStart.current || !data || loading) return;
    handledStart.current = true;
    const sp = startParam;
    if (data.isAdmin && sp === 'admin') setAdmin({ open: true, route: '' });
    const m = sp.match(/^product-edit-(\d+)$/);
    if (data.isAdmin && m) setAdmin({ open: true, route: `product/${m[1]}` });
    const v = sp.match(/^p-(\d+)$/);
    if (v) { const p = data.products.find((x) => x.id === Number(v[1])); if (p) openProduct(p); }
  }, [data, loading, openProduct]);

  // кнопка «назад» Telegram
  useEffect(() => {
    let handler: (() => void) | null = null;
    if (admin.open) handler = () => { if (!adminBack.current?.()) setAdmin({ open: false, route: '' }); };
    else if (requestOpen) handler = () => setRequestOpen(false);
    else if (termsOpen) handler = () => setTermsOpen(false);
    else if (productOpen) handler = closeProduct;
    else if (tab === 'custom') handler = () => switchTab('stock');
    setBackButton(handler ? () => { haptic.tap(); handler!(); } : null);
    // Esc на компьютере (Telegram Desktop) работает как «назад»
    const overlay = admin.open || requestOpen || termsOpen || productOpen;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && overlay && handler) handler(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [admin.open, requestOpen, termsOpen, productOpen, tab, closeProduct, switchTab]);

  const covered = productOpen;
  useEffect(() => {
    document.body.dataset.focus = String(productOpen || admin.open);
  }, [productOpen, admin.open]);
  const overlayOpen = productOpen || admin.open;

  return (
    <div className="app">
      <StockScreen
        state={tab === 'stock' ? 'center' : 'left'}
        covered={covered && tab === 'stock'}
        scrollRef={stockRef}
        onOpen={openProduct}
        onCustom={() => switchTab('custom')}
        onAdmin={() => setAdmin({ open: true, route: '' })}
      />
      <CustomScreen
        state={tab === 'custom' ? 'center' : 'right'}
        covered={covered && tab === 'custom'}
        scrollRef={customRef}
        onRequest={() => setRequestOpen(true)}
        onTerms={() => setTermsOpen(true)}
      />

      <TabBar tab={tab} hidden={overlayOpen} onChange={switchTab} />

      {pd.mounted && product && data && (
        <ProductSheet
          key={product.id}
          product={product}
          phase={pd.phase}
          settings={data.settings}
          onClose={closeProduct}
          onCustom={() => { closeProduct(); switchTab('custom'); setTimeout(() => setRequestOpen(true), 350); }}
        />
      )}

      <RequestSheet open={requestOpen} onClose={() => setRequestOpen(false)} settings={data?.settings} />
      <TermsSheet open={termsOpen} onClose={() => setTermsOpen(false)} text={data?.settings.termsText || ''} />

      {adminPresence.mounted && data?.isAdmin && (
        <Suspense fallback={null}>
          <AdminScreen
            phase={adminPresence.phase}
            initialRoute={admin.route}
            backRef={adminBack}
            onClose={() => { setAdmin({ open: false, route: '' }); reload(); }}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <CatalogProvider>
        <CasperParallaxBackground />
        <Shell />
      </CatalogProvider>
    </ToastProvider>
  );
}
