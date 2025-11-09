# Deployment Guide (Render, Railway, custom domains)

This app is a Node.js/Express server with EJS views and MongoDB. InfinityFree cannot run Node.js apps; deploy to a Node-capable host and point your domain/subdomain to it.

- Recommended hosts: Render (simple/free), Railway, Koyeb, Fly.io
- Database: MongoDB Atlas (recommended) or any reachable MongoDB

## Environment variables

Set these in your hosting provider's dashboard:

- SESSION_SECRET = a long random string
- MONGODB_URI = MongoDB connection string (e.g., mongodb+srv://user:pass@cluster.mongodb.net/carwash)
- MONGODB_DBNAME = carwash
- NODE_ENV = production

Optional (only if enabling OAuth):

- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET
- GOOGLE_CALLBACK_URL (e.g., https://your-domain.com/auth/google/callback)
- FACEBOOK_APP_ID
- FACEBOOK_APP_SECRET
- FACEBOOK_CALLBACK_URL (e.g., https://your-domain.com/auth/facebook/callback)

Note: The app listens on `process.env.PORT` set by the platform (no change required).

## Deploy on Render

1. Push your code to GitHub.
2. Create a new Web Service in Render → Build from GitHub repo.
3. Settings:
   - Runtime: Node "Web Service"
   - Build Command: `npm install`
   - Start Command: `npm start`
4. Add Environment variables (see above).
5. Deploy. Render will give you a URL like `https://yourapp.onrender.com`.
6. (Optional) Add a custom domain in Render, then create a CNAME at your DNS provider:
   - app.yourdomain.com → yourapp.onrender.com
7. Update OAuth callback URLs (if used) to match your domain.

## Deploy on Railway

1. Push your code to GitHub.
2. Create a new Railway project → Deploy from repo.
3. Railway auto-detects Node. If needed, set:
   - Install: `npm install`
   - Start: `npm start`
4. Add environment variables (see above) in Railway → Variables.
5. Deploy. You’ll get a URL like `https://yourapp.up.railway.app`.
6. (Optional) Add a custom domain in Railway and follow the DNS instructions.
7. Update OAuth callback URLs if enabled.

## Using your domain with InfinityFree DNS

InfinityFree free hosting cannot run Node.js, but you can still use your domain/subdomain:

- If InfinityFree manages your domain DNS:
  - Create a subdomain in their panel (e.g., app.yourdomain.com).
  - Add a CNAME record: `app` → `yourapp.onrender.com` (or your Railway host).
  - Use `https://app.yourdomain.com` to access the Node app hosted on Render/Railway.
- If you only have an InfinityFree free subdomain like `something.epizy.com`, DNS cannot be changed. Use a simple HTML page on InfinityFree that links or meta-redirects to your Node app URL.

## MongoDB Atlas setup

1. Create a free cluster at https://www.mongodb.com/atlas.
2. Create a database user and password; copy the connection string.
3. Network Access: allow your app to connect (either specific IPs or `0.0.0.0/0` for testing).
4. Set `MONGODB_URI` and `MONGODB_DBNAME` in your hosting env vars.

## Health checks and verification

- After deploy, open `/login` to verify the app is running.
- Confirm MongoDB connection by logging in; seed admin (admin@carwash.com / admin123) should exist.
- Test customer flow: services list, booking, promos, profile.
- If OAuth enabled, ensure callback URLs exactly match the deployed domain and path.

## Notes

- For HTTPS-only cookies, you may set `cookie: { secure: true }` in session when behind HTTPS.
- Remember to rotate `SESSION_SECRET` and store secrets securely.
- No build step is required beyond `npm install`; `npm start` runs `server.js`.
