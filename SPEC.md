# מפרט טכני — PriceFighter

> פרויקט: `PriceFighter`
> נתיב: `/home/gad770/CascadeProjects/PriceFighter/`
> סלוגן: "יחד ננצח את יוקר המחיה"

---

## 1. סקירה כללית

פלטפורמה קהילתית להשוואת מחירים בין רשתות מזון — סריקת מוצרים, העלאת מחירים, אימות קהילתי, דירוגים, וניווט למוצר הזול ביותר בקרבתך.

### תכונות עיקריות

- **One-Tap Find** — כפתור אחד למציאת המבצעים הזולים בקרבתך (עם Smart Score)
- **סריקת ברקוד** — סריקה והשוואת מחירים מיידית
- **העלאת מחירים** — עם תמונה, מחיר רגיל ומבצע
- **אימות קהילתי** — 4 אישורים לפרסום מחיר
- **דירוגים** — שבועי/חודשי/רבעוני של "הרשת הזולה ביותר"
- **רשימות מוצרים** — עם חישוב הרשת הזולה לכל הסל
- **ניווט** — אינטגרציה עם Waze
- **מפה** — תצוגת רשתות ומחירים על מפה
- **פורטל רשתות** — פרסום מבצעים רשמי על ידי הרשתות
- **איסוף מפייסבוק** — scraping אוטומטי של מבצעים מקבוצות פייסבוק
- **השוואת מחירים אונליין** — מול אתרי הרשתות

### טכנולוגיות

| שכבה | טכנולוגיה |
|------|-----------|
| Backend | Node.js, Express, Prisma, PostgreSQL, JWT |
| Frontend | React Native (Expo), React Navigation, React Native Paper |
| מפה | react-native-maps |
| מצלמה | expo-camera, expo-barcode-scanner |
| מיקום | expo-location |

---

## 2. מבנה הקבצים

```
PriceFighter/
├── app-spec.md              # מפרט עיצוב מלא (2020 שורות, 36 סעיפים)
├── backend/                 # Node.js + Express + Prisma
│   ├── prisma/schema.prisma # סכמת DB
│   └── src/
│       ├── index.js         # Entry point
│       ├── db.js            # Prisma client
│       ├── seed.js          # נתוני דוגמה
│       ├── middleware/      # auth, rate limiter
│       ├── routes/          # 11 קבצי routes
│       └── utils/           # helpers, errors
└── frontend/                # React Native (Expo)
    └── src/
        ├── App.js           # Entry point
        ├── api/client.js    # API client
        ├── context/         # Auth, Location
        ├── navigation/      # App + Auth navigators
        ├── screens/         # 12 מסכים
        └── theme.js         # עיצוב
```

---

## 3. מודל משתמשים והרשאות

- **צרכן** — סריקה, העלאת מחירים, דירוג, ניווט
- **מנהל** — אישור/דחיית מחירים, ניהול משתמשים, ניהול רשתות
- **רשת** — פרסום מבצעים רשמי דרך פורטל ייעודי

---

## 4. מסכים (12)

1. **Onboarding** — הרשמה ראשונית
2. **Home/Dashboard** — מבוסס מיקום, One-Tap Find
3. **סריקת ברקוד** — סריקה והשוואה
4. **העלאת מחיר** — טופס עם תמונה
5. **רשת/חנות** — פרטי רשת, מחירים, דירוג
6. **רשימת מוצרים** — סל קניות + חישוב רשת זולה
7. **דירוגים** — שבועי/חודשי/רבעוני
8. **מפה** — תצוגת רשתות על מפה
9. **פרופיל** — היסטוריה, נקודות, הגדרות
10. **חיפוש** — חיפוש מוצרים ורשתות
11. **פורטל רשת** — פרסום מבצעים רשמי
12. **מנהל** — ניהול מערכת

---

## 5. מערכת אימות קהילתי

- מחיר חדש מתקבל עם סטטוס "ממתין לאימות"
- 4 משתמשים נוספים צריכים לאשר "ראיתי גם!"
- לאחר 4 אישורים → המחיר מתפרסם רשמית
- משתמשים מקבלים נקודות על אישורים

---

## 6. הרצה

```bash
# Backend
cd backend && npm install
npx prisma db push
npm run db:seed
npm run dev  # http://localhost:3000

# Frontend
cd frontend && npm install -- --legacy-peer-deps
npx expo start
```

---

## 7. מפרט מלא

המפרט המלא (36 סעיפים, 2020 שורות) נמצא בקובץ:
`/home/gad770/CascadeProjects/PriceFighter/app-spec.md`
