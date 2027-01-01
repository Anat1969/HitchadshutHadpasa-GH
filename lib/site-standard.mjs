// תקן ההדפסה של תוכנית בינוי: לוח פיתוח צבעוני לפי חומר, ובניינים שנשלפים ממנו.
// ממשיך את print-standard.mjs: אותו סולם, אותם גבולות מדפסת, אותה תווית בתחתית.
// כל המידות במילימטרים על המודל המודפס.

// מפלסי הלוח. הקרקע המרוצפת היא מפלס האפס של התוכנית (top). כל חומר הוא שיבוץ מ-inlay ומעלה.
// rise: כל מה שאינו עץ מוגבל ל-0.6 מ"מ מעל הלוח. כך מעל הלוח מודפס חוט אחד בלבד (העצים), ונחסכות עשרות החלפות חוט.
export const PLATE = { under:0.6, inlay:1.0, top:2.0, rise:0.6, clear:0.15, frame:15 /* מ' במציאות סביב המגרשים */ };
// אומדן להחלפת חוט ב-AMS: זמן וחומר ניקוי. הערכה, לבדיקה מול החותך.
export const SWAP = { seconds:60, grams:0.35 };

// ארבעת החוטים של ה-AMS. כל חלק משויך לאחד מהם, כדי שהלוח יודפס בהדפסה אחת.
export const FILAMENTS = [
  { id:1, name:'בהיר', color:'#f2f0ea', use:'ריצוף, רחבות ובניינים' },
  { id:2, name:'אפור כהה', color:'#6f6f6c', use:'כביש, רמפה, שביל אופניים ומים' },
  { id:3, name:'ירוק', color:'#4f8a3c', use:'גינון, חצרות ועצים' },
  { id:4, name:'מבטא (כתום־אדום)', color:'#d9542b', use:'כיבוי אש, משחק, טרפו, גז, מים וספסלים' },
];

// אזורי הפיתוח, מהעדיף לפחות עדיף: כשאזורים חופפים, הראשון ברשימה מקבל את השטח.
// כלל (ענת, 01.01.2027): אזור נכנס רק אם הייעוד שלו ברור והנתון הגיוני. מה שלא ברור נשאר ריצוף, ונרשם ב-SITE_LEFT_OUT.
// from: שכבות המקור שמתאחדות לאזור אחד. min: שטח מזערי מודפס, מ"מ רבוע. פחות מזה חוזר לריצוף.
export const ZONE_MIN = 3, ZONE_CLOSE = 0.3;
export const SURFACES = [
  { key:'fire', from:['firepath'], name:'רחבת כיבוי אש', color:'#d9542b', z:2.0, f:4 },
  { key:'play', from:['play'], name:'משטח משחק', color:'#c38c44', z:2.0, f:4 },
  { key:'pergola', from:['pergola'], name:'הצללה (פרגולה)', color:'#ffffff', z:2.0, f:1, raised:true },
  { key:'water', from:['fountain'], name:'מים', color:'#81b4b4', z:1.6, f:2 },
  { key:'bike', from:['bike'], name:'שביל אופניים', color:'#3f8fb5', z:1.8, f:2 },
  { key:'ramp', from:['ramp'], name:'רמפה למרתף', color:'#55555a', z:1.4, f:2 },
  { key:'green', from:['green', 'yard'], name:'גינון וחצרות', color:'#5e9a52', z:2.2, f:3 },
  { key:'road', from:['asphalt'], name:'כביש', color:'#9a9a96', z:1.6, f:2 },
];
// קומת הקרקע, כשיבוץ בתחתית השקע: נראית כשמרימים את הבניין.
export const GROUND_USES = [
  { key:'useShop', from:['useShop'], name:'מסחר בקומת הקרקע', color:'#f2b8a8', f:4 },
  { key:'usePublic', from:['usePublic', 'useClub'], name:'שימוש ציבורי בקומת הקרקע', color:'#d9a57a', f:2 },
  { key:'useLobby', from:['useLobby'], name:'לובי', color:'#f6e7b8', f:1 },
];
// סימונים: גוף קטן מעל הקרקע. detail: פרט קטן שכבוי כברירת מחדל, כדי שהלוח יישאר נקי. מדליקים אותו ברשימת השכבות.
export const MARKS = [
  { key:'trafo', name:'חדר טרפו', color:'#e0a030', f:4, shape:'box', rise:0.6 },
  { key:'gasCab', name:'ארון גז', color:'#ffd21f', f:4, shape:'square', rise:0.6 },
  { key:'hydrant', name:'חיבור מים וברז כיבוי', color:'#2f7fd0', f:4, shape:'circle', rise:0.6 },
  { key:'bench', name:'ספסל', color:'#9a6b3f', f:4, shape:'box', rise:0.4 },
  { key:'entry', name:'כניסה לבניין', color:'#d9542b', f:4, shape:'circle', rise:0.4, detail:true },
  { key:'meter', name:'מד מים', color:'#2f7fd0', f:4, shape:'circle', rise:0.6, detail:true },
  { key:'lamp', name:'עמוד תאורה', color:'#55524c', f:2, shape:'circle', rise:0.4, detail:true },
  { key:'cabinet', name:'ארון תשתית', color:'#6f6f6c', f:2, shape:'square', rise:0.6, detail:true },
  { key:'wasteInlet', name:'פתח אשפה', color:'#6f6f6c', f:2, shape:'square', rise:0.4, detail:true },
  { key:'bin', name:'אשפתון', color:'#6f6f6c', f:2, shape:'square', rise:0.4, detail:true },
];
// מה שקיים בקובץ המקור ולא תורגם לאזור, ולמה. מוצג במסך, כדי שיהיה ברור מה הושמט.
export const SITE_LEFT_OUT = [
  { from:['paving', 'plaza'], what:'ריצוף ורחבות שהייה', why:'הם הקרקע עצמה. פיצול לגוונים יצר טלאים בלי משמעות בהדפסה.' },
  { from:['firemark'], what:'פסי הסימון של רחבות הכיבוי', why:'פסים של כמטר. הרחבה עצמה מודפסת כאזור אחד.' },
  { from:['brt'], what:'שכבה בשם brt', why:'חמישה טלאים של כ-20 מ"ר. לא ברור לי מה הם מייצגים, ולכן לא תורגמו.' },
  { from:['bikeRoom', 'tech'], what:'חדרי אופניים וחדר טכני', why:'חדרים של 6 עד 20 מ"ר. קטנים מכדי להיקרא בתחתית השקע.' },
  { from:['wasteLift'], what:'מעלית אשפה', why:'נמצאת בתוך הבניין, וקטנה מכדי להיקרא.' },
];
export const TREES = [
  { key:'treeNew', name:'עצים חדשים', color:'#4f8a3c', f:3 },
  { key:'treeOld', name:'עצים לשימור', color:'#3d6b33', f:3 },
];
export const BUILDING = { name:'בניין', color:'#f7f5ef', f:1, floorMin:1.2, grooveH:0.4, grooveD:0.3, openMin:0.8 };

export const SITE_DETAILS = [
  { id:'surfaces', label:'אזורי הפיתוח: כביש, גינון, שביל אופניים, רמפה, משחק', when:'תמיד', source:'תוכנית הפיתוח של האדריכל' },
  { id:'sockets', label:'שקע לכל בניין, והבניין נשלף', when:'תמיד', source:'מתאר קומת הקרקע' },
  { id:'uses', label:'שימושי קומת הקרקע בתחתית השקע', when:'כשהם מסומנים בתוכנית', source:'תוכנית קומת הקרקע' },
  { id:'fire', label:'רחבות כיבוי אש', when:'כשהם מסומנים בתוכנית', source:'תוכנית הפיתוח' },
  { id:'shade', label:'הצללות', when:'כשהן מסומנות בתוכנית', source:'תוכנית הפיתוח' },
  { id:'trees', label:'עצים: גזע וצמרת, חדשים ולשימור', when:'כשקוטר הצמרת המודפס 1.6 מ"מ ומעלה', source:'תוכנית הפיתוח וסקר העצים' },
  { id:'marks', label:'סימונים: טרפו, גז, חיבור מים, ספסלים', when:'תמיד, בגודל מזערי של 0.8 מ"מ', source:'תוכנית הפיתוח ונספחי התשתית' },
  { id:'massing', label:'הבניין לפי חלקיו: קרקע, אגף, מגדל וגג', when:'תמיד', source:'תוכניות הקומות והחתכים' },
  { id:'floors', label:'קווי קומות אמיתיים', when:'כשגובה קומה מודפסת 1.2 מ"מ ומעלה', source:'מספר הקומות והחתך' },
  { id:'openings', label:'פתחים בחזית', when:'כשרוחב פתח מודפס 0.8 מ"מ ומעלה', source:'הנחה של המודל, עד שיגיעו חזיתות' },
  { id:'label', label:'מספר התוכנית, קנה מידה, סרגל וחץ צפון בתחתית', when:'תמיד', source:'התוכנית' },
];
export const SITE_NOT_PRINTED = [
  { what:'גובה אמיתי לפרגולות ולחדרי טרפו', why:'הם מסומנים בצבע, בגובה 0.6 מ"מ. כך מעל הלוח מודפס רק חוט אחד, ונחסכות החלפות חוט.' },
  { what:'ארקדה פתוחה מתחת לקומות', why:'קומה שבולטת מעל קומת הקרקע ממולאת עד הקרקע. בליטה בלי תמיכה נופלת בהדפסה.' },
  { what:'מרפסות', why:'אין עדיין תוכנית מרפסות כשרטוט.' },
  { what:'גדרות וקווי תשתית תת־קרקעיים', why:'דקים מ-0.8 מ"מ. נקודות החיבור (מים, גז) מסומנות.' },
  { what:'שיפועי קרקע ומדרגות בפיתוח', why:'הלוח שטוח, במפלסים של חומר. רומים קיימים בקובץ, ועוד לא נכנסו.' },
  { what:'אנשים', why:'דמות של 1.75 מ\' דקה ממילימטר בקנה המידה הזה.' },
];
