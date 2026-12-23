CREATE TABLE views (
  time INTEGER NOT NULL, -- Unix seconds
  path TEXT NOT NULL,
  source TEXT, -- where the visitor came from: '' if unknown, NULL if from another page of the blog
  country TEXT NOT NULL,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  device TEXT NOT NULL,
  visitor TEXT NOT NULL -- a hash that changes every day, see src/visitor.ts
) STRICT;

CREATE INDEX views_time ON views (time);

CREATE TABLE salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
) STRICT;
