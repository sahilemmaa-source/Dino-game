# Dino Run v2 - Changelog

## 1. Share window (naya)
- Leaderboard ke upar pixel-art **share button** - list neeche scroll karo tab bhi wahin rehta hai.
- Window sirf **close button** ke saath (handle nahi). Portrait mein screen ka **35 %**, landscape mein **56 %**. Phone ghumate hi size aur layout badal jaata hai.
- **8 apps**: YouTube, WhatsApp, Instagram, Telegram, Snapchat, Messenger, Google (AI mode), Messages (phone ka SMS). Har logo ke neeche pixel-font mein app ka naam.
- WhatsApp, Instagram, Snapchat, Telegram: logo ke **right mein chhote "Message" aur "Story" buttons**.
- Left-right aur up-down, dono taraf scroll/swipe; scroll tile-by-tile rukta hai, isliye **koi logo, text ya button aadha nahi katta** (7 screen sizes pe check kiya).
- **Logos = aapki di hui files** (`logos/` folder), sirf halka pixel-art look. **Portrait = simple icon (bina text), landscape = text wale wordmark logos.** Phone ghumate hi ~0.1 s mein badalta hai (logos pehle se load rehte hain).
- **YouTube**: tap karte hi **2.78 s** ka three-dot loader, logo + naam beech mein. Phir chhota vertical video (browser khud banata hai) phone ke share window mein jaata hai, title/caption wahi jo hamesha aata hai. Share window na ho to video save hota hai aur YouTube upload page khulta hai.
- Share karne wali image: 1080 x 1920 portrait card - aapka rank + score, top 3 (gold / silver / wood plate) aur link.
- Message/Story ka raasta: WhatsApp, Telegram, Snapchat, Google, Messages ko ready message seedha milta hai; Instagram, Story buttons, Messenger aur YouTube phone ke apne share window se jaate hain.

## 2. Leaderboard
- Poori duniya ka ek hi leaderboard (server se). **#1 golden** (sabse premium, chamakta hua), **#2 silver shining**, **#3 wood**, teeno pe luxury animation.
- Rank 4-10 pe halka rang (dheere-dheere kam), 11 se aage plain.
- Round badge mein sirf number - crown / medal wale icons hata diye.

## 3. Pehle wale "New Changes" (spec ke hisaab se)
- How to play mein portrait mein "Leaderboard" ki jagah **"Score"** - ghumate hi badalta hai. Running number screen ke andar rehta hai; guest name screen se bahar nahi jaata.
- How to play ke demo hold karke left-right slide karke dekh sakte ho; bot khud chalta rehta hai (fly wala demo bhi, mausam badalta hai).
- Camera: chhota window, photos **portrait full size**, sirf select ki hui photos share hoti hain. Camera / settings par tap karne se game start hone wala bug theek.
- Pencil (profile): chhota window, peeche pura white (pehle thoda blur, phir white mein gayab), photo ko hold karke zoom / slide. Naam: `@` fixed, aage max 13 letters, 6+ letters ke baad ruk jao to keyboard apne aap band.
- Congratulations animation (pixel-art, aise colours jo pehle kabhi nahi dekhe): 100 alag, 24 ghante mein max 2 baar, 5 ghante baad refresh.
- Fly coach: pehli baar hi dikhta hai, background white, game ruka rehta hai, text tab tak rehta hai jab tak user kar na le.
- Settings / Camera / How to play ki height ~30 %, handle se kheench ke badal sakte ho. System scrollbar ki jagah apna smooth scrollbar.
- Mausam: sirf aapki colour list ke rang, Saturn hata diya, badal ka ending animation smooth.
- **Server**: `server/server.js` (Node, koi package nahi). Score, naam, photo, congratulation - har action server se hota hai aur wahin check hota hai. Page sirf draw karta hai.

## 4. Seedhi baat - web page ye nahi kar sakta
- Doosre app ke **dost / contacts / "top mein jo user hai" web page se dikhana mumkin nahi** (ye Android / iOS ka system share window hi dikha sakta hai). Isliye aise apps phone ke share window se jaate hain.
- **Story ya video apne aap post / upload nahi ho sakta.** Story buttons aur YouTube phone ke share window / upload page tak le jaate hain.
- **App installed hai ya nahi** web page se pakka pata nahi chalta. Tap pe app khulta hai agar installed ho, warna uski website.
- **Messenger ka logo file nahi mila** - tab tak simple placeholder. `logos/messenger.svg` (aur `messenger-wordmark.svg`) bhejo ya folder mein daalo aur `share.js` ki `HAVE` list mein naam jodo.
- "Impossible colours" screen pe sRGB ke hi rang hain (screen us se bahar ke rang dikha hi nahi sakti).

## 5. Test kaise hua
- Chromium (headless) mein 7 screen sizes pe: share window layout (84 checks), har app ka route, YouTube loader (2786 ms naapa), video file (540 x 960, H.264), phone ghumne ka switch, leaderboard + server, mausam, purane saare tests - sab pass.
- **Asli phone pe test nahi hua** (deep link, iOS Safari, share window, MediaRecorder). Deploy ke baad ek baar Android + iPhone pe dekh lena.

## 6. Deploy
- Global leaderboard ke liye `node server/server.js` chalana zaroori hai (ya static host se `/api` us server par bhejo). Detail: `README.txt` aur `server/SERVER.txt`. Bahut bade scale (crore) pe `server.js` ka store Redis / Postgres se badalna hoga.
