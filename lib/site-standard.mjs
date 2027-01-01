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
  { id:2, name:'אפור כהה', color:'#6f6f6c', use:'אספלט, רמפות, תאורה וארונות' },
  { id:3, name:'ירוק', color:'#4f8a3c', use:'גינון, חצרות ועצים' },
  { id:4, name:'מבטא (כתום־אדום)', color:'#d9542b', use:'כיבוי אש, ריהוט, גז, מים וטרפו' },
];

// משטחים, מהעדיף לפחות עדיף: כשמשטחים חופפים, הראשון ברשימה מקבל את השטח.
export const SURFACES = [
  { key:'firemark', name:'רחבת כיבוי אש', color:'#ffd21f', z:2.0, f:4 },
  { key:'fountain', name:'מים ומזרקה', color:'#81b4b4', z:1.6, f:2 },
  { key:'play', name:'משטח משחק', color:'#c38c44', z:2.0, f:4 },
  { key:'pergola', name:'הצללה (פרגולה)', color:'#ffffff', z:2.0, f:1, raised:true },
  { key:'deck', name:'דק', color:'#b08a5a', z:2.0, f:4 },
  { key:'bike', name:'שביל אופניים', color:'#3f8fb5', z:1.8, f:2 },
  { key:'ramp', name:'רמפה למרתף', color:'#77777c', z:1.4, f:2 },
  { key:'brt', name:'נתיב תחבורה ציבורית', color:'#b5653a', z:1.6, f:2 },
  { key:'plaza', name:'רחבת שהייה', color:'#d9cdb0', z:2.0, f:1 },
  { key:'green', name:'גינון', color:'#5e825a', z:2.2, f:3 },
  { key:'yard', name:'חצר', color:'#8add6e', z:2.2, f:3 },
  { key:'paving', name:'ריצוף', color:'#e6dfcc', z:2.0, f:1 },
  { key:'asphalt', name:'אספלט', color:'#9a9a96', z:1.6, f:2 },
];
// קומת הקרקע, כשיבוץ בתחתית השקע: נראית כשמרימים את הבניין.
export const GROUND_USES = [
  { key:'useShop', name:'מסחר בקומת הקרקע', color:'#f2b8a8', f:4 },
  { key:'usePublic', name:'שימוש ציבורי בקומת הקרקע', color:'#d9a57a', f:2 },
  { key:'useClub', name:'מועדון דיירים', color:'#d9a57a', f:2 },
  { key:'useLobby', name:'לובי', color:'#f6e7b8', f:1 },
  { key:'bikeRoom', name:'חדר אופניים', color:'#cdb8e6', f:2 },
  { key:'tech', name:'חדר טכני', color:'#9fd9cf', f:2 },
];
// סימונים: גוף קטן מעל הקרקע. shape קובע את הזיהוי גם בחוט אחד. min: המידה המזערית המודפסת, מ"מ.
export const MARKS = [
  { key:'trafo', name:'חדר טרפו', color:'#e0a030', f:4, shape:'box', rise:0.6 },
  { key:'gasCab', name:'גז', color:'#ffd21f', f:4, shape:'square', rise:0.6 },
  { key:'hydrant', name:'חיבור מים וברז כיבוי', color:'#2f7fd0', f:4, shape:'circle', rise:0.6 },
  { key:'meter', name:'מד מים', color:'#2f7fd0', f:4, shape:'circle', rise:0.6 },
  { key:'entry', name:'כניסה לבניין', color:'#d9542b', f:4, shape:'circle', rise:0.4 },
  { key:'bench', name:'ספסל', color:'#9a6b3f', f:4, shape:'box', rise:0.4 },
  { key:'lamp', name:'עמוד תאורה', color:'#55524c', f:2, shape:'circle', rise:0.4 },
  { key:'cabinet', name:'ארון תשתית', color:'#6f6f6c', f:2, shape:'square', rise:0.6 },
  { key:'wasteLift', name:'מעלית אשפה', color:'#6f6f6c', f:2, shape:'square', rise:0.4 },
  { key:'wasteInlet', name:'פתח אשפה', color:'#6f6f6c', f:2, shape:'square', rise:0.4 },
  { key:'bin', name:'אשפתון', color:'#6f6f6c', f:2, shape:'square', rise:0.4 },
];
export const TREES = [
  { key:'treeNew', name:'עצים חדשים', color:'#4f8a3c', f:3 },
  { key:'treeOld', name:'עצים לשימור', color:'#3d6b33', f:3 },
];
export const BUILDING = { name:'בניין', color:'#f7f5ef', f:1, floorMin:1.2, grooveH:0.4, grooveD:0.3, openMin:0.8 };

export const SITE_DETAILS = [
  { id:'surfaces', label:'תוכנית הפיתוח בשכבות חומר: ריצוף, גינון, אספלט, רחבות', when:'תמיד', source:'תוכנית הפיתוח של האדריכל' },
  { id:'sockets', label:'שקע לכל בניין, והבניין נשלף', when:'תמיד', source:'מתאר קומת הקרקע' },
  { id:'uses', label:'שימושי קומת הקרקע בתחתית השקע', when:'כשהם מסומנים בתוכנית', source:'תוכנית קומת הקרקע' },
  { id:'fire', label:'רחבות ומסלול כיבוי אש', when:'כשהם מסומנים בתוכנית', source:'תוכנית הפיתוח' },
  { id:'shade', label:'הצללות', when:'כשהן מסומנות בתוכנית', source:'תוכנית הפיתוח' },
  { id:'trees', label:'עצים: גזע וצמרת, חדשים ולשימור', when:'כשקוטר הצמרת המודפס 1.6 מ"מ ומעלה', source:'תוכנית הפיתוח וסקר העצים' },
  { id:'marks', label:'ריהוט ותשתית כסימונים: ספסלים, תאורה, טרפו, גז, מים', when:'תמיד, בגודל מזערי של 0.8 מ"מ', source:'תוכנית הפיתוח ונספחי התשתית' },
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
