/* Single source of truth. Every total on the page is computed from this table. Values per 100 g. */
const FOODS = {
  chicken:{n:'Chicken breast, skinless',s:'raw chicken',st:'raw',k:106,p:24,c:0,f:1.1,shop:'Three 500 to 600 g packs of fillets',aisle:1},
  salmon:{n:'Salmon fillet',s:'raw salmon',st:'raw',k:206,p:20.5,c:0,f:13.8,unit:125,u1:'fillet',us:'fillets',sub:'about 125 g raw. Weigh yours and log the real weight',shop:'One pack of two fillets',aisle:1},
  steak:{n:'Lean beef steak, thin cut',s:'raw lean steak',st:'raw',k:125,p:22,c:0,f:4.1,sub:'weigh it raw',shop:'One 360 g pack of thin cut steaks',aisle:1},
  mince:{n:'Beef mince, 5% fat',s:'raw 5% mince',st:'raw',k:130,p:21.9,c:0,f:4.2,shop:'One 500 g pack, split in two',aisle:1},
  rice:{n:'Long grain rice',s:'dry rice',st:'dry',k:350,p:7.3,c:77,f:0.8,shop:'Four 125 g bags. Your 8-bag pack lasts two weeks',aisle:2},
  potato:{n:'Potatoes',s:'raw potatoes',st:'raw',k:75,p:2,c:17,f:0.1,shop:'A 1 kg bag',aisle:2},
  oats:{n:'Porridge oats',s:'dry oats',st:'dry',k:377,p:11.2,c:62.9,f:7.2,shop:'A 1 kg bag lasts over two weeks',aisle:2},
  wrap:{n:'Tortilla wrap, regular',s:'wrap',st:'',k:290,p:8.3,c:53.7,f:4.0,unit:62,u1:'wrap',us:'wraps',sub:'62 g and 180 kcal each',shop:'One pack. Freeze the rest',aisle:2},
  whey:{n:'Whey protein',s:'whey',st:'',k:400,p:80,c:6.7,f:6.7,sub:'one level scoop',shop:'Seven scoops from your tub',aisle:3},
  pudding:{n:'Protein pudding',s:'protein pudding',st:'',k:82,p:10,c:6.5,f:1.5,unit:200,u1:'pot',us:'pots',sub:'200 g, 20 g protein',shop:'Seven 200 g pots',aisle:3},
  yoghurt:{n:'Greek-style yoghurt, 0% fat',s:'0% Greek yoghurt',st:'',k:55,p:10,c:3.5,f:0.2,shop:'Two 1 kg tubs',aisle:3},
  milk:{n:'Semi-skimmed milk',s:'semi-skimmed milk',st:'',k:50,p:3.6,c:4.8,f:1.8,sub:'measure it, a free pour is easily double',shop:'One small bottle, for the shake',aisle:3},
  banana:{n:'Banana',s:'banana',st:'',k:89,p:1.1,c:21,f:0.3,unit:120,u1:'medium',us:'medium',sub:'about 120 g peeled',shop:'A bunch of five',aisle:4},
  berries:{n:'Mixed berries, frozen',s:'berries',st:'',k:40,p:0.9,c:7.5,f:0.2,shop:'Two frozen bags',aisle:4},
  veg:{n:'Vegetables or salad',s:'veg',st:'raw',k:30,p:2,c:4,f:0.3,sub:'broccoli, green beans, peppers, spinach, salad',shop:'Frozen broccoli and beans, peppers, onions, salad',aisle:4},
  nuts:{n:'Almonds, or 85% dark chocolate',s:'almonds or dark chocolate',st:'',k:600,p:21,c:7,f:51,sub:'weigh it, this is the easiest food to overeat',shop:'One 150 to 200 g bag or bar',aisle:5},
  oil:{n:'Olive oil',s:'olive oil',st:'',k:900,p:0,c:0,f:100,sub:'about one level teaspoon',shop:'From your bottle',aisle:5}
};

const MEALS = {
  breakfast:{title:'Protein oats',
    T:[['oats',60],['whey',30],['berries',100]],
    R:[['oats',40],['whey',30],['berries',100]],
    note:'Cook the oats in water, stir the whey in off the heat, berries on top. For the office, mix it all cold with 200 ml of water the night before. Take creatine and vitamin D here. Short on time? Switch to the shake below.'},
  shake:{title:'Breakfast shake',
    T:[['oats',54],['whey',30],['berries',100],['milk',100]],
    R:[['oats',27],['whey',30],['berries',100],['milk',150]],
    note:'Blend with 200 ml of cold water and a few ice cubes. That is two 27 g sachets of plain oats on a lifting day and one on a rest day. No honey. Creatine can go in. Same calories as the bowl but less filling, so drink it slowly.'},
  lunch:{title:'Chicken and rice box',
    T:[['chicken',200],['rice',62.5],['veg',150],['oil',5]],
    R:[['chicken',200],['rice',62.5],['veg',150],['oil',5]],
    note:'Your meal-prep box, the same every day.',noteOffice:'Eat it straight after your lunchtime session. This is your recovery meal.'},
  snack:{title:'Pudding and banana',
    T:[['pudding',200],['banana',120]],
    R:[['pudding',200]],
    note:'Fuel for the session. 60 to 90 minutes before an evening lift, or as soon as you wake before a morning one.'},
  banana:{title:'Banana',T:[['banana',120]],R:[],
    note:'An hour before you lift. Quick carbs so the session does not feel flat.'},
  pudding:{title:'Protein pudding',T:[['pudding',200]],R:[['pudding',200]],
    note:'Keeps you steady through the afternoon. Lives in the fridge at work or at home.',noteR:'No banana on a rest day. That is most of the difference between the two menus.'},
  evening:{title:'Yoghurt bowl',
    T:[['yoghurt',200],['nuts',20]],
    R:[['yoghurt',200],['nuts',20]],
    note:'Your daily treat is built in: 20 g of almonds or 85% dark chocolate over the yoghurt.'}
};

const DINNERS = {
  fajita:{title:'Chicken fajitas',short:'Fajitas',
    T:[['chicken',150],['wrap',124],['veg',150],['oil',5]],
    R:[['chicken',200],['wrap',62],['veg',200],['oil',5],['yoghurt',100]],
    note:'Peppers and onions as the veg. Salsa and fajita spice are fine.',noteR:'One wrap and more chicken. The yoghurt stands in for sour cream.'},
  salmon:{title:'Salmon and potatoes',short:'Salmon',
    T:[['salmon',125],['potato',350],['veg',150],['yoghurt',100]],
    R:[['salmon',125],['potato',250],['veg',200],['yoghurt',100]],
    note:'No oil needed, salmon brings its own. Mix the yoghurt with lemon and garlic as a sauce.'},
  mince:{title:'Beef burrito bowl',short:'Beef mince',titleR:'Beef burrito wrap',
    T:[['mince',250],['rice',62.5],['veg',150],['oil',5]],
    R:[['mince',250],['wrap',62],['veg',200]],
    note:'Half a 500 g pack of mince. The oil is for the veg.',noteR:'Dry-fry the mince, it needs no oil. One wrap and a big salad.'},
  steak:{title:'Steak and potatoes',short:'Steak',
    T:[['steak',200],['potato',300],['veg',150],['oil',5]],
    R:[['steak',200],['potato',200],['veg',200],['oil',5]],
    note:'Weigh the steak raw. The thin cut pack is already lean.'},
  chickpot:{title:'Chicken and potatoes',short:'Chicken',
    T:[['chicken',200],['potato',350],['veg',150],['oil',10]],
    R:[['chicken',200],['potato',250],['veg',200],['oil',10]],
    note:'The backup for any night. Two teaspoons of oil: one for the chicken, one for roasting the potatoes.'},
  flex:{title:'Flex meal',short:'Flex meal',fixed:{k:900,p:45,c:90,f:38},
    note:'Your one meal out of the week, budgeted at about 900 kcal. Build it around a protein and pick two of three: starter, dessert, drinks.'}
};

const TARGET = { T:{k:2000,p:180,c:210,f:47}, R:{k:1750,p:180,c:155,f:44} };

/* The real week. Index 0 = Monday. Office days lift at lunch. */
const WEEK = [
  {d:'Monday',   mode:'gym',    type:'T', dinner:'fajita', label:'Gym'},
  {d:'Tuesday',  mode:'office', type:'T', dinner:'salmon', label:'Office, lift at lunch'},
  {d:'Wednesday',mode:'office', type:'T', dinner:'mince',  label:'Office, lift at lunch'},
  {d:'Thursday', mode:'office', type:'T', dinner:'steak',  label:'Office, lift at lunch'},
  {d:'Friday',   mode:'rest',   type:'R', dinner:'mince',  label:'Rest, incline walk'},
  {d:'Saturday', mode:'gym',    type:'T', dinner:'flex',   label:'Gym'},
  {d:'Sunday',   mode:'rest',   type:'R', dinner:'salmon', label:'Rest, incline walk'}
];

const SLOTS = {
  office:[
    {t:'07:30',key:'breakfast'},
    {t:'11:00',key:'banana'},
    {t:'12:00',gym:'Lift at work, one hour'},
    {t:'13:15',key:'lunch'},
    {t:'16:00',key:'pudding'},
    {t:'19:30',key:'dinner'},
    {t:'21:30',key:'evening'}
  ],
  gym_pm:[
    {t:'07:30',key:'breakfast'},
    {t:'12:30',key:'lunch'},
    {t:'16:30',key:'snack'},
    {t:'18:00',gym:'Lift at the gym'},
    {t:'19:30',key:'dinner'},
    {t:'21:30',key:'evening'}
  ],
  gym_am:[
    {t:'06:30',key:'snack'},
    {t:'07:15',gym:'Lift at the gym'},
    {t:'08:45',key:'breakfast'},
    {t:'13:00',key:'lunch'},
    {t:'16:30',key:'evening'},
    {t:'19:30',key:'dinner'}
  ],
  rest:[
    {t:'07:30',key:'breakfast'},
    {t:'12:30',key:'lunch'},
    {t:'16:00',key:'pudding'},
    {t:'17:30',gym:'Incline walk, 30 to 40 minutes'},
    {t:'19:00',key:'dinner'},
    {t:'21:00',key:'evening'}
  ]
};

const PHASES = [
  {name:'Kick-off', dates:'17 to 20 December', from:0, to:3, steps:8000, walks:2, txt:'Full menu from day one. Start photos, waist measurement, oil spray calibrated.'},
  {name:'Weeks 1 and 2', dates:'21 December to 3 January', from:4, to:17, steps:8000, walks:2, txt:'Learn the routine through Christmas. Two planned maintenance days.'},
  {name:'Weeks 3 to 5', dates:'4 to 24 January', from:18, to:38, steps:10000, walks:3, txt:'The engine room. The third walk goes after Saturday weights.'},
  {name:'Weeks 6 to 8', dates:'25 January to 14 February', from:39, to:59, steps:10000, walks:3, txt:'Hold the line. A fourth walk only if the Guide asks for it.'}
];

const START = [2026,11,17];   /* Thu 17 Dec 2026 */
const FLY   = [2027,1,14];    /* Sun 14 Feb 2027 */
const PACE  = {lo:0.4, hi:0.7, mid:0.55};

function macro(id,g){const f=FOODS[id];const m=g/100;return {k:f.k*m,p:f.p*m,c:f.c*m,f:f.f*m};}
function sum(items){return items.reduce((a,[id,g])=>{const m=macro(id,g);a.k+=m.k;a.p+=m.p;a.c+=m.c;a.f+=m.f;return a;},{k:0,p:0,c:0,f:0});}
function dinnerTotal(id,type){const d=DINNERS[id];return d.fixed?{...d.fixed}:sum(d[type]);}
function dayItems(type,dinner){
  const out=[];['breakfast','lunch','snack','evening'].forEach(m=>out.push(...MEALS[m][type]));
  if(!DINNERS[dinner].fixed) out.push(...DINNERS[dinner][type]);
  return out;
}
function dayTotal(type,dinner){
  const t=sum(dayItems(type,dinner));
  if(DINNERS[dinner].fixed){const x=DINNERS[dinner].fixed;t.k+=x.k;t.p+=x.p;t.c+=x.c;t.f+=x.f;}
  return t;
}
function slotItems(slot,type,dinner){
  if(slot.gym) return [];
  if(slot.key==='dinner') return DINNERS[dinner].fixed?[]:DINNERS[dinner][type];
  return MEALS[slot.key][type];
}
function weekTotals(){return WEEK.map(w=>dayTotal(w.type,w.dinner));}
function weekAvg(){const t=weekTotals();const a={k:0,p:0,c:0,f:0};t.forEach(x=>{a.k+=x.k;a.p+=x.p;a.c+=x.c;a.f+=x.f;});Object.keys(a).forEach(k=>a[k]/=7);return a;}
function shopping(){const s={};WEEK.forEach(w=>dayItems(w.type,w.dinner).forEach(([id,g])=>{s[id]=(s[id]||0)+g;}));return s;}
function checkpoint(start,n){return {lo:start-PACE.hi*n, hi:start-PACE.lo*n, mid:start-PACE.mid*n};}
