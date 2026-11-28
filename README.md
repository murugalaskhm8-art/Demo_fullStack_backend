# Demo_fullStack_backend (Node.js + Express + MongoDB)

Seller authentication API. Frontend (React + Vite) separate zip-la irukku.

## Run panra vazhi
```
cd Demo_fullStack_backend
copy .env.example .env
npm install
npm run dev
```
- `.env`-la `JWT_SECRET`-ku long random text podunga.
- `MONGO_URI`: local MongoDB (`mongodb://127.0.0.1:27017/demo_fullstack`) or Atlas connection string.
- "MongoDB connected" + "Server running on http://localhost:5000" varanum.
- Check: browser-la http://localhost:5000/api/health -> `{"ok":true}`

## Files
- `server.js` : DB connect panni server start
- `app.js` : Express setup (cors, json, routes)
- `config/db.js` : MongoDB connection
- `models/Seller.js` : seller schema (password hash, OTP fields)
- `middleware/auth.js` : `protect` (JWT check)
- `routes/auth.js` : endpoints

## API (`/api/seller/...`)
| Method | URL | Enna pannum |
|---|---|---|
| POST | /register | Seller create (bcrypt hash) |
| POST | /login | JWT token tharum |
| POST | /forgot-password | 6-digit OTP create (10 min) |
| POST | /verify-otp | OTP check -> resetToken (10 min) |
| POST | /reset-password | resetToken + newPassword |
| GET | /me | Login token venum |

Body fields: register = sellerName, businessName, email, mobile (10 digit, 6-9 start), password (min 8). login = email, password. forgot = email. verify-otp = email, otp. reset = resetToken, newPassword.

## Note
- OTP email/SMS-la pogadhu. Development-la server terminal-la `[DEV ONLY] OTP for ...` nu print aagum. Production-ku Nodemailer/SMS connect pannanum.
- `CLIENT_URL` (default http://localhost:5173) mattum CORS-la allow aagum.
- Real MongoDB-la naan test pannala (sandbox-la MongoDB install aagala). First run-la register/login work aagudha-nu check pannunga.
