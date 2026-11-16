import {sqliteTable,text,integer,primaryKey} from 'drizzle-orm/sqlite-core';
export const hangars=sqliteTable('hangars',{owner:text('owner').primaryKey(),data:text('data').notNull(),revision:integer('revision').notNull().default(0),objectKey:text('object_key'),preserveData:integer('preserve_data').notNull().default(0)});
export const revisions=sqliteTable('hangar_revisions',{id:text('id').primaryKey(),owner:text('owner').notNull(),data:text('data').notNull(),created:text('created').notNull(),objectKey:text('object_key'),kind:text('kind'),summary:text('summary')});

export const restores=sqliteTable('hangar_restores',{id:text('id').primaryKey(),owner:text('owner').notNull(),digest:text('digest').notNull(),revision:integer('revision').notNull(),recoveryId:text('recovery_id').notNull()});

export const operations=sqliteTable('hangar_operations',{owner:text('owner').notNull(),id:text('id').notNull(),digest:text('digest').notNull(),revision:integer('revision').notNull()},t=>[primaryKey({columns:[t.owner,t.id]})]);
