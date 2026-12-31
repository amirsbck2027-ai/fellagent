-- Fella for Supabase. Run once in the site's SQL editor, then run the fella.connect(...) line from the Connect page.
-- Lives in its own schema. It adds no triggers and changes none of the site's tables, so it can't slow down or break the site.
-- It only counts new rows. Names, messages and answers never leave this database.
--
-- To take it out:  select cron.unschedule('fella');  drop schema fella cascade;

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists fella;
revoke all on schema fella from public, anon, authenticated;

create table if not exists fella.config (
  one boolean primary key default true check (one),
  url text not null, secret text not null,
  beat_at timestamptz not null default 'epoch',
  -- The batch being sent. It stays here until Fella says it arrived.
  body jsonb, request bigint, sent_at timestamptz, tries int not null default 0
);
-- What to watch. `counts` is one query that returns a count for rows after $1 and up to $2.
create table if not exists fella.watch (
  label text primary key check (label ~ '^[A-Za-z][A-Za-z -]{0,31}$'),
  kind text not null check (kind in ('error', 'message', 'signup', 'form', 'payment', 'urgent', 'note')),
  counts text not null, link text not null default '',
  upto timestamptz not null default now(), fault text
);
alter table fella.config enable row level security;
alter table fella.watch enable row level security;

create or replace function fella.connect(p_url text, p_secret text) returns text language sql set search_path = '' as $$
  insert into fella.config (one, url, secret) values (true, p_url, p_secret)
  on conflict (one) do update set url = excluded.url, secret = excluded.secret, beat_at = 'epoch', body = null, request = null, tries = 0;
  update fella.watch set upto = now(), fault = null;
  select 'Connected. The first signal goes out within a minute.';
$$;

create or replace function fella.tick() returns text language plpgsql set search_path = '' as $$
declare c fella.config; w fella.watch; n bigint; ends timestamptz := now() - interval '3 seconds'; list jsonb := '[]'; code int; t text;
begin
  select * into c from fella.config for update skip locked;
  if not found then return 'not connected'; end if;

  if c.body is not null then
    select status_code into code from net._http_response where id = c.request;
    if code between 200 and 299 then
      update fella.config set body = null, request = null, tries = 0; c.body := null;
    elsif c.sent_at > now() - make_interval(secs => least(1800, 55 * power(2, least(c.tries, 6))::int)) then
      return 'waiting';
    end if;
  end if;

  if c.body is null then
    for w in select * from fella.watch order by label loop
      begin
        execute w.counts into n using w.upto, ends;
        if n > 0 then list := list || jsonb_build_object('kind', w.kind, 'label', w.label, 'n', n, 'link', w.link); end if;
        update fella.watch set upto = ends, fault = null where label = w.label;
      exception when others then
        update fella.watch set fault = left(sqlerrm, 200) where label = w.label;
      end;
    end loop;
    if list = '[]' and c.beat_at > now() - interval '10 minutes' then return 'nothing new'; end if;
    c.body := jsonb_build_object('batch', gen_random_uuid(), 'beat', true, 'events', list);
  end if;

  t := floor(extract(epoch from clock_timestamp()))::bigint::text;
  update fella.config set body = c.body, sent_at = now(), beat_at = now(), tries = tries + 1,
    request = net.http_post(url := c.url, body := c.body, timeout_milliseconds := 8000, headers := jsonb_build_object(
      'content-type', 'application/json', 'x-fella-time', t,
      'x-fella-sign', encode(extensions.hmac(t || '.' || c.body::text, c.secret, 'sha256'), 'hex')));
  return 'sent';
end $$;
revoke all on all functions in schema fella from public, anon, authenticated;
revoke all on all tables in schema fella from public, anon, authenticated;

select cron.schedule('fella', '* * * * *', 'select fella.tick()');

-- Say what to watch. Examples, change the table names to the site's own:
-- insert into fella.watch (label, kind, counts, link) values
--   ('New sign-ups', 'signup', 'select count(*) from public.profiles where created_at > $1 and created_at <= $2', 'https://example.com/admin'),
--   ('Contact form', 'message', 'select count(*) from public.contact where created_at > $1 and created_at <= $2', 'https://example.com/admin');
