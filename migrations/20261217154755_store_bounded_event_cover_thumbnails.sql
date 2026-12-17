-- Compact JPEG thumbnails only. Never store the original upload or client filenames.
alter table public.events add column cover_jpeg text not null default ''
 check(cover_jpeg='' or (octet_length(cover_jpeg)<=60000 and cover_jpeg ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'
 and substring(decode(cover_jpeg,'base64') from 1 for 3)=decode('ffd8ff','hex')
 and right(encode(decode(cover_jpeg,'base64'),'hex'),4)='ffd9'));
grant select(cover_jpeg) on public.events to anon;
grant insert(cover_jpeg),update(cover_jpeg) on public.events to authenticated;
create function public.published_cover(p_id uuid) returns text language sql stable security definer set search_path='' as $$
 select cover_jpeg from public.events where id=p_id and status='published'
$$;
revoke all on function public.published_cover(uuid) from public;
grant execute on function public.published_cover(uuid) to anon,authenticated;
