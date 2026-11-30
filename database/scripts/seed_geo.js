/**
 * NexBD geography seed — populates districts + upazilas from
 * database/seed-data/{divisions,districts,upazilas}.json
 * (open-admin-data/bangladesh-administrative-divisions, CC-BY-4.0).
 *
 * Idempotent: skips rows whose (name_en) already exists.
 * Usage: node database/scripts/seed_geo.js
 */
const oracledb = require('oracledb');
const fs = require('fs');
const path = require('path');

/** Bind strings as NVARCHAR so Bengali lands correctly in NVARCHAR2 columns
 *  (DB charset is WE8MSWIN1252; plain binds transcode and corrupt Unicode). */
function nv(v) {
  return typeof v === 'string' ? { val: v, type: oracledb.DB_TYPE_NVARCHAR } : v;
}
function nvb(binds) {
  const out = {};
  for (const [k, v] of Object.entries(binds)) out[k] = nv(v);
  return out;
}
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'apps', 'backend', '.env') });

const DATA = path.join(__dirname, '..', 'seed-data');

async function main() {
  const conn = await oracledb.getConnection({
    user: process.env.ORACLE_USER || 'NEXBD',
    password: process.env.ORACLE_PASSWORD || 'nexbd_123',
    connectString: process.env.ORACLE_CONNECT_STRING || 'localhost:1521/MNC',
  });
  try {
    const divisions = JSON.parse(fs.readFileSync(path.join(DATA, 'divisions.json'), 'utf8'));
    const districts = JSON.parse(fs.readFileSync(path.join(DATA, 'districts.json'), 'utf8'));
    const upazilas = JSON.parse(fs.readFileSync(path.join(DATA, 'upazilas.json'), 'utf8'));

    // division code (BD10…) -> division english name
    const divName = new Map(divisions.map((d) => [d.code.id, d.name.en]));

    // district code (BD1004…) -> our numeric id
    const distId = new Map();
    let dCount = 0;
    for (const d of districts) {
      const en = d.name.en;
      const bn = d.name.local;
      const div = d.parent ? divName.get(d.parent.id) ?? null : null;
      const exists = await conn.execute(
        `SELECT id FROM districts WHERE name_en = :en`, { en: nv(en) }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (exists.rows.length) {
        const id = exists.rows[0].ID ?? exists.rows[0].id;
        // heal previously corrupted bn/division values idempotently
        await conn.execute(
          `UPDATE districts SET name_bn = :bn, division = :div WHERE id = :id`,
          { bn: nv(bn), div: nv(div), id });
        distId.set(d.code.id, id);
        continue;
      }
      const r = await conn.execute(
        `INSERT INTO districts (id, name_en, name_bn, division)
         VALUES (districts_seq.NEXTVAL, :en, :bn, :div) RETURNING id INTO :nid`,
        { en: nv(en), bn: nv(bn), div: nv(div), nid: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
      const idArr = r.outBinds.NID ?? r.outBinds.nid;
      distId.set(d.code.id, Array.isArray(idArr) ? idArr[0] : idArr);
      dCount++;
    }
    console.log(`districts inserted: ${dCount}, mapped: ${distId.size}`);

    let uCount = 0;
    for (const u of upazilas) {
      const en = u.name.en;
      const bn = u.name.local;
      const did = distId.get(u.parent?.id);
      if (!did) { console.warn(`skip upazila ${en}: district ${u.parent?.id} unmapped`); continue; }
      const exists = await conn.execute(
        `SELECT id FROM upazilas WHERE district_id = :did AND name_en = :en`,
        { did, en: nv(en) }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (exists.rows.length) {
        await conn.execute(
          `UPDATE upazilas SET name_bn = :bn WHERE id = :id`,
          { bn: nv(bn), id: exists.rows[0].ID ?? exists.rows[0].id });
        continue;
      }
      await conn.execute(
        `INSERT INTO upazilas (id, district_id, name_en, name_bn)
         VALUES (upazilas_seq.NEXTVAL, :did, :en, :bn)`,
        { did, en: nv(en), bn: nv(bn) });
      uCount++;
    }
    await conn.commit();
    console.log(`upazilas inserted: ${uCount}`);
  } finally {
    await conn.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
