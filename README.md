# Long Conquest
A slow multiplayer world domination game. Static site (GitHub Pages) with Supabase for accounts and orders.

- `engine.js` rebuilds the whole world from everyone's timestamped orders
- `app.js` screens, accounts and sync
- `schema.sql` database tables and access rules

Open `index.html?practice` to try it alone without an account.

Setup: in Supabase, turn off Authentication > Sign In / Providers > Email > Confirm email (the built-in mailer only reaches project team members).
The first account to save a name owns the world and can start new seasons.
