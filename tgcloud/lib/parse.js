// Разбор постов канала в карточку товара. Чистые функции, без SDK.
//
// Типичный пост:
//   худи gucci
//   cond 9/10 (нюанс)
//   size L (фит скину)
//   price 15.500
//   #ВНАЛИЧИИ
//   доставка / авито/яндекс/СДЭК / +11%/припей
//   @CeoCasper

const BRANDS = [
  ['cp company', 'C.P. Company'], ['c.p. company', 'C.P. Company'], ['c.p.company', 'C.P. Company'], ['cp', 'C.P. Company'],
  ['stone island', 'Stone Island'], ['off white', 'Off-White'], ['off-white', 'Off-White'], ['offwhite', 'Off-White'],
  ['gucci', 'Gucci'], ['prada', 'Prada'], ['balenciaga', 'Balenciaga'], ['burberry', 'Burberry'], ['moncler', 'Moncler'],
  ['aape', 'AAPE'], ['bape', 'BAPE'], ['a bathing ape', 'BAPE'], ['nike', 'Nike'], ['jordan', 'Jordan'], ['adidas', 'Adidas'],
  ['yeezy', 'Yeezy'], ['new balance', 'New Balance'], ['asics', 'ASICS'], ['salomon', 'Salomon'], ['readymade', 'Readymade'],
  ['goth money records', 'Goth Money Records'], ['goth money', 'Goth Money Records'], ['the north face', 'The North Face'],
  ['tnf', 'The North Face'], ['north face', 'The North Face'], ['carhartt', 'Carhartt'], ['stussy', 'Stüssy'], ['stüssy', 'Stüssy'],
  ['supreme', 'Supreme'], ['palm angels', 'Palm Angels'], ['vetements', 'Vetements'], ['rick owens', 'Rick Owens'],
  ['maison margiela', 'Maison Margiela'], ['margiela', 'Maison Margiela'], ['dior', 'Dior'], ['louis vuitton', 'Louis Vuitton'],
  ['lv', 'Louis Vuitton'], ['chrome hearts', 'Chrome Hearts'], ['ralph lauren', 'Ralph Lauren'], ['polo ralph lauren', 'Ralph Lauren'],
  ['lacoste', 'Lacoste'], ["arc'teryx", "Arc'teryx"], ['arcteryx', "Arc'teryx"], ['represent', 'Represent'],
  ['essentials', 'Essentials'], ['fear of god', 'Fear of God'], ['amiri', 'Amiri'], ['dsquared2', 'Dsquared2'], ['dsquared', 'Dsquared2'],
  ['moschino', 'Moschino'], ['versace', 'Versace'], ['armani', 'Armani'], ['hugo boss', 'Hugo Boss'], ['boss', 'Boss'],
  ['champion', 'Champion'], ['napapijri', 'Napapijri'], ['kenzo', 'Kenzo'], ['givenchy', 'Givenchy'], ['valentino', 'Valentino'],
  ['acne studios', 'Acne Studios'], ['ami paris', 'AMI Paris'], ['jacquemus', 'Jacquemus'], ['loewe', 'Loewe'],
  ['bottega veneta', 'Bottega Veneta'], ['fendi', 'Fendi'], ['celine', 'Celine'], ['y-3', 'Y-3'], ['yohji yamamoto', 'Yohji Yamamoto'],
  ['comme des garcons', 'Comme des Garçons'], ['cdg', 'Comme des Garçons'], ['undercover', 'Undercover'], ['raf simons', 'Raf Simons'],
  ['helmut lang', 'Helmut Lang'], ['diesel', 'Diesel'], ['true religion', 'True Religion'], ['ed hardy', 'Ed Hardy'],
  ['von dutch', 'Von Dutch'], ['corteiz', 'Corteiz'], ['trapstar', 'Trapstar'], ['broken planet', 'Broken Planet'],
  ['hellstar', 'Hellstar'], ['sp5der', 'Sp5der'], ['gallery dept', 'Gallery Dept.'], ['palace', 'Palace'], ['kith', 'Kith'],
  ['fred perry', 'Fred Perry'], ['tommy hilfiger', 'Tommy Hilfiger'], ['tommy', 'Tommy Hilfiger'], ['levis', "Levi's"], ["levi's", "Levi's"],
  ['evisu', 'Evisu'], ['enfants riches deprimes', 'Enfants Riches Déprimés'], ['erd', 'Enfants Riches Déprimés'],
  ['vivienne westwood', 'Vivienne Westwood'], ['alyx', '1017 ALYX 9SM'], ['mastermind', 'Mastermind'], ['neighborhood', 'Neighborhood'],
  ['wtaps', 'WTAPS'], ['human made', 'Human Made'], ['kapital', 'Kapital'], ['our legacy', 'Our Legacy'], ['cav empt', 'Cav Empt'],
  ['oakley', 'Oakley'], ['puma', 'Puma'], ['reebok', 'Reebok'], ['vans', 'Vans'], ['converse', 'Converse'], ['timberland', 'Timberland'],
  ['dr martens', 'Dr. Martens'], ['dr. martens', 'Dr. Martens'], ['ugg', 'UGG'], ['canada goose', 'Canada Goose'],
  ['moose knuckles', 'Moose Knuckles'], ['patagonia', 'Patagonia'], ['columbia', 'Columbia'], ['nautica', 'Nautica'],
  ['massimo osti', 'Massimo Osti'], ['weekend offender', 'Weekend Offender'], ['ma.strum', 'Ma.Strum'], ['paul & shark', 'Paul & Shark'],
];

const STATUS_WORDS = [
  [/^(едет|в пути)[!.\s]*$/i, { badge: 'едет' }],
  [/^(продано|sold|sold out)[!.\s]*$/i, { status: 'sold' }],
  [/^(бронь|забронировано|reserved)[!.\s]*$/i, { status: 'reserved' }],
  [/^(новинка|new|new in)[!.\s]*$/i, { badge: 'новинка' }],
];

const NOISE = [
  /^#/,                                   // хэштеги отдельной строкой
  /^@\w+/,                                // @CeoCasper
  /^доставка/i,
  /авито|яндекс|сдэк|cdek|boxberry|почта/i,
  /^\+?\d+\s*%/,                          // +11%/припей
  /припей/i,
  /^https?:\/\//i,
  /^t\.me\//i,
  /^[\s\p{P}\p{S}\p{Extended_Pictographic}]*$/u, // пустые / только эмодзи и знаки
];

const SIZE_RE = /^(?:размер|size|разм\.?|р-р)\s*[:\-]?\s*(.+)$/i;
const COND_RE = /^(?:cond|condition|состояние|сост\.?)\s*[:\-]?\s*(.+)$/i;
const PRICE_RE = /^(?:price|цена|стоимость|прайс)\s*[:\-]?\s*(.+)$/i;
const BARE_SIZE_RE = /^(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|one size|os|\d{2}(?:[.,]5)?)(?:\s*\(.*\))?(?:\s*(?:бирка|tag).*)?$/i;
const BARE_COND_RE = /^(\d{1,2}(?:[.,]5)?\s*\/\s*10)\b(.*)$/;
const BARE_PRICE_RE = /^(\d{1,3}(?:[ .,  ]\d{3})+|\d{3,7})\s*(?:₽|р\.?|руб\.?|rub)?$/i;

export function parsePrice(s) {
  if (!s) return null;
  const m = String(s).match(/(\d{1,3}(?:[ .,  ]\d{3})+|\d+)/);
  if (!m) return null;
  const n = parseInt(m[1].replace(/[ .,  ]/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function detectBrand(text) {
  const t = ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}.'&\- ]+/gu, ' ').replace(/\s+/g, ' ')} `;
  // все совпадения; длинные названия важнее коротких на том же месте (cp company > cp)
  const hits = [];
  for (const [needle, name] of BRANDS) {
    const idx = t.indexOf(` ${needle} `);
    if (idx >= 0) hits.push({ idx, end: idx + needle.length, name, len: needle.length });
  }
  hits.sort((a, b) => a.idx - b.idx || b.len - a.len);
  const picked = [];
  for (const h of hits) {
    if (picked.some((p) => h.idx < p.end && p.idx < h.end)) continue; // перекрывается с уже выбранным
    if (!picked.some((p) => p.name === h.name)) picked.push(h);
  }
  return picked.slice(0, 2).map((p) => p.name).join(' × ');
}

export function guessCategory(text, cats, size) {
  const t = String(text).toLowerCase();
  const num = parseFloat(String(size || '').replace(',', '.'));
  if (/^\d{2}([.,]5)?\b/.test(String(size || '').trim()) && num >= 35 && num <= 48) {
    const shoes = (cats || []).find((c) => /кроссовки|обувь/i.test(c.keywords + c.title));
    if (shoes && !(cats || []).some((c) => c !== shoes && String(c.keywords).split(',').some((k) => k.trim() && t.includes(k.trim().toLowerCase())))) return shoes.id;
  }
  let best = null;
  for (const c of cats || []) {
    for (const kw of String(c.keywords || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if (t.includes(kw) && (!best || kw.length > best.len)) best = { id: c.id, len: kw.length };
    }
  }
  return best ? best.id : null;
}

export function parsePost(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  const tags = (text.match(/#[\p{L}\p{N}_]+/gu) || []).map((s) => s.slice(1).toLowerCase());
  const out = { title: '', brand: '', size: '', condition: '', price: null, badge: '', status: 'active', description: '', tags };
  const rest = [];
  for (let line of text.split('\n')) {
    line = line.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const st = STATUS_WORDS.find(([re]) => re.test(line));
    if (st) { Object.assign(out, st[1]); continue; }
    let m;
    if ((m = line.match(SIZE_RE))) { out.size = out.size || m[1].trim(); continue; }
    if ((m = line.match(COND_RE))) { out.condition = out.condition || m[1].trim(); continue; }
    if ((m = line.match(PRICE_RE))) { out.price = out.price ?? parsePrice(m[1]); continue; }
    if (NOISE.some((re) => re.test(line))) continue;
    // строку с хэштегом в конце чистим от хэштегов
    const clean = line.replace(/#[\p{L}\p{N}_]+/gu, '').replace(/@\w+/g, '').trim();
    if (!clean) continue;
    if (out.title) {
      if (!out.price && BARE_PRICE_RE.test(clean)) { out.price = parsePrice(clean); continue; }
      if (!out.condition && (m = clean.match(BARE_COND_RE))) { out.condition = (m[1].replace(/\s+/g, '') + m[2]).trim(); continue; }
      if (!out.size && BARE_SIZE_RE.test(clean)) { out.size = clean; continue; }
    }
    if (!out.title) { out.title = clean; continue; }
    rest.push(clean);
  }
  out.description = rest.join('\n');
  out.brand = detectBrand(out.title) || detectBrand(text);
  if (tags.includes('подзаказ') && !out.badge) out.badge = 'под заказ';
  return out;
}

// Шаблон сообщения менеджеру: строки с пустыми метками выкидываются.
export function fillTemplate(tpl, vars) {
  return String(tpl)
    .split('\n')
    .map((line) => {
      let empty = false;
      const res = line.replace(/\{(\S+?)\}/g, (_, k) => {
        const v = vars[k];
        if (v === undefined || v === null || v === '') { empty = true; return ''; }
        return String(v);
      });
      return empty ? null : res;
    })
    .filter((l) => l !== null)
    .join('\n')
    .trim();
}
