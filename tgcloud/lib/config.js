// Постоянные настройки проекта. Редактируемые — в таблице settings (админка).

export const ADMIN_IDS = [5611584010, 839767456];

export const APP_URL = 'https://app9092398357.tgcloud.ai/';

export const DEFAULT_SETTINGS = {
  managerUsername: 'CeoCasper',
  channelUrl: 'https://t.me/ceo_casper',
  reviewsUrl: 'https://t.me/ceo_casper/a/1',
  // {товар} {размер} {цена} {ссылка} — пустые строки с незаполненными метками убираются
  buyTemplate: 'Привет! Хочу купить {товар}\nРазмер: {размер}\nЦена: {цена}\n{ссылка}',
  termsText:
    'Условия работы скоро появятся здесь.\n\nПока по любым вопросам пишите менеджеру — ответим и всё расскажем.',
  customIntro: 'Найдём и привезём любую вещь. Пришлите фото или ссылку — менеджер посчитает цену и сроки.',
  extraAdmins: [],
};

// Какие ключи настроек видит обычный покупатель.
export const PUBLIC_SETTING_KEYS = [
  'managerUsername', 'channelUrl', 'reviewsUrl', 'buyTemplate', 'termsText', 'customIntro',
];

export const DEFAULT_CATEGORIES = [
  { title: 'Худи и кофты', keywords: 'худи,hoodie,кофта,свитшот,sweatshirt,зипка,zip,свитер,sweater,лонгслив,longsleeve,кардиган,джемпер' },
  { title: 'Куртки', keywords: 'куртка,jacket,пуховик,ветровка,shell,бомбер,bomber,парка,parka,жилет,vest,анорак,овершот,пальто,coat,puffer' },
  { title: 'Футболки', keywords: 'футболка,tee,t-shirt,футба,майка,поло,polo,рубашка,shirt' },
  { title: 'Штаны', keywords: 'штаны,джинсы,jeans,брюки,pants,trousers,шорты,shorts,карго,cargo,джоггеры' },
  { title: 'Обувь', keywords: 'кроссовки,кеды,ботинки,sneakers,shoes,blazer,dunk,jordan,air force,yeezy,new balance,лоферы,сапоги,шлепки,тапки' },
  { title: 'Аксессуары', keywords: 'рюкзак,сумка,bag,кепка,cap,шапка,beanie,ремень,belt,очки,кошелек,кошелёк,wallet,шарф,перчатки,цепь,кольцо' },
];
