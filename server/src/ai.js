// Food photo / typed meal / nutrition label -> calories and macros, with Claude (structured JSON output).
// Model comes from env.AI_MODEL (default claude-opus-5-6, picked by the owner for accuracy).
// Server-side refusal fallback is on ("default" routing), so a rare policy decline is retried on another model.
// env.AI_MOCK = "1" returns canned answers (local tests, no API key, no cost).
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

export class AiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const Item = z.object({
  name: z.string().describe('ชื่ออาหารภาษาไทย'),
  name_en: z.string().describe('short English name'),
  portion: z.string().describe('ปริมาณที่เห็นเป็นภาษาไทย เช่น "1 จาน (ข้าว 1.5 ทัพพี)"'),
  grams: z.number().describe('น้ำหนักโดยประมาณ (กรัม)'),
  kcal: z.number(),
  protein: z.number().describe('กรัม'),
  carb: z.number().describe('กรัม'),
  fat: z.number().describe('กรัม'),
  confidence: z.enum(['high', 'medium', 'low']),
});
const FoodResult = z.object({
  is_food: z.boolean(),
  title: z.string().describe('ชื่อมื้อสั้นๆ ภาษาไทย'),
  items: z.array(Item),
  notes: z.string().describe('สมมติฐานสำคัญที่ใช้ประเมิน 1-2 ประโยค ภาษาไทย'),
  tips: z.string().describe('คำแนะนำสั้นๆ 1 ประโยค ภาษาไทย'),
});
const Nut = z.object({
  kcal: z.number(), protein: z.number(), carb: z.number(), fat: z.number(),
  sugar: z.number(), sodium_mg: z.number(),
});
const LabelResult = z.object({
  is_label: z.boolean(),
  product: z.string(),
  brand: z.string(),
  serving: z.string().describe('หนึ่งหน่วยบริโภคตามฉลาก เช่น "1 ซอง (30 ก.)"'),
  serving_g: z.number().describe('กรัมหรือมิลลิลิตรต่อหน่วยบริโภค, 0 ถ้าไม่ระบุ'),
  servings_per_pack: z.number().describe('จำนวนหน่วยบริโภคต่อบรรจุภัณฑ์, 0 ถ้าไม่ระบุ'),
  per_serving: Nut,
  notes: z.string(),
});

const FOOD_SYSTEM = `คุณคือนักกำหนดอาหาร (dietitian) ที่เชี่ยวชาญอาหารในประเทศไทย ทั้งอาหารตามสั่ง สตรีทฟู้ด ร้านข้าวแกง ก๋วยเตี๋ยว อาหารอีสาน อาหารเหนือ อาหารใต้ ขนมไทย เครื่องดื่มคาเฟ่ อาหารร้านสะดวกซื้อ (7-Eleven, Lotus's, Big C) ฟาสต์ฟู้ด บุฟเฟต์ และอาหารนานาชาติ
งานของคุณ: ประเมินพลังงาน (kcal) และสารอาหารหลัก (โปรตีน คาร์โบไฮเดรต ไขมัน เป็นกรัม) ของอาหารจากรูปถ่ายหรือคำบรรยายของผู้ใช้

วิธีประเมิน
- แยกเป็นรายการตามส่วนที่เห็นชัด เช่น ข้าวสวย / กับข้าว / ไข่ดาว / น้ำจิ้ม / เครื่องดื่ม ถ้าเป็นจานเดียวที่ผสมกันจนแยกไม่ได้ (เช่น ผัดไทย ข้าวผัด ก๋วยเตี๋ยว) ให้เป็นรายการเดียว
- ประมาณกรัมจากขนาดภาชนะและสิ่งอ้างอิงในรูป (จานข้าวทั่วไป 9-10 นิ้ว ช้อน ตะเกียบ มือ แก้ว 16-22 ออนซ์) ข้าวสวย 1 ทัพพี ประมาณ 55-60 กรัม หรือ 80 kcal
- คิดรวมน้ำมันที่ใช้ผัดหรือทอด กะทิ น้ำตาล ซอส น้ำจิ้ม และน้ำตาลในเครื่องดื่มด้วย ร้านข้างทางมักใช้น้ำมันและน้ำตาลมากกว่าทำเอง
- ส่วนที่มองไม่เห็นให้ประมาณจากสูตรที่พบบ่อยในไทย ถ้าผู้ใช้บอกรายละเอียดมา ให้เชื่อข้อมูลของผู้ใช้ก่อนเสมอ
- ตัวเลขต้องสอดคล้องกัน: kcal ใกล้เคียง 4×โปรตีน + 4×คาร์บ + 9×ไขมัน (คลาดเคลื่อนไม่เกินประมาณ 10%)
- kcal เป็นจำนวนเต็ม โปรตีน คาร์บ ไขมัน เป็นทศนิยม 1 ตำแหน่ง
- confidence: high = เห็นชัดและเป็นเมนูมาตรฐาน, medium = ปริมาณหรือสูตรไม่แน่นอน, low = ข้อมูลน้อย ต้องเดามาก
- ถ้ารูปไม่ใช่อาหารหรือเครื่องดื่ม ให้ is_food = false, items เป็นลิสต์ว่าง และบอกเหตุผลสั้นๆ ใน notes

การตอบ
- name, portion, title, notes, tips เป็นภาษาไทยที่อ่านง่าย ส่วน name_en เป็นภาษาอังกฤษสั้นๆ
- title คือชื่อมื้อสั้นๆ เช่น "ข้าวกะเพราหมูสับไข่ดาว"
- notes คือสมมติฐานที่ใช้ เช่น "คิดน้ำมันผัด 1 ช้อนโต๊ะครึ่ง"
- tips คือคำแนะนำ 1 ประโยคที่ใช้ได้จริงกับเป้าหมายของผู้ใช้ (ถ้ารู้) เช่น วิธีลดแคลมื้อนี้หรือเพิ่มโปรตีน พูดแบบเพื่อนที่ให้กำลังใจ ไม่ตำหนิ`;

const LABEL_SYSTEM = `คุณอ่านฉลากโภชนาการของสินค้าในไทย ทั้งกรอบ "ข้อมูลโภชนาการ" ฉลาก GDA หน้าซอง (ค่าพลังงาน น้ำตาล ไขมัน โซเดียม ต่อ 1 ซองหรือ 1 ชิ้น) และฉลากภาษาอังกฤษแบบ Nutrition Facts
งานของคุณ: ดึงตัวเลขต่อหนึ่งหน่วยบริโภคออกมาให้ตรงกับฉลาก
- ใช้ค่าที่พิมพ์บนฉลากตรงๆ ห้ามเดา ค่าไหนไม่มีบนฉลากให้ใส่ 0 และบอกใน notes
- ถ้ามีเฉพาะค่าต่อ 100 กรัม/มล. และรู้ขนาดหนึ่งหน่วยบริโภค ให้คำนวณเป็นต่อหน่วยบริโภค ถ้าไม่รู้ ให้ใช้ค่าต่อ 100 กรัม และ serving = "100 กรัม", serving_g = 100
- ถ้าฉลาก GDA บอกค่าต่อทั้งซอง ให้ serving = "1 ซอง" และ servings_per_pack = 1
- พลังงานเป็น kcal (ถ้าฉลากเป็น kJ ให้หารด้วย 4.184) โซเดียมเป็นมิลลิกรัม
- product และ brand อ่านจากบรรจุภัณฑ์ถ้าเห็น ไม่เห็นให้เว้นว่าง
- ถ้ารูปไม่ใช่ฉลากโภชนาการ ให้ is_label = false และอธิบายใน notes`;

function userText(kind, { text, hint, context }) {
  const parts = [];
  if (kind === 'photo') parts.push('ประเมินอาหารในรูปนี้');
  if (kind === 'text') parts.push(`ผู้ใช้กินอาหารต่อไปนี้: ${text}`);
  if (kind === 'label') parts.push('อ่านฉลากโภชนาการในรูปนี้');
  if (hint) parts.push(`ผู้ใช้บอกเพิ่มว่า: ${hint}`);
  if (context && kind !== 'label') parts.push(`ข้อมูลผู้ใช้: ${context}`);
  return parts.join('\n');
}

export async function analyze(env, kind, input) {
  if (env.AI_MOCK === '1') return mock(kind, input);
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 120_000 });
  const content = [];
  if (input.image) content.push({ type: 'image', source: { type: 'base64', media_type: input.mediaType, data: input.image } });
  content.push({ type: 'text', text: userText(kind, input) });
  const usage = { input: 0, output: 0 };
  let lastStop = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      res = await client.beta.messages.parse({
        model: env.AI_MODEL || 'claude-opus-5-6',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: kind === 'label' ? LABEL_SYSTEM : FOOD_SYSTEM,
        output_config: { effort: 'medium', format: betaZodOutputFormat(kind === 'label' ? LabelResult : FoodResult) },
        messages: [{ role: 'user', content }],
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('anthropic auth', e.message); throw new AiError(503, 'ai key invalid'); }
      if (e instanceof Anthropic.RateLimitError) throw new AiError(429, 'ai busy');
      if (e instanceof Anthropic.BadRequestError) {
        console.error('anthropic 400', e.message);
        if (/credit|balance|billing/i.test(e.message)) throw new AiError(402, 'ai credit low');
        throw new AiError(502, 'ai request rejected');
      }
      if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.InternalServerError) throw new AiError(502, 'ai unavailable');
      if (e instanceof Anthropic.APIError) { console.error('anthropic', e.status, e.message); throw new AiError(502, 'ai error'); }
      // the reply was not valid JSON for the schema: try once more
      console.error('ai parse', e && e.message);
      if (attempt === 0) continue;
      throw new AiError(502, 'ai gave no usable answer');
    }
    const u = res.usage || {};
    usage.input += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    usage.output += u.output_tokens || 0;
    lastStop = res.stop_reason;
    if (res.stop_reason === 'refusal') throw new AiError(422, 'ai refused');
    if (res.stop_reason === 'end_turn' && res.parsed_output) return { result: tidy(kind, res.parsed_output), usage, model: res.model };
    // schema_enforcement_failed / empty: discard and resend once
  }
  throw new AiError(502, 'ai gave no usable answer (' + lastStop + ')');
}

const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
const pos = v => Math.max(0, Number(v) || 0);
function tidy(kind, o) {
  if (kind === 'label') {
    const p = o.per_serving || {};
    return { ...o, serving_g: pos(o.serving_g), servings_per_pack: pos(o.servings_per_pack),
      per_serving: { kcal: Math.round(pos(p.kcal)), protein: r1(pos(p.protein)), carb: r1(pos(p.carb)), fat: r1(pos(p.fat)), sugar: r1(pos(p.sugar)), sodium_mg: Math.round(pos(p.sodium_mg)) } };
  }
  return { ...o, items: (o.items || []).slice(0, 20).map(it => ({ ...it, grams: Math.round(pos(it.grams)), kcal: Math.round(pos(it.kcal)),
    protein: r1(pos(it.protein)), carb: r1(pos(it.carb)), fat: r1(pos(it.fat)) })) };
}

function mock(kind, { text, hint }) {
  const usage = { input: 1200, output: 300 };
  if (kind === 'label') return { usage, model: 'mock', result: tidy('label', { is_label: true, product: 'ข้าวเกรียบกุ้ง (ทดสอบ)', brand: 'Mock', serving: '1 ซอง (30 ก.)', serving_g: 30,
    servings_per_pack: 1, per_serving: { kcal: 150, protein: 2, carb: 18, fat: 7.5, sugar: 2, sodium_mg: 210 }, notes: 'ข้อมูลทดสอบ' }) };
  if (/ไม่ใช่อาหาร|not food/i.test(text || hint || '')) return { usage, model: 'mock', result: { is_food: false, title: '', items: [], notes: 'รูปนี้ไม่ใช่อาหาร', tips: '' } };
  return { usage, model: 'mock', result: tidy('food', { is_food: true, title: text ? text.slice(0, 40) : 'ข้าวกะเพราหมูสับไข่ดาว',
    items: [
      { name: 'ข้าวสวย', name_en: 'steamed rice', portion: '1.5 ทัพพี', grams: 150, kcal: 195, protein: 3.9, carb: 43, fat: 0.5, confidence: 'high' },
      { name: 'ผัดกะเพราหมูสับ', name_en: 'stir-fried basil pork', portion: '1 ส่วน', grams: 120, kcal: 290, protein: 18, carb: 6, fat: 21.5, confidence: 'medium' },
      { name: 'ไข่ดาว', name_en: 'fried egg', portion: '1 ฟอง', grams: 50, kcal: 120, protein: 6.5, carb: 0.4, fat: 10.3, confidence: 'high' },
    ],
    notes: 'ข้อมูลทดสอบ (โหมดจำลอง)' + (hint ? ' · ' + hint : ''), tips: 'ขอไข่ต้มแทนไข่ดาวจะลดได้ราว 50 kcal' }) };
}
