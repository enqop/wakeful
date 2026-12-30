create table shows (
  name  text primary key,
  seats integer not null check (seats >= 0)
);

insert into shows values ('The Night Herons', 120);
