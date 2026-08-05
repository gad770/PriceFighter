# PriceFighter

> **יחד ננצח את יוקר המחיה**

פלטפורמה קהילתית להשוואת מחירים בין רשתות מזון — סריקת מוצרים, העלאת מחירים, אימות קהילתי, דירוגים, וניווט למוצר הזול ביותר בקרבתך.

## מבנה הפרויקט

```
PriceFighter/
├── app-spec.md          # מפרט עיצוב מלא (30 סעיפים)
├── backend/             # Node.js + Express + Prisma API
│   ├── prisma/schema.prisma   # סכמת מסד נתונים
│   └── src/
│       ├── index.js           # נקודת כניסה
│       ├── db.js              # Prisma client
│       ├── seed.js            # נתוני דוגמה
│       ├── middleware/        # auth, rate limiter
│       ├── routes/            # 11 קבצי routes
│       └── utils/             # helpers, errors
└── frontend/            # React Native (Expo) app
    └── src/
        ├── App.js             # נקודת כניסה
        ├── api/client.js      # API client
        ├── context/           # Auth, Location
        ├── navigation/        # App + Auth navigators
        ├── screens/           # 12 מסכים
        └── theme.js           # עיצוב ופונקציות עזר
```

## התקנה והרצה

### Backend

```bash
cd backend
npm install

# הגדרת מסד נתונים (PostgreSQL)
# עדכן את DATABASE_URL בקובץ .env

# צור את הסכמה
npx prisma db push

# טען נתוני דוגמה
npm run db:seed

# הרץ את השרת
npm run dev
```

השרת רץ על `http://localhost:3000`

### Frontend

```bash
cd frontend
npm install -- --legacy-peer-deps

# הרץ את Expo
npx expo start
```

סרוק את ה-QR code עם אפליקציית Expo Go בטלפון.

## תכונות עיקריות

- **One-Tap Find** — כפתור אחד למציאת המבצעים הזולים בקרבתך (עם Smart Score)
- **סריקת ברקוד** — סריקה והשוואת מחירים מיידית
- **העלאת מחירים** — עם תמונה, מחיר רגיל ומבצע
- **אימות קהילתי** — 4 אישורים לפרסום מחיר
- **דירוגים** — שבועי/חודשי/רבעוני
- **רשימות מוצרים** — עם חישוב הרשת הזולה לכל הסל
- **ניווט** — אינטגרציה עם Waze
- **מפה** — תצוגת רשתות ומחירים על מפה

## טכנולוגיות

- **Backend:** Node.js, Express, Prisma, PostgreSQL, JWT
- **Frontend:** React Native (Expo), React Navigation, React Native Paper
- **מפה:** react-native-maps
- **מצלמה:** expo-camera, expo-barcode-scanner
- **מיקום:** expo-location

## רישיון

פרויקט קוד פתוח למען הציבור.
