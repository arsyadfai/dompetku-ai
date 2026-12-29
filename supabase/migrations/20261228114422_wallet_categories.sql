-- Additive multi-wallet and typed custom categories. No existing transaction is reassigned.
create table public.wallets (
  id bigint generated always as identity primary key check (id between 1 and 9007199254740991),
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  name text not null check (name=pg_catalog.btrim(name) and pg_catalog.char_length(name) between 1 and 60 and name !~ '[[:cntrl:]]'),
  kind text not null check (kind in ('bank','ewallet','cash','other')),
  opening_balance bigint not null check (opening_balance between 0 and 9007199254740991),
  archived boolean not null default false,
  created_at timestamptz not null default pg_catalog.now(),
  unique(user_id,id)
);
create unique index wallets_owner_name_idx on public.wallets(user_id,pg_catalog.lower(name));
create table public.wallet_transfers (
  id bigint generated always as identity primary key check (id between 1 and 9007199254740991),
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  request_id uuid not null default pg_catalog.gen_random_uuid(), unique(user_id,request_id), from_wallet_id bigint not null,
  to_wallet_id bigint not null,
  amount bigint not null check (amount between 1 and 9007199254740991),
  date date not null check(date between date '0001-01-01' and date '9999-12-31'),
  note text not null default '' check (note=pg_catalog.btrim(note) and pg_catalog.char_length(note)<=120),
  created_at timestamptz not null default pg_catalog.now(),
  check(from_wallet_id<>to_wallet_id),
  foreign key(user_id,from_wallet_id) references public.wallets(user_id,id) on delete restrict,
  foreign key(user_id,to_wallet_id) references public.wallets(user_id,id) on delete restrict
);
create index wallet_transfers_from_idx on public.wallet_transfers(user_id,from_wallet_id,id);
create index wallet_transfers_to_idx on public.wallet_transfers(user_id,to_wallet_id,id);
create table public.user_categories (
  id bigint generated always as identity primary key check(id between 1 and 9007199254740991),
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  type text not null check(type in ('income','expense')),
  name text not null check(name=pg_catalog.btrim(name) and pg_catalog.char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  color text not null default 'green' check(color in ('green','orange','blue','purple','gray')),
  archived boolean not null default false,
  created_at timestamptz not null default pg_catalog.now(),
  check(pg_catalog.lower(name) not in ('penjualan','operasional','gaji','pemasaran','transportasi','makanan','tagihan','lainnya','freelance','bonus','hadiah','hasil investasi','belanja','hunian','kesehatan','pendidikan','hiburan','keluarga','donasi','cicilan'))
);
create unique index user_categories_owner_type_name_idx on public.user_categories(user_id,type,pg_catalog.lower(name));
alter table public.transactions add column wallet_id bigint;
alter table public.transactions add foreign key(user_id,wallet_id) references public.wallets(user_id,id) on delete restrict;
create index transactions_user_wallet_idx on public.transactions(user_id,wallet_id,id);
-- Preserve existing labels and historical records, validate new/changed labels by owner.
alter table public.transactions drop constraint transactions_category_check;
alter table public.transactions add constraint transactions_category_check check(category=pg_catalog.btrim(category) and pg_catalog.char_length(category) between 1 and 40 and category !~ '[[:cntrl:]]');
alter table public.monthly_budgets drop constraint monthly_budgets_category_check;
alter table public.monthly_budgets add constraint monthly_budgets_category_check check(category=pg_catalog.btrim(category) and pg_catalog.char_length(category) between 1 and 40 and category !~ '[[:cntrl:]]');
create or replace function private.validate_wallet_category() returns trigger language plpgsql set search_path='' as $$
declare v_type text; v_id bigint; wallet_changed boolean;
begin
  if tg_table_name='transactions' then
    v_type:=new.type;
    wallet_changed := tg_op='INSERT'; if tg_op='UPDATE' then wallet_changed:=new.wallet_id is distinct from old.wallet_id; end if; if wallet_changed then
      if new.wallet_id is not null then
        perform 1 from public.wallets w where w.user_id=new.user_id and w.id=new.wallet_id and not w.archived for share;
        if not found then raise exception using errcode='23514',message='wallet_unavailable'; end if;
      end if;
    end if;
    if tg_op='UPDATE' then if new.category is not distinct from old.category and new.type is not distinct from old.type then return new; end if; end if;
  else
    v_type:='expense';
    if tg_op='UPDATE' then if new.category is not distinct from old.category then return new; end if; end if;
  end if;
  -- Legacy defaults accepted for compatibility; UI presents typed defaults.
  if new.category in ('Penjualan','Operasional','Gaji','Pemasaran','Transportasi','Makanan','Tagihan','Lainnya')
    or (v_type='income' and new.category in ('Freelance','Bonus','Hadiah','Hasil investasi'))
    or (v_type='expense' and new.category in ('Belanja','Hunian','Kesehatan','Pendidikan','Hiburan','Keluarga','Donasi','Cicilan')) then return new; end if;
  select c.id into v_id from public.user_categories c where c.user_id=new.user_id and c.type=v_type and c.name=new.category and not c.archived for share;
  if v_id is null then raise exception using errcode='23514',message='category_unavailable'; end if;
  return new;
end;
$$;
create trigger transactions_wallet_category before insert or update of category,type,wallet_id on public.transactions for each row execute function private.validate_wallet_category();
create trigger budgets_category before insert or update of category on public.monthly_budgets for each row execute function private.validate_wallet_category();
create or replace function private.validate_wallet_transfer() returns trigger language plpgsql set search_path='' as $$
declare n integer;
begin
  perform 1 from public.wallets w where w.user_id=new.user_id and w.id in(new.from_wallet_id,new.to_wallet_id) and not w.archived order by w.id for share;
  get diagnostics n=row_count;
  if n<>2 then raise exception using errcode='23514',message='wallet_unavailable'; end if;
  return new;
end;
$$;
create trigger validate_transfer_wallets before insert on public.wallet_transfers for each row execute function private.validate_wallet_transfer();
create trigger transfers_validate_date before insert on public.wallet_transfers for each row execute function private.validate_financial_write_date();
create trigger wallets_owner_immutable before update on public.wallets for each row execute function private.prevent_financial_owner_change();
create trigger categories_owner_immutable before update on public.user_categories for each row execute function private.prevent_financial_owner_change();
alter table public.wallets enable row level security; alter table public.wallets force row level security;
alter table public.wallet_transfers enable row level security; alter table public.wallet_transfers force row level security;
alter table public.user_categories enable row level security; alter table public.user_categories force row level security;
revoke all on public.wallets,public.wallet_transfers,public.user_categories from public,anon,authenticated;
grant select on public.wallets,public.wallet_transfers,public.user_categories to authenticated;
grant insert(name,kind,opening_balance),update(name,kind,archived) on public.wallets to authenticated;
grant insert(request_id,from_wallet_id,to_wallet_id,amount,date,note),delete on public.wallet_transfers to authenticated;
grant insert(type,name,color),update(color,archived) on public.user_categories to authenticated;
grant insert(wallet_id),update(wallet_id) on public.transactions to authenticated;
create policy wallet_select on public.wallets for select to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy wallet_insert on public.wallets for insert to authenticated with check(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy wallet_update on public.wallets for update to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active())) with check(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy transfer_select on public.wallet_transfers for select to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy transfer_insert on public.wallet_transfers for insert to authenticated with check(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy transfer_delete on public.wallet_transfers for delete to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy category_select on public.user_categories for select to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy category_insert on public.user_categories for insert to authenticated with check(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
create policy category_update on public.user_categories for update to authenticated using(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active())) with check(user_id=(select auth.uid()) and (select private.auth_poc_session_is_active()));
revoke all on function private.validate_wallet_category(),private.validate_wallet_transfer() from public,anon,authenticated;
-- Exact numeric aggregates returned as decimal strings; no lossy JSON numbers.
create function public.pundira_wallet_summary() returns jsonb language sql stable security invoker set search_path='' as $$
  with owner_ctx as (select auth.uid() as id where private.auth_poc_session_is_active()),
  flows as (select t.wallet_id,sum(case when t.type='income' then t.amount::numeric else -t.amount::numeric end) balance from public.transactions t join owner_ctx o on t.user_id=o.id group by t.wallet_id),
  outgoing as (select from_wallet_id id,sum(amount::numeric) amount from public.wallet_transfers t join owner_ctx o on t.user_id=o.id group by from_wallet_id),
  incoming as (select to_wallet_id id,sum(amount::numeric) amount from public.wallet_transfers t join owner_ctx o on t.user_id=o.id group by to_wallet_id),
  wallet_rows as (select w.id,w.name,w.kind,w.archived,w.opening_balance,
    w.opening_balance::numeric+coalesce(f.balance,0)+coalesce(i.amount,0)-coalesce(x.amount,0) balance
    from public.wallets w join owner_ctx o on w.user_id=o.id left join flows f on f.wallet_id=w.id left join outgoing x on x.id=w.id left join incoming i on i.id=w.id),
  unallocated as (select coalesce((select balance from flows where wallet_id is null),0) balance)
  select jsonb_build_object('wallets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'kind',kind,'archived',archived,'openingBalance',opening_balance::text,'balance',balance::text) order by id) from wallet_rows),'[]'::jsonb),
    'unallocated',(select balance::text from unallocated),'total',((select coalesce(sum(balance),0) from wallet_rows)+(select balance from unallocated))::text)
  where exists(select 1 from owner_ctx);
$$;
revoke all on function public.pundira_wallet_summary() from public,anon,authenticated;
grant execute on function public.pundira_wallet_summary() to authenticated;
