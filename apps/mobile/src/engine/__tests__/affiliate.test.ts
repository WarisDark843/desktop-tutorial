import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withAffiliate } from '../../data/affiliate';

const P = [{ hosts: ['amazon.in'], param: 'tag', id: 'pricex-21' }, { hosts: ['flipkart.com'], param: 'affid', id: 'abc' }, { hosts: ['amazon.com'], param: 'tag', id: undefined }];
test('adds tag for configured exact domains only', () => {
  assert.deepEqual(withAffiliate('https://www.amazon.in/dp/B0X?th=1', P), { url: 'https://www.amazon.in/dp/B0X?th=1&tag=pricex-21', affiliate: true });
  assert.equal(withAffiliate('https://www.flipkart.com/p/itm1', P).url, 'https://www.flipkart.com/p/itm1?affid=abc');
  assert.equal(withAffiliate('https://amazon.com/dp/1', P).affiliate, false); // no id configured
  assert.equal(withAffiliate('https://amazon.in.evil.example/x', P).affiliate, false); // look-alike host
  assert.equal(withAffiliate('http://www.amazon.in/x', P).affiliate, false); // not https
  assert.equal(withAffiliate('not a url', P).affiliate, false);
});
test('replaces an existing tag instead of keeping someone else\'s', () => {
  assert.equal(withAffiliate('https://www.amazon.in/dp/B0X?tag=other-21', P).url, 'https://www.amazon.in/dp/B0X?tag=pricex-21');
});
