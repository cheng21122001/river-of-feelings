-- brief_digest.sql — 给 morning brief 读的只读摘要。
-- 在 Supabase 控制台的 SQL Editor 里整段执行。
--
-- 为什么要这么绕：morning brief 跑在 Anthropic 云端，读不到本机文件，只能走网络。
-- 直接把账号密码交给它，等于把日记原文押在一句存在别人服务器上的明文密码后面。
-- 这里改成：云端只知道一个 token，token 能换来的东西被死死限制在
-- 「最近七天的心情标签和打卡项」——没有 note 正文，也没有任何写权限。
--
-- app 本身一行代码都不用改，读写照旧走 entries / daily_logs 的 RLS。

-- ============ 1) token → 用户 ============
create table if not exists public.brief_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

-- 开了 RLS 又不建任何策略，等于 anon / authenticated 谁都读不到这张表。
-- 只有下面那个 security definer 函数绕得过去。
alter table public.brief_tokens enable row level security;

-- ============ 2) 只读摘要函数 ============
-- security definer：以函数属主的身份跑，因此能越过 entries / daily_logs 的 RLS。
-- 安全全靠函数体本身收口——它只认 token 查出来的那一个 user_id，
-- 也只 select 聚合得出的字段，note 列从头到尾没有出现过。
-- 标 stable 是为了让 PostgREST 允许用 GET 调用（云端那边一条 curl 就够）。
create or replace function public.brief_digest(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid    uuid;
  today  date;
  probe  date;
  streak int := 0;
  days   json;
begin
  select user_id into uid from public.brief_tokens where token = p_token;

  -- token 不对就什么都不说，不区分「token 错」和「没数据」
  if uid is null then
    return json_build_object('ok', false);
  end if;

  -- 客户端写的 date 是设备本地日期，她在 UTC+8，这里跟着算
  today := (now() at time zone 'Asia/Singapore')::date;

  -- ---- 最近七天 ----
  with span as (
    select generate_series(today - 6, today, interval '1 day')::date as d
  ),
  e as (
    select date, mood, ts
      from public.entries
     where user_id = uid
       and coalesce(deleted, false) = false
       and date >= to_char(today - 6, 'YYYY-MM-DD')
       and date <= to_char(today, 'YYYY-MM-DD')
  ),
  -- 一天一个心情：取当天出现次数最多的那种，打平取最晚一条。
  -- 跟 app 里 store.dayMood 的规则一致，两边看到的必须是同一个字。
  tally as (
    select date, mood, count(*) as cnt, max(ts) as last_ts
      from e group by date, mood
  ),
  day_mood as (
    select date, (array_agg(mood order by cnt desc, last_ts desc))[1] as mood
      from tally group by date
  ),
  day_count as (
    select date, count(*) as n from e group by date
  ),
  day_items as (
    select date, array_agg(distinct item order by item) as items
      from public.daily_logs
     where user_id = uid
       and coalesce(deleted, false) = false
       and date >= to_char(today - 6, 'YYYY-MM-DD')
       and date <= to_char(today, 'YYYY-MM-DD')
     group by date
  )
  select json_agg(row_to_json(x) order by x.date)
    into days
    from (
      select to_char(span.d, 'YYYY-MM-DD')       as date,
             day_mood.mood                        as mood,
             coalesce(day_count.n, 0)             as entries,
             coalesce(day_items.items, '{}')      as items
        from span
        left join day_mood  on day_mood.date  = to_char(span.d, 'YYYY-MM-DD')
        left join day_count on day_count.date = to_char(span.d, 'YYYY-MM-DD')
        left join day_items on day_items.date = to_char(span.d, 'YYYY-MM-DD')
    ) x;

  -- ---- 连续记录天数 ----
  -- 今天还没记不算断：从昨天起算，否则每天早上 brief 都会显示 0。
  probe := today;
  if not exists (
    select 1 from public.entries
     where user_id = uid and coalesce(deleted, false) = false
       and date = to_char(today, 'YYYY-MM-DD')
  ) then
    probe := today - 1;
  end if;

  loop
    exit when not exists (
      select 1 from public.entries
       where user_id = uid and coalesce(deleted, false) = false
         and date = to_char(probe, 'YYYY-MM-DD')
    );
    streak := streak + 1;
    probe  := probe - 1;
    exit when streak > 3650;   -- 保险丝，别让脏数据把函数挂死
  end loop;

  return json_build_object(
    'ok',     true,
    'today',  to_char(today, 'YYYY-MM-DD'),
    'streak', streak,
    'days',   coalesce(days, '[]'::json)
  );
end;
$$;

-- 谁都别想直接调，除了匿名角色（brief 用的就是公开的 anon key）
revoke all on function public.brief_digest(text) from public;
grant execute on function public.brief_digest(text) to anon;

-- ============ 3) 发一个 token ============
-- 这个仓库是公开的（GitHub Pages 免费账号只能从公开仓库发布），
-- 所以真的 token 不写在这里。执行前把下面的 PASTE_TOKEN_HERE 换成实际那一串，
-- 换完的这一段别再提交回来。
--
-- 想自己生成一个新的：openssl rand -hex 24
-- 换 token 就是删一行、插一行，然后把 routine prompt 里那串跟着改掉。
insert into public.brief_tokens (token, user_id, note)
select 'PASTE_TOKEN_HERE',
       id,
       'morning brief（云端 routine）'
  from auth.users
 where email = 'riyeyuri07@gmail.com'
on conflict (token) do nothing;

-- 执行完可以在这里验一下，应该看到 ok:true 和七天的数组：
-- select public.brief_digest('PASTE_TOKEN_HERE');
