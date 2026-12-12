// Availability proxy for Finca Aquarius.
//
// Huurkalender does not allow browser requests from other sites, and its
// per-stay API is rate limited. This function asks Huurkalender once for the
// occupancy of all three apartments and caches the answer briefly, so the
// website never sends a burst of requests.
//
//   GET /.netlify/functions/availability?month=2027-01
//     -> { month, rooms: { "19622": { booked: ["2027-01-03", ...] }, ... } }
//        "booked" lists the nights that are taken (night of date D = D to D+1).
//
//   GET /.netlify/functions/availability?room=19622&checkin=2027-01-10&checkout=2027-01-13
//     -> Huurkalender's own answer for that stay ({ available, booking_url, error })

const ACCOUNT = '19804';                    // Huurkalender summary calendar of the finca
const ROOMS = ['19622', '19623', '19624'];  // Apartment 1, 2, 3
const TTL = 5 * 60 * 1000;                  // keep answers for 5 minutes
const cache = new Map();

const json = (body, status = 200, maxAge = 300) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': `public, max-age=60, s-maxage=${maxAge}`,
    'netlify-cdn-cache-control': `public, s-maxage=${maxAge}, stale-while-revalidate=600`,
  },
});

async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isMonth = (s) => /^\d{4}-\d{2}$/.test(s || '');

// Pure: turn Huurkalender's "booked" answer into booked nights per room.
// part_2 on a date means the afternoon is taken, so that night is booked.
export function bookedNights(raw, month) {
  const rooms = {};
  for (const id of ROOMS) {
    const days = (raw && raw[id]) || {};
    const inMonth = Object.keys(days).filter((d) => d.startsWith(month)).sort();
    // per day: "b" whole day taken, "a" arrival (afternoon taken), "m" departure (morning taken)
    const marks = {};
    for (const d of inMonth) {
      const p1 = !!(days[d] && days[d].part_1), p2 = !!(days[d] && days[d].part_2);
      if (p1 || p2) marks[d] = p1 && p2 ? 'b' : p2 ? 'a' : 'm';
    }
    rooms[id] = { booked: inMonth.filter((d) => days[d] && days[d].part_2), days: marks };
  }
  return { month, rooms };
}

async function loadMonth(month) {
  const res = await fetch('https://www.huurkalender.nl/plugins/ajax/get.php?booked', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'accept': 'application/json, text/javascript, */*; q=0.01',
      'x-requested-with': 'XMLHttpRequest',
      'origin': 'https://www.huurkalender.nl',
      'referer': `https://www.huurkalender.nl/vacancy/all/summary-${ACCOUNT}.html`,
      'user-agent': 'Mozilla/5.0 (compatible; FincaAquariusAvailability/1.0; +https://www.fincaaquarius.com)',
    },
    body: new URLSearchParams({ id: ACCOUNT, type: 'booked', widget: '1', date: `${month}-01`, time: '2' }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`huurkalender ${res.status}: ${text.slice(0, 160)}`);
  try { return bookedNights(JSON.parse(text), month); }
  catch (e) { throw new Error(`huurkalender answer was not JSON: ${text.slice(0, 160)}`); }
}

async function loadStay(room, checkin, checkout) {
  const url = `https://www.huurkalender.nl/api/calendar/${room}.json?checkin=${checkin}&checkout=${checkout}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`huurkalender ${res.status}`);
  return res.json();
}

export default async (req) => {
  const q = new URL(req.url).searchParams;
  try {
    if (isMonth(q.get('month'))) {
      const month = q.get('month');
      return json(await cached(`m:${month}`, () => loadMonth(month)));
    }
    const room = q.get('room'), ci = q.get('checkin'), co = q.get('checkout');
    if (ROOMS.includes(room) && isDate(ci) && isDate(co) && co > ci) {
      return json(await cached(`s:${room}:${ci}:${co}`, () => loadStay(room, ci, co)), 200, 120);
    }
    return json({ error: 'Use ?month=YYYY-MM or ?room=ID&checkin=YYYY-MM-DD&checkout=YYYY-MM-DD' }, 400, 0);
  } catch (e) {
    return json({ error: 'Availability could not be loaded', detail: String(e && e.message || e) }, 502, 0);
  }
};
