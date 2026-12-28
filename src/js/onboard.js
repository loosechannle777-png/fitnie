// Profile wizard: body -> daily life -> goal -> targets (everyone gets their own numbers)
import { sheet, icon, stk, esc, fmt, mascot, toast, $, $$ } from './ui.js';
import { profile, saveProfile, logBody, weightOn } from './model.js';
import { ACTIVITY, GOALS, targets, bmr, weeksToGoal, bmi, bmiLabel } from './calc.js';
import { today } from './dates.js';
import { tap } from './native.js';

export function openProfileEditor({ first = false, onDone } = {}) {
  const p = { ...profile() };
  if (!p.weight) p.weight = weightOn(today()) || 0;
  let step = 0;
  const s = sheet(`<div class="steps"><i></i><i></i><i></i><i></i></div><div data-body></div>
    <div class="foot"><button class="btn" data-back>${icon('left')} ย้อนกลับ</button><button class="btn pri" data-next>ต่อไป ${icon('right')}</button></div>`,
    { dismiss: !first, onClose: () => onDone && onDone() });
  const body = $('[data-body]', s.el);
  const num = (k, v) => { const x = parseFloat(v); p[k] = Number.isFinite(x) ? x : 0; };
  const age = () => p.birthYear ? new Date().getFullYear() - p.birthYear : '';

  const steps = [
    () => `<div class="center">${mascot('happy', 'dlg-m')}<h2>มารู้จักกันหน่อย</h2><p class="muted small">ใช้คำนวณพลังงานที่ร่างกายใช้ต่อวัน ข้อมูลอยู่ในบัญชีของคุณคนเดียว</p></div>
      <label class="fld"><span>ชื่อเล่น</span><input class="inp" data-k="name" value="${esc(p.name)}" maxlength="30" placeholder="ให้ Fitnie เรียกว่าอะไรดี"></label>
      <div class="seg" style="margin:6px 0"><button data-sex="m" class="${p.sex !== 'f' ? 'on' : ''}">ชาย</button><button data-sex="f" class="${p.sex === 'f' ? 'on' : ''}">หญิง</button></div>
      <div class="fld-row3"><label class="fld"><span>อายุ</span><div class="unit" data-u="ปี"><input class="inp" inputmode="numeric" data-k="age" value="${age()}"></div></label>
        <label class="fld"><span>ส่วนสูง</span><div class="unit" data-u="ซม."><input class="inp" inputmode="decimal" data-k="height" value="${p.height || ''}"></div></label>
        <label class="fld"><span>น้ำหนัก</span><div class="unit" data-u="กก."><input class="inp" inputmode="decimal" data-k="weight" value="${p.weight || ''}"></div></label></div>
      <label class="fld"><span>% ไขมันในร่างกาย (ถ้ารู้ ช่วยให้แม่นขึ้น)</span><div class="unit" data-u="%"><input class="inp" inputmode="decimal" data-k="bodyFat" value="${p.bodyFat || ''}" placeholder="ไม่รู้ก็เว้นไว้"></div></label>`,
    () => `<h2>วันปกติของคุณเป็นแบบไหน</h2><p class="muted small">ไม่นับการออกกำลังกาย (บันทึกแยกแล้วบวกให้เอง)</p>
      <div style="display:grid;gap:8px">${ACTIVITY.map(a => `<button class="pick ${p.activity === a.id ? 'on' : ''}" data-act="${a.id}"><b>${a.name}</b><small>${a.hint}</small></button>`).join('')}</div>`,
    () => `<h2>เป้าหมาย</h2>
      <div class="pick-grid" style="grid-template-columns:repeat(3,1fr)">${GOALS.map(g => `<button class="pick ${p.goal === g.id ? 'on' : ''}" data-goal="${g.id}">${stk(g.id === 'lose' ? 'chart_decreasing' : g.id === 'gain' ? 'flexed_biceps' : 'balance_scale')}<b>${g.name}</b></button>`).join('')}</div>
      ${p.goal === 'keep' ? '' : `<div class="muted small" style="margin:12px 2px 4px">เร็วแค่ไหน (กก./สัปดาห์)</div>
        <div class="seg">${(p.goal === 'gain' ? [0.25, 0.5] : [0.25, 0.5, 0.75, 1]).map(r => `<button data-rate="${r}" class="${p.rate === r ? 'on' : ''}">${r}</button>`).join('')}</div>
        <p class="muted small">${p.goal === 'lose' ? '0.5 กก./สัปดาห์ ลดได้จริงและยังรักษากล้ามเนื้อ' : 'เพิ่มช้า ๆ จะได้กล้ามมากกว่าไขมัน'}</p>
        <label class="fld"><span>น้ำหนักเป้าหมาย</span><div class="unit" data-u="กก."><input class="inp" inputmode="decimal" data-k="targetWeight" value="${p.targetWeight || ''}"></div></label>`}`,
    () => {
      const t = targets(p, p.weight);
      const wk = weeksToGoal(p, p.weight);
      const b = bmi(p.weight, p.height);
      return `<div class="center">${mascot('love', 'dlg-m')}<h2>แผนของ${esc(p.name || 'คุณ')}</h2></div>
      <div class="targets"><div><b class="num">${fmt(t.kcal)}</b><small>kcal/วัน</small></div><div><b class="num">${t.protein}</b><small>โปรตีน ก.</small></div><div><b class="num">${t.carb}</b><small>คาร์บ ก.</small></div><div><b class="num">${t.fat}</b><small>ไขมัน ก.</small></div></div>
      <div class="note">ร่างกายใช้พลังงานพื้นฐาน (BMR) ${fmt(t.bmr)} kcal · รวมกิจวัตร (TDEE) ${fmt(t.tdee)} kcal${t.delta ? ` · ${t.delta < 0 ? 'ลด' : 'เพิ่ม'} ${fmt(Math.abs(t.delta))} kcal/วัน` : ''}
        ${b ? `<br>BMI ${fmt(b, 1)} (${bmiLabel(b)})` : ''}${wk ? `<br>ถึงเป้า ${p.targetWeight} กก. ในประมาณ ${wk} สัปดาห์` : ''}${t.floored ? '<br>ตั้งไว้ไม่ต่ำกว่าขั้นต่ำที่ปลอดภัย' : ''}</div>
      <div class="muted small" style="margin:10px 2px 4px">ออกกำลังกายแล้วได้กินเพิ่มกี่ %</div>
      <div class="seg">${[0, 50, 100].map(v => `<button data-eb="${v}" class="${(p.eatBack ?? 50) === v ? 'on' : ''}">${v}%</button>`).join('')}</div>
      <details style="margin-top:12px" ${p.kcalOverride || p.proteinOverride || p.waterGoal ? 'open' : ''}><summary class="small muted">ปรับเป้าเอง</summary>
        <div class="fld-row"><label class="fld"><span>แคลต่อวัน (0 = อัตโนมัติ)</span><input class="inp" inputmode="numeric" data-k="kcalOverride" value="${p.kcalOverride || ''}"></label>
        <label class="fld"><span>โปรตีน ก./วัน (0 = อัตโนมัติ)</span><input class="inp" inputmode="numeric" data-k="proteinOverride" value="${p.proteinOverride || ''}"></label></div>
        <label class="fld"><span>น้ำต่อวัน มล. (0 = อัตโนมัติ)</span><input class="inp" inputmode="numeric" data-k="waterGoal" value="${p.waterGoal || ''}"></label></details>
      <p class="muted small">ตัวเลขเป็นค่าประมาณจากสูตรมาตรฐาน (Mifflin-St Jeor / Katch-McArdle) ดูน้ำหนักจริง 2–3 สัปดาห์แล้วปรับได้ · ถ้ามีโรคประจำตัว ปรึกษาแพทย์ก่อนนะ</p>`;
    },
  ];
  const read = () => {
    $$('[data-k]', body).forEach(i => {
      const k = i.dataset.k;
      if (k === 'name') p.name = i.value.trim();
      else if (k === 'age') { const a = parseInt(i.value, 10); p.birthYear = a > 5 && a < 110 ? new Date().getFullYear() - a : 0; }
      else num(k, i.value);
    });
  };
  const valid = () => {
    if (step === 0) {
      if (!p.birthYear) return 'ใส่อายุก่อนนะ';
      if (!(p.height > 90 && p.height < 250)) return 'ใส่ส่วนสูงเป็นเซนติเมตร';
      if (!(p.weight > 25 && p.weight < 350)) return 'ใส่น้ำหนักเป็นกิโลกรัม';
    }
    return '';
  };
  const draw = () => {
    body.innerHTML = steps[step]();
    $$('.steps i', s.el).forEach((x, i) => x.classList.toggle('on', i === step));
    $('[data-back]', s.el).style.visibility = step ? 'visible' : 'hidden';
    $('[data-next]', s.el).innerHTML = step === steps.length - 1 ? `${icon('check')} เริ่มใช้แผนนี้` : `ต่อไป ${icon('right')}`;
  };
  s.el.addEventListener('click', e => {
    const t = e.target;
    const sx = t.closest('[data-sex]'); if (sx) { p.sex = sx.dataset.sex; $$('[data-sex]', body).forEach(b => b.classList.toggle('on', b === sx)); return; }
    const ac = t.closest('[data-act]'); if (ac) { p.activity = ac.dataset.act; $$('[data-act]', body).forEach(b => b.classList.toggle('on', b === ac)); tap(); return; }
    const g = t.closest('[data-goal]'); if (g) { read(); p.goal = g.dataset.goal; if (p.goal === 'gain' && p.rate > 0.5) p.rate = 0.25; if (!p.rate) p.rate = 0.5; draw(); tap(); return; }
    const r = t.closest('[data-rate]'); if (r) { p.rate = +r.dataset.rate; $$('[data-rate]', body).forEach(b => b.classList.toggle('on', b === r)); return; }
    const eb = t.closest('[data-eb]'); if (eb) { p.eatBack = +eb.dataset.eb; $$('[data-eb]', body).forEach(b => b.classList.toggle('on', b === eb)); return; }
    if (t.closest('[data-back]')) { read(); step = Math.max(0, step - 1); draw(); return; }
    if (t.closest('[data-next]')) {
      read();
      const err = valid();
      if (err) { toast(err); return; }
      if (step < steps.length - 1) { step++; draw(); return; }
      const before = profile();
      saveProfile({ ...p, setup: true, startWeight: before.startWeight || p.weight, startDate: before.startDate || today() });
      if (p.weight && p.weight !== weightOn(today())) logBody(today(), { weight: p.weight, ...(p.bodyFat ? { bodyFat: p.bodyFat } : {}) });
      tap('success');
      toast(before.setup ? 'อัปเดตแผนแล้ว' : 'พร้อมแล้ว ไปลุยกัน!', stk('flexed_biceps'));
      s.close();
    }
  });
  s.el.addEventListener('change', e => { if (step === 3 && e.target.matches('[data-k]')) { read(); draw(); } });
  draw();
  return s;
}
export { bmr };
