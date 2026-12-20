import { table, integer, text, blob, boolean, json, index, sql } from 'sdk/db';

// Товары витрины «Наличие».
export const products = table('products', {
  id:          integer('id').primaryKey({ autoIncrement: true }),
  title:       text('title').notNull().default(''),
  brand:       text('brand').notNull().default(''),
  categoryId:  integer('category_id'),
  price:       integer('price'),                              // рубли; null — «цена по запросу»
  size:        text('size').notNull().default(''),
  condition:   text('condition').notNull().default(''),       // «9/10 (нюанс)»
  description: text('description').notNull().default(''),
  postUrl:     text('post_url').notNull().default(''),        // ссылка на пост в канале
  status:      text('status').notNull().default('active'),    // active | reserved | sold | hidden
  badge:       text('badge').notNull().default(''),           // «едет», «под заказ»…
  extImages:   json('ext_images'),                            // статичные/внешние картинки (демо)
  importKey:   text('import_key').unique(),                   // ключ импорта из поста (альбом/сообщение)
  isDemo:      boolean('is_demo').default(false),
  createdAt:   integer('created_at').notNull().default(sql`(unixepoch())`),
  updatedAt:   integer('updated_at').notNull().default(sql`(unixepoch())`),
}, (t) => ({
  statusIdx: index('idx_products_status').on(t.status),
}));

// Все картинки: товаров, ленты «У нас заказывают», заявок. Байты — прямо в базе.
export const images = table('images', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  owner:     text('owner').notNull().default('pending'),      // product | showcase | request | pending
  ownerId:   integer('owner_id').notNull().default(0),
  sort:      integer('sort').notNull().default(0),
  mime:      text('mime').notNull().default('image/jpeg'),
  thumb:     blob('thumb'),
  full:      blob('full'),
  width:     integer('width'),
  height:    integer('height'),
  fileId:    text('file_id'),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch())`),
}, (t) => ({
  ownerIdx: index('idx_images_owner').on(t.owner, t.ownerId),
}));

export const categories = table('categories', {
  id:       integer('id').primaryKey({ autoIncrement: true }),
  title:    text('title').notNull(),
  keywords: text('keywords').notNull().default(''),           // для автокатегорий при импорте, через запятую
  sort:     integer('sort').notNull().default(0),
});

// Лента «У нас заказывают».
export const showcase = table('showcase', {
  id:       integer('id').primaryKey({ autoIncrement: true }),
  brand:    text('brand').notNull().default(''),
  title:    text('title').notNull().default(''),
  imageId:  integer('image_id'),
  imageUrl: text('image_url').notNull().default(''),
  sort:     integer('sort').notNull().default(0),
  active:   boolean('active').default(true),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch())`),
});

export const settings = table('settings', {
  key:   text('key').primaryKey(),
  value: json('value'),
});

// Заявки «под заказ» (история; сами заявки уходят админам в бота).
export const requests = table('requests', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  userId:    integer('user_id').notNull(),
  username:  text('username').notNull().default(''),
  name:      text('name').notNull().default(''),
  text:      text('text').notNull().default(''),
  status:    text('status').notNull().default('draft'),     // draft | sent
  createdAt: integer('created_at').notNull().default(sql`(unixepoch())`),
});
