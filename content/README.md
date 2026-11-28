# איך מוסיפים קורס או שיעור

How to add a course or a lesson

האפליקציה קוראת את התיקייה `content/` בכל בנייה. אין צורך לגעת בקוד כדי להוסיף חומר.

The app reads `content/` at build time. You do not need to change application code to add material.

## שיעור חדש / A new lesson

1. צרו תיקייה חדשה תחת הקורס, למשל `content/courses/economics/lessons/03-keynes/`.
2. הוסיפו ארבעה קבצים:

| קובץ | תפקיד |
| --- | --- |
| `lesson.json` | כותרת, סדר, שיעורי בית, תקציר קצר |
| `summary.md` | הסיכום. נוסחאות בתוך `$$ ... $$` |
| `flashcards.json` | מערך כרטיסיות, לפחות 15 |
| `formulas.json` | דף נוסחאות: כותרת, ביטוי והערה |
| `quiz.json` | שאלות מושגיות, בלי המספרים המקוריים של הדוגמאות. חישובים נוצרים מחדש בכל תרגול |

`lesson.json`:

```json
{
  "id": "keynes",
  "order": 3,
  "title": "המודל הקיינסיאני",
  "kicker": "שיעור 3",
  "readMinutes": 18,
  "homework": "תרגיל 3",
  "summary": "משפט אחד שמופיע בכרטיס השיעור."
}
```

כרטיס:

```json
{ "id": "l3-c01", "topic": "מכפיל", "front": "החזית", "back": "הגב" }
```

שאלה. `answer` הוא האינדקס של התשובה הנכונה, החל מ-0. `calc: true` מסמן שאלת חישוב.

```json
{
  "id": "l3-q01",
  "topic": "מכפיל",
  "prompt": "השאלה",
  "choices": ["א", "ב", "ג", "ד"],
  "answer": 1,
  "explanation": "למה זו התשובה, כולל החישוב.",
  "calc": false
}
```

המזהים (`id`) חייבים להיות ייחודיים בכל האפליקציה. אותיות לטיניות קטנות ומקפים בלבד בשדה `id` של השיעור.

## קורס חדש / A new course

1. צרו `content/courses/<course-id>/course.json`.
2. צרו `lessons/` ובתוכו לפחות שיעור אחד, באותו מבנה.
3. מחקו את הקורס המתאים מ-`content/upcoming.json` אם הוא היה שם כממלא מקום.

```json
{
  "id": "insurance-foundations",
  "order": 2,
  "title": "יסודות הביטוח",
  "shortTitle": "ביטוח",
  "institution": "מכללת אורין שפלטר",
  "lecturer": "שם המרצה",
  "blurb": "משפט על הקורס.",
  "status": "active"
}
```

קורס בלי שיעורים לא ייבנה. אחרי השינוי הריצו `npm run validate` ואז `npm run dev`.

## נוסחאות

כתבו נוסחה לתצוגה כך:

```md
$$
Y = C + I + G + \mathrm{EX} - \mathrm{IM}
$$
```

`\mathrm{EX}` שומר על שתי האותיות יחד. בלי זה LaTeX קורא את EX כמכפלה.
