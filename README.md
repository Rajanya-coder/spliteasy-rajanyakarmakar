# SplitEasy

SplitEasy helps a group of friends or roommates record shared expenses and see exactly who owes whom.

## Run locally

1. Install Node.js and MongoDB.
2. Install dependencies with `npm install`.
3. Start MongoDB, then set `MONGODB_URI` to your connection string (for example, `mongodb://127.0.0.1:27017/spliteasy`).
4. Start the API with `npm run dev:api` and the React app with `npm run dev` in separate terminals.
5. Open the URL printed by Vite.

Add friends to your circle, record an expense, choose who shared it, and SplitEasy will calculate balances and suggested payments. Amounts are split in cents so the shares always add up exactly.

Run the focused balance tests with `npm test`. Create a production frontend build with `npm run build`; `npm start` serves that build and the API.