# DamnSnakes (phone-friendly upload, no database)

All files sit in one folder. Upload them to a GitHub repo, then deploy the repo on a Node host (the free tier works).
Set the settings from env-example.txt as environment variables in the host's dashboard.

Build command: npm install   |   Start command: npm start   |   Node 20.6 or newer

No database or disk is needed. Payment requests and sessions are signed with SESSION_SECRET, and the blockchain is the record of payments.
Keep SESSION_SECRET the same forever: changing it cancels every unpaid request and every active session.

Entry fee: $1.20 in SOL for 24 hours of play, paid to BUSINESS_ADDRESS. Not a deposit; no balances or withdrawals.
Make one real $1.20 payment yourself before launch; it hasn't been tested against live Solana.
