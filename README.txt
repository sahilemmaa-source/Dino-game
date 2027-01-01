DINO RUN v2 - site files
========================
1) Upload this whole folder to a host (Netlify, Cloudflare Pages, Vercel, your own server). It works online and offline
   (service worker). On a phone, "Add to Home screen" opens it full screen.

2) ONE LEADERBOARD FOR EVERYONE  (read this - it is what makes the leaderboard global)
   The leaderboard, scores, names, photos and congratulations live on the server, never in the page. To have a single
   leaderboard for all players on all phones you must run server/server.js (Node 18+, no packages to install):
      npm start        (or:  node server/server.js)       - see server/SERVER.txt for settings and for scaling
   Easiest: run it on any Node host (Render, Railway, Fly.io, a VPS) - it serves the game AND the hidden API on one address,
   so there is nothing to configure. If the game sits on a static host instead, send /api/* to that server:
      Netlify / Cloudflare Pages: edit _redirects (or use functions/api with the variable DINO_BACKEND)
      Vercel: edit vercel.json
   On a static host upload the game files only - NOT the "server" folder (a static host would hand its code to anybody).
   Without a server the game still runs, with a leaderboard for that one device only.

3) config.js
   DINO_ALLOWED    = ["yourdomain.com"]  copies hosted elsewhere will not run.
   DINO_PUBLIC_URL = "https://yourdomain.com/"  link used when players share (default: the page they are on).
   DINO_LB_URL     = ""  keep EMPTY when the game and server share one address.

4) Share window (Leaderboard -> the share button)
   Eight apps: YouTube, WhatsApp, Instagram, Telegram, Snapchat, Messenger, Google (AI mode), Messages. The logos are the files in
   the "logos" folder - see logos/README.txt (Messenger's logo file is not included yet: a plain picture is shown until you add it).
   Standing up the window shows the plain icons, lying down it shows the logos with their names, and it switches the moment the phone turns.
   A web page cannot see anybody's friends or contacts inside another app and cannot post a story or a video by itself:
   WhatsApp, Telegram, Snapchat, Google and Messages get a ready message through their own address; Instagram, the Story buttons,
   Messenger and YouTube use the phone's own share window (the video app also gets a short video; if the phone has no share
   window the video is saved and the upload page opens).

5) Security: _headers (Netlify / Cloudflare Pages) sets CSP, no-framing, no-sniff; server/server.js sets the same itself.
   Browser code can always be read by someone determined; the domain lock, the headers and the server-side checks make copying
   hard, but nothing client-side can make it impossible.

6) For link previews set og:image / og:url in index.html to full https:// addresses once you know your domain.
