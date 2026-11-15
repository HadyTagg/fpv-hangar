import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core';
export const hangars=sqliteTable('hangars',{owner:text('owner').primaryKey(),data:text('data').notNull(),revision:integer('revision').notNull().default(0)});
export const revisions=sqliteTable('hangar_revisions',{id:text('id').primaryKey(),owner:text('owner').notNull(),data:text('data').notNull(),created:text('created').notNull()});
