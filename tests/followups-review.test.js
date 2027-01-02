const assert = require("assert"), F = require("../swipe-drive/crm/followups-core.js"), V = require("../swipe-drive/crm/followups-review.js"), SIG = require("../email-signature.js"); let n = 0; const T = "2027-01-02";
const mk = (o) => F.newRecord(Object.assign({ firstName: "Ann", lastName: "Example", email: "ann@example.com", car: "BMW X1", stage: "m0", sentDate: "2026-12-10" }, o), T);
const kinds = (l) => l.map(x => x.kind + ":" + (x.title || x.key.split(":")[0]));
// wording: every stage of the longest agreement says something different, in all three versions
const st = F.stagesFor(60).concat([0, 1, 2].map(i => ({ id: "kit" + i, m: null, kind: "kit" }))), subj = new Set(), para = new Map();
for (const s of st) { const vs = F.variants(s.kind, s); assert.strictEqual(vs.length, 3);
  for (let i = 0; i < 3; i++) { const v = vs[i], words = ["Hi Jo,"].concat(v.p, ["Kind regards,"]).join(" ").replace(/\{\w+\}/g, "X").split(/\s+/).length;
    assert.ok(!subj.has(v.s), "subject repeats: " + v.s); subj.add(v.s);
    for (const sen of v.p.slice(0, -1).join(" ").split(/(?<=[.?!])\s+/).filter(x => x.split(" ").length > 6)) { assert.ok(!para.has(sen) || para.get(sen) === s.id, "sentence repeats in " + s.id + " and " + para.get(sen) + ": " + sen); para.set(sen, s.id); }
    assert.ok(i === 0 ? v.p.length <= 3 : words >= 80 && words <= (i === 1 ? 140 : 150), s.id + " v" + i + " words " + words);
    assert.ok(/\{wa\}/.test(v.p[v.p.length - 1]) && v.p.slice(0, -1).every(x => !/\{wa\}/.test(x)), s.id + i);
    for (const car of ["BMW X1", ""]) { const m = F.build({ ...mk({}), term: 60, path: s.kind === "kit" ? "kit" : "journey", car }, i, s), vis = (m.subject + " " + m.text.replace(SIG.TEXT, "")).replace(/https:\/\/\S+/g, "");
      assert.ok(!/[-\u2010-\u2015]/.test(vis), "dash " + s.id + i); assert.ok(!/\{\w+\}/.test(vis) && !/£|%|monthly|per month/i.test(vis)); if (s.m) assert.ok(!/\b(?!6\b)\d+\b/.test(vis.replace(new RegExp("\\b" + s.m + "\\b", "g"), "")), "number " + s.id + i); } n++; } }
for (const [a, b] of [["BMW X1 xDrive23i", "X1"], ["F70 120 M Sport", "1 SERIES"], ["BMW 1 Series", "1 SERIES"], ["U11 iX1 xDrive30 M Sport", "IX1"], ["M340i", "3 SERIES"], ["G80 M3 Competition", "M3"], ["NA5 iX3 50 xDrive", "IX3"], ["i4 eDrive40", "I4"], ["F95 X5 M Competition", "X5"], ["BMW iX xDrive50", "IX"], ["", ""]]) { assert.strictEqual(V.model(a), b, a); n++; }
assert.strictEqual(V.phoneKey("+44 7700 900123"), "07700900123"); assert.strictEqual(V.phoneKey("0044 7700900123"), "07700900123"); n++;
// a clean record raises nothing
assert.deepStrictEqual(V.scan([mk({ phone: "07700 900123", purchaseDate: "2026-11-20" })], [], T), []); n++;
// handover match, patch, due date
const H = [{ out: "2026-12-15", reg: "AB76 CDE", type: "new", car: "X1 sDrive20i", order_date: "2026-11-20" }, { out: "2026-12-12", reg: "XY76ZZZ", type: "used", car: "X5 xDrive45e" }];
let r = mk({ purchaseDate: "2026-12-01" }), l = V.scan([r], H, T); assert.strictEqual(l.length, 1); assert.ok(l[0].kind === "handover" && l[0].sure && l[0].options.length === 1);
let p = V.handoverPatch(r, l[0].options[0]), q = V.withPatch(r, p); assert.strictEqual(q.start, "2026-12-15"); assert.strictEqual(q.reg, "AB76CDE"); assert.strictEqual(q.due, "2026-12-17"); assert.strictEqual(r.start, "2026-12-08"); assert.deepStrictEqual(V.scan([q], H, T), []); n++;
// purchase date after the handover falls back to the order date; a reg already used is not offered again
assert.strictEqual(V.handoverPatch({ ...r, purchaseDate: "2026-12-20" }, H[0]).purchaseDate, "2026-11-20"); assert.strictEqual(V.handoverPatch({ ...r, purchaseDate: "2026-12-20" }, H[1]).purchaseDate, null);
assert.ok(!V.scan([q, mk({ firstName: "Bob", lastName: "Other", email: "bob@example.com" })], H, T).some(x => x.kind === "handover")); n++;
// no model known: never "sure"
assert.ok(V.scan([mk({ car: "BMW" })], H, T).filter(x => x.kind === "handover").every(x => !x.sure && x.options.length === 2)); n++;
// same purchase and collection date, future date, missing and bad fields
assert.ok(kinds(V.scan([mk({ stage: "buy", sentDate: "2026-09-01" })], [], T)).join().includes("same as the purchase date"));
assert.ok(kinds(V.scan([{ ...mk({}), start: "2027-03-01", history: [{ stage: "m0", date: "2026-12-10", variant: 1 }] }], [], T)).join().includes("in the future")); n++;
assert.deepStrictEqual(kinds(V.scan([{ ...mk({ purchaseDate: "2026-11-20" }), firstName: "ann ", lastName: "", email: "bad", car: "", phone: "123" }], [], T)).sort(), ["input:Email address does not look right", "input:Mobile number does not look right", "input:No car noted", "input:No surname", "patch:Tidy the name"]); n++;
assert.ok(!V.scan([mk({ lastName: "McDonald", purchaseDate: "2026-11-20" })], [], T).length); n++;
// duplicates: merge keeps sent emails and notes from both, fills blanks; two cars are flagged; dismissing sticks
const a = F.markSent(mk({ notes: "one" }), "2026-12-10", 0), b = { ...mk({ email: "ANN@example.com", phone: "07700900123", notes: "two" }), id: "other1234" };
const d = V.scan([b, a], [], T).find(x => x.kind === "duplicate"); assert.ok(d.id === a.id && d.other === b.id && !d.twoCars); const m = V.merge(a, b);
assert.ok(m.phone === "07700900123" && /one\ntwo/.test(m.notes) && m.history.filter(h => !h.skipped).length === 1 && m.id === a.id && m.due === a.due); n++;
assert.ok(V.scan([a, { ...b, car: "BMW X5" }], [], T).find(x => x.kind === "duplicate").twoCars); assert.ok(!V.scan([V.dismiss(a, d.key, T), b], [], T).some(x => x.kind === "duplicate")); n++;
assert.throws(() => V.readHandovers('{"rows":[]}'), /handover dates/); n++;
console.log("followups review tests passed:", n);
