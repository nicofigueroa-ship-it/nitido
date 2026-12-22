// Reads the event of an invitation (iCalendar, RFC 5545). Pure logic.
// Outlook and Exchange name time zones the way Windows does.
const WINDOWS_ZONES = {
  "Pacific SA Standard Time": "America/Santiago",
  "Magallanes Standard Time": "America/Punta_Arenas",
  "Easter Island Standard Time": "Pacific/Easter",
  "Argentina Standard Time": "America/Argentina/Buenos_Aires",
  "SA Pacific Standard Time": "America/Bogota",
  "SA Western Standard Time": "America/La_Paz",
  "SA Eastern Standard Time": "America/Cayenne",
  "E. South America Standard Time": "America/Sao_Paulo",
  "Montevideo Standard Time": "America/Montevideo",
  "Paraguay Standard Time": "America/Asuncion",
  "Venezuela Standard Time": "America/Caracas",
  "Central Standard Time (Mexico)": "America/Mexico_City",
  "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "Pacific Standard Time": "America/Los_Angeles",
  "Atlantic Standard Time": "America/Halifax",
  "GMT Standard Time": "Europe/London",
  "Greenwich Standard Time": "Atlantic/Reykjavik",
  "Romance Standard Time": "Europe/Paris",
  "W. Europe Standard Time": "Europe/Berlin",
  "Central Europe Standard Time": "Europe/Budapest",
  "Central European Standard Time": "Europe/Warsaw",
  "E. Europe Standard Time": "Europe/Chisinau",
  "FLE Standard Time": "Europe/Kiev",
  "GTB Standard Time": "Europe/Bucharest",
  "Turkey Standard Time": "Europe/Istanbul",
  "Russian Standard Time": "Europe/Moscow",
  "South Africa Standard Time": "Africa/Johannesburg",
  "Israel Standard Time": "Asia/Jerusalem",
  "Arabian Standard Time": "Asia/Dubai",
  "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai",
  "Singapore Standard Time": "Asia/Singapore",
  "Tokyo Standard Time": "Asia/Tokyo",
  "Korea Standard Time": "Asia/Seoul",
  "AUS Eastern Standard Time": "Australia/Sydney",
  "New Zealand Standard Time": "Pacific/Auckland",
  UTC: "UTC"
};
const unescapeIcs = s => s.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? "\n" : c));

function parseInvite(source) {
  const lines = (source || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
  const stack = [],
    offsets = {};
  let event = null,
    done = null,
    method = "",
    zone = "";
  for (const line of lines) {
    const m = /^([A-Za-z0-9-]+)((?:;[^=;:]+=(?:"[^"]*"|[^;:]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase(),
      value = m[3];
    const params = Object.fromEntries(
      [...m[2].matchAll(/;([^=;:]+)=("[^"]*"|[^;:]*)/g)].map(p => [p[1].toUpperCase(), p[2].replace(/^"|"$/g, "")])
    );
    if (name === "BEGIN") {
      stack.push(value.toUpperCase());
      if (value.toUpperCase() === "VEVENT" && !done) event = {};
      continue;
    }
    if (name === "END") {
      stack.pop();
      if (value.toUpperCase() === "VEVENT") {
        done ||= event;
        event = null;
      }
      continue;
    }
    const inside = stack.at(-1);
    if (inside === "VCALENDAR" && name === "METHOD") method = value.toUpperCase();
    else if (inside === "VTIMEZONE" && name === "TZID") zone = value;
    else if (inside === "STANDARD" && name === "TZOFFSETTO") offsets[zone] = value;
    else if (inside === "VEVENT" && event && !event[name]) event[name] = { value, params };
  }
  if (!done?.DTSTART) return null;
  const start = readTime(done.DTSTART, offsets);
  if (!start) return null;
  const allDay = start.allDay;
  let end = done.DTEND && readTime(done.DTEND, offsets)?.time;
  if (!end && done.DURATION) {
    const d = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(done.DURATION.value);
    if (d)
      end =
        start.time +
        ((+d[1] || 0) * 604800 + (+d[2] || 0) * 86400 + (+d[3] || 0) * 3600 + (+d[4] || 0) * 60 + (+d[5] || 0)) * 1000;
  }
  const text = k => (done[k] ? unescapeIcs(done[k].value).trim() : "");
  return {
    title: text("SUMMARY"),
    start: start.time,
    end: end || start.time + (allDay ? 864e5 : 36e5),
    allDay,
    place: text("LOCATION"),
    details: text("DESCRIPTION"),
    rule: done.RRULE?.value || "",
    organizer: done.ORGANIZER?.params.CN || (done.ORGANIZER?.value || "").replace(/^mailto:/i, ""),
    cancelled: method === "CANCEL" || done.STATUS?.value === "CANCELLED",
    asksReply: method === "REQUEST"
  };
}

function readTime({ value, params }, offsets) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h = 0, mi = 0, s = 0] = m.slice(1, 7).map(x => (x === undefined ? undefined : +x));
  if (m[4] === undefined) return { time: new Date(y, mo - 1, d).getTime(), allDay: true };
  const utc = Date.UTC(y, mo - 1, d, h, mi, s);
  if (m[7]) return { time: utc };
  const zone = WINDOWS_ZONES[params.TZID] || params.TZID;
  if (!zone) return { time: new Date(y, mo - 1, d, h, mi, s).getTime() };
  try {
    // The wall clock in that zone at the guessed instant shows how far off the guess is; twice for clock changes.
    let time = utc;
    for (let i = 0; i < 2; i++) time += utc - wallClock(time, zone);
    return { time };
  } catch {
    const o = /^([+-])(\d\d)(\d\d)$/.exec(offsets[params.TZID] || "");
    return { time: o ? utc - (o[1] === "-" ? -1 : 1) * (+o[2] * 60 + +o[3]) * 6e4 : new Date(y, mo - 1, d, h, mi, s).getTime() };
  }
}
function wallClock(time, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric"
    })
      .formatToParts(time)
      .map(x => [x.type, +x.value])
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

if (typeof module !== "undefined") module.exports = { parseInvite };
