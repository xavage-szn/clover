# Run these in the Supabase SQL editor

Open each file, copy everything, paste it into a new query in the SQL editor, press Run, and wait for "Success" before the next one.
Run them in this exact order. Running one a second time is safe.

| Order | File | What it adds |
| --- | --- | --- |
| 1 | `A1-of-A6.sql` | Tables for companies, holdings, trades, prices, loans and contracts |
| 2 | `A2-of-A6.sql` | Starting, repaying and flagging loans, plus loan offers with a repayment account |
| 3 | `A3-of-A6.sql` | Bot loan helper and the accept-offer change that turns a loan offer into a loan |
| 4 | `A4-of-A6.sql` | Settlement (first version), company registration, going live and listing shares |
| 5 | `A5-of-A6.sql` | Buying shares from an offering, the market buy and sell |
| 6 | `A6-of-A6.sql` | Dividends and profit, contract writing for every deal, notifications |
| 7 | `B1-of-B2.sql` | Lifecycle: settlement entitlement, DAO guard, reconcile and loss |
| 8 | `B2-of-B2.sql` | Settlement payout, first come first served, and profit rules |
| 9 | `C1-of-C2.sql` | Company deposit, partners, the new registration and the contract |
| 10 | `C2-of-C2.sql` | Listing queue release and the paid verified checkmark |

These assume the earlier migrations (up to `20260109000000_message_reads.sql`) are already applied.
