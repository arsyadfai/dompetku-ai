export const PAGE_SIZE = 10;

export function paginate<T>(items: readonly T[], requestedPage: number, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(pageCount, Math.max(1, requestedPage));
  const start = (page - 1) * pageSize;
  return {
    page, pageCount, total: items.length, first: items.length ? start + 1 : 0,
    last: Math.min(start + pageSize, items.length), rows: items.slice(start, start + pageSize)
  };
}

type LedgerTransaction = {id:number;date:string;type:"income"|"expense";amount:number};

/** Compute balances chronologically across all records, then optionally show a month. */
export function ledgerRows<T extends LedgerTransaction>(items: readonly T[], month = "all") {
  let running = 0;
  return [...items].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id).map(transaction=>{
    running += transaction.type === "income" ? transaction.amount : -transaction.amount;
    return {transaction,running};
  }).filter(row=>month==="all"||row.transaction.date.startsWith(month));
}
