const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const dates = require('../lib/dates');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');

function createFixtureDb() {
  return {
    nextOrderId: 100,
    nextSettlementId: 1,
    orders: [
      { id: 1, date: '15/03/2022', customer: 'Asha', status: 'completed', total: 200 },
      { id: 2, date: '30/01/2022', customer: 'Bikram', status: 'completed', total: 300 },
      { id: 3, date: '28/12/2021', customer: 'Meera', status: 'completed', total: 400 }
    ],
    customers: [
      {
        id: 1,
        name: 'Meera',
        phone: '9000000001',
        openingBalance: 1000,
        totalBilled: 1432.01,
        totalSettled: 1200,
        balance: 1232.01
      }
    ],
    settlements: []
  };
}

describe('ShopLedger date sorting, filtering, and Khata settlement logic', () => {
  it('sorts mixed DD/MM/YYYY dates newest first by actual calendar date', () => {
    const db = createFixtureDb();
    const sorted = orders.list(db);
    assert.deepEqual(
      sorted.map((item) => item.date),
      ['15/03/2022', '30/01/2022', '28/12/2021']
    );
  });

  it('applies inclusive YYYY-MM-DD from and to filters across DD/MM/YYYY records', () => {
    const db = createFixtureDb();
    const ranged = orders.list(db, { from: '2022-01-30', to: '2022-03-15' });
    assert.deepEqual(
      ranged.map((item) => item.date),
      ['15/03/2022', '30/01/2022']
    );
  });

  it('normalizes both DD/MM/YYYY and YYYY-MM-DD into sortable YYYY-MM-DD keys', () => {
    assert.equal(dates.normalizeDateKey('15/03/2022'), '2022-03-15');
    assert.equal(dates.normalizeDateKey('2022-03-15'), '2022-03-15');
    assert.ok(dates.normalizeDateKey('28/12/2021') < dates.normalizeDateKey('30/01/2022'));
  });

  it('settles numeric and numeric-string 500 payments cleanly to leave Meera balance at 732.01', () => {
    const dbNumeric = createFixtureDb();
    const resNumeric = ledger.recordSettlement(dbNumeric, 1, 500, 'upi', 'Numeric test');
    assert.equal(resNumeric.ok, true);
    assert.equal(resNumeric.customer.totalSettled, 1700);
    assert.equal(resNumeric.customer.balance, 732.01);

    const dbString = createFixtureDb();
    const resString = ledger.recordSettlement(dbString, 1, '500', 'upi', 'String test');
    assert.equal(resString.ok, true);
    assert.equal(resString.customer.totalSettled, 1700);
    assert.equal(resString.customer.balance, 732.01);
  });

  it('rejects zero, negative, empty, and non-numeric settlement amounts without mutating state', () => {
    const db = createFixtureDb();
    const invalidInputs = [0, '0', -100, '-100', 'invalid', '', '   ', null, undefined, true, NaN, Infinity];
    for (const badValue of invalidInputs) {
      const outcome = ledger.recordSettlement(db, 1, badValue, 'cash', 'Invalid check');
      assert.equal(outcome.ok, false);
    }
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.customers[0].balance, 1232.01);
    assert.equal(db.settlements.length, 0);
  });
});
