insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b');
insert into currencies values ('USD',2); insert into countries values ('US','United States','USD',true);
insert into categories values ('c',null,'Cat',null); insert into products (id,name,category_id) values ('11111111-1111-1111-1111-111111111111','P','c');
insert into product_variants (id,product_id,sku) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','S');
insert into price_alerts (user_id,variant_id,type,currency,target_price) values ('00000000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222','price_target','USD',100);
grant usage on schema public to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select 'B sees alerts: ' || count(*) from price_alerts;
update price_alerts set paused = true; -- should affect 0 rows
select 'B sees products: ' || count(*) from products;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select 'A sees alerts: ' || count(*) from price_alerts;
select 'A sees audit_logs: ' || count(*) from audit_logs;
