// Вкладка «Под заказ»: заявка, отзывы, живая лента «У нас заказывают», условия.
import { useMemo, type RefObject } from 'react';
import { useCatalog, scrollBus } from '../lib/store';
import type { FeedItem } from '../lib/api';
import { haptic, openLink } from '../lib/tg';
import { Img } from '../components/ui';
import { IconChevron, IconParcel, IconStar } from '../components/icons';

function OrderCard({ it }: { it: FeedItem }) {
  return (
    <div className="order">
      <span style={{ position: 'relative', width: 56, height: 56, flex: 'none', borderRadius: 12, overflow: 'hidden', background: '#0b0a09' }}>
        <Img image={it.image} className="order__img" alt="" />
      </span>
      <span className="order__text">
        <span className="order__brand" style={{ display: 'block' }}>{it.brand || it.title}</span>
        {it.brand && it.title && <span className="order__title" style={{ display: 'block' }}>{it.title}</span>}
      </span>
    </div>
  );
}

function Marquee({ items, reverse, speed }: { items: FeedItem[]; reverse?: boolean; speed: number }) {
  // дублируем ленту, чтобы прокрутка шла бесшовно
  const base = useMemo(() => {
    let arr = [...items];
    while (arr.length < 6) arr = [...arr, ...items];
    return arr;
  }, [items]);
  return (
    <div className="marquee" data-reverse={!!reverse} onPointerDown={() => haptic.soft()}>
      <div className="marquee__track" style={{ ['--dur' as string]: `${base.length * speed}s` }}>
        {[...base, ...base].map((it, i) => <OrderCard key={`${it.id}-${i}`} it={it} />)}
      </div>
    </div>
  );
}

export default function CustomScreen({ state, covered, onRequest, onTerms, scrollRef }: {
  state: 'center' | 'left' | 'right';
  covered: boolean;
  onRequest: () => void;
  onTerms: () => void;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const { data } = useCatalog();
  const s = data?.settings;
  const feed = useMemo(() => (data?.feed ?? []).filter((f) => f.active), [data]);
  const rowA = feed.filter((_, i) => i % 2 === 0);
  const rowB = feed.filter((_, i) => i % 2 === 1);

  return (
    <div
      ref={scrollRef}
      className="screen"
      data-state={state === 'center' ? undefined : state}
      data-covered={covered}
      onScroll={(e) => scrollBus.report('custom', e.currentTarget.scrollTop)}
    >
      <div className="screen__inner">
        <div className="custom reveal" key={state === 'center' ? 'on' : 'off'}>
          <h1 className="custom__title">под заказ</h1>
          <p className="custom__intro">{s?.customIntro}</p>

          <div className="custom__actions">
            <button className="btn btn--primary btn--block" onClick={() => { haptic.medium(); onRequest(); }}>
              <IconParcel size={22} /> Оставить заявку
            </button>
            <button className="btn btn--ghost btn--block" onClick={() => { haptic.tap(); openLink(s?.reviewsUrl || ''); }}>
              <IconStar size={20} /> Отзывы клиентов
            </button>
          </div>

          {feed.length > 0 && (
            <section className="feed" aria-label="Последние заказы">
              <div className="feed__head">
                <span className="live-dot" aria-hidden="true" />
                <h2 className="feed__title">Последние заказы</h2>
              </div>
              <Marquee items={feed.length > 3 ? rowA : feed} speed={6.5} />
              {feed.length > 3 && rowB.length > 0 && <Marquee items={rowB} reverse speed={7.5} />}
            </section>
          )}

          <button className="row-link" onClick={() => { haptic.tap(); onTerms(); }}>
            <div>Условия работы<span>Оплата, сроки, доставка</span></div>
            <IconChevron size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}
