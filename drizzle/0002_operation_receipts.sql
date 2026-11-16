CREATE TABLE hangar_operations (
 owner TEXT NOT NULL,
 id TEXT NOT NULL,
 digest TEXT NOT NULL,
 revision INTEGER NOT NULL,
 PRIMARY KEY (owner,id)
);
