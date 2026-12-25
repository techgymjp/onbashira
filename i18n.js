// i18n: Japanese is the master text (embedded); other languages load from lang/<code>.json.
// Placeholders are {name}. Values may contain simple HTML (<b>, <kbd>).
export const LANGS = [
  ['ja', '日本語'], ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['de', 'Deutsch'],
  ['fr', 'Français'], ['it', 'Italiano'], ['ko', '한국어'], ['zh-TW', '繁體中文'], ['id', 'Bahasa Indonesia'],
  ['ru', 'Русский'], ['vi', 'Tiếng Việt'], ['tr', 'Türkçe'], ['th', 'ไทย'], ['ar', 'العربية'],
  ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ur', 'اردو'], ['sw', 'Kiswahili'], ['ta', 'தமிழ்'],
];
const RTL = new Set(['ar', 'ur']);

export const JA = {
  doc_title: '御柱祭3D｜おんばしら・木落しを体験する諏訪の祭りゲーム',
  doc_desc: '諏訪大社の御柱祭を3Dで体験するブラウザゲーム。山出し・木落し・川越し・建御柱に挑戦しよう。',
  loading: '読み込み中…',
  mute_on: '音 ON', mute_off: '音 OFF', mute_label: '音のオン・オフ',
  gl_lost: '描画が止まりました。再読み込みしますか？',
  game_name: '御柱祭 3D',

  // title
  sub: '— 諏訪大社　式年造営御柱大祭 —',
  tagline: '御柱にまたがり、振り落とされずに祭りを乗り切れ！',
  kami: '上社', shimo: '下社',
  acts: '全{n}幕',
  best: '自己ベスト {n} 点',
  start: '祭りをはじめる',
  howto: '遊び方',
  language: '言語',

  // how to play
  ht_intro: 'あなたは御柱にまたがる「乗り手」。曳かれ、滑り、川を渡り、建ち上がる御柱の上で、最後まで<b>振り落とされない</b>ことを目指します。',
  ht_ctl: '操作',
  ctl_lean: '体重をかけて立て直す', ctl_lean_touch: '画面の左右',
  ctl_grip: 'しがみつく', ctl_grip_key: '<kbd>スペース</kbd> 長押し', ctl_grip_touch: '画面中央を長押し',
  ctl_mute: '音のオン・オフ', ctl_mute_touch: '右上のボタン',
  ht_read: '体勢の見方',
  read_intro: 'ゲージはありません。体勢は画面で読み取ります。',
  read_tilt: '<b>傾き</b>：乗り手の体と視界（地平線）が一緒に傾く。逆へ体重をかけて戻す',
  read_danger: '<b>危ない</b>：腕をばたつかせ、画面の色が抜けて縁が赤く脈打つ。観衆が「オー…！」とどよめく',
  read_jolt: '<b>大揺れの前</b>：拍子木が鳴り、仲間が柱に抱きつき、柱が震え出す',
  read_tired: '<b>力の限界</b>：しがみつき続けると腕が震え、視界が暗く狭まる。離すと回復する',
  ht_score: '得点',
  sc_dist_k: '進んだ距離', sc_dist: '最大 500 点',
  sc_waza_k: '技', sc_waza: '揺れの直前ギリギリに掴むほど高得点。「神業」(0.4秒以内) 60点・「見事」(0.8秒以内) 30点・「耐えた」10点。揺れの強さに比例',
  sc_combo_k: '連続倍率', sc_combo: '神業・見事が続くと +0.25 倍ずつ（最大 ×3）。揺さぶられると途切れる。技と見栄にかかる',
  sc_mie_k: '見栄', sc_mie: '掴んでいない間は御幣を振って加点。傾いているほど速く貯まる「大見栄」',
  sc_clear_k: '完走・無傷', sc_clear: '落ちずに乗り切ると +100、一度も揺さぶられなければさらに +100',
  ht_tips: 'コツ',
  tip1: '合図が出てもすぐには掴まず、揺れの直前に掴む。掴むたびに少し力を使うので連打は損',
  tip2: '揺れが過ぎたらすぐ離して力を回復させる。木落しの滑走は揺れが続くので特に大事',
  tip3: '余裕があれば少し傾けたまま御幣を振ると見栄が伸びる。ただし傾けすぎると落ちる',
  ht_flow: '祭りの流れ',
  flow1: '曳き綱に引かれて進む御柱で、段差や急な曳きに耐える',
  flow2: '坂の上で待ち、押し出されたら一気に滑り落ちる（下社は急坂）',
  flow3: '上社のみ。冷たい宮川へ突っ込み、岩を越えて対岸へ（水中は力が回復しにくい）',
  flow4: '先端に乗ったまま、ワイヤーで垂直まで建ち上がる。立つほど力の消耗が激しい。建ち切ったら天辺で御幣を振れ',
  ht_shrines: '<b>上社</b>は4幕、めどでこ（柱の前後に突き出た角）にまたがって乗ります。<b>下社</b>は3幕、名物の急坂の木落しで先頭に乗ります。称号は1幕あたりの平均点で決まり、自己ベストは上社・下社ごとに記録されます。',
  back: '戻る',

  // stages
  act1: '第一幕', act2: '第二幕', act3: '第三幕', act4: '第四幕',
  s1: '山出し', s1_sub: 'やまだし',
  s2: '木落し', s2_sub: 'きおとし',
  s3: '川越し', s3_sub: 'かわごし',
  s4: '建御柱', s4_sub: 'たてみはしら',
  ride: '乗り込む',
  next_act: '次の幕へ ▶', see_results: '結果を見る ▶',
  pts: '{n} 点',

  // in play
  g_kami: '神業！', g_mi: '見事！', g_ok: '耐えた', combo_n: '{n}連続',
  hit: 'うわっ！', mie: '見栄！', mie_big: '大見栄！',
  fell: '振り落とされた！', mate_fell: '仲間が落ちた！',
  hud_score: '技 {w}　見栄 {m}', hud_combo: '{n}連続　×{x}',
  grip_btn: 'しがみつく',
  hint_pc: '←  →  体重をかけて立て直す　　スペース長押し  しがみつく',
  kiyari: '木遣り',
  lyr1: '奥山の 大木 お願いだぁ〜', lyr2: '氏子の皆様 お願いだぁ〜', lyr3: '曳き出す御柱 お願いだぁ〜', lyr4: '天下の大祭 お願いだぁ〜', lyr5: '山の神様 お願いだぁ〜',
  lyr_kiotoshi: 'ここは木落し 御柱 お願いだぁ〜',
  hud1: '{d} / {g} m　木落し坂まで', arrived1: '木落し坂に到着！',
  pop_kiotoshi: '木落し！', made_it: '乗り切った！', hud2_top: '坂の上',
  pop_haul: '曳け！', cold: '冷たっ！', crossed: '渡りきった！', hud3: '宮川を渡る',
  pop_raise: '建て起こし始め！', raised: '建御柱、成る！ 御幣を振れ！', hud4_wave: '天辺で御幣を振れ！', hud4_angle: '角度 {n}°',

  // stage result
  res_ok: '{t}　乗り切った！', res_fail: '{t}　振り落とされた…',
  res_line_ok: '最後まで御柱から落ちなかった。（+100）', res_clean: '一度も揺さぶられず無傷！（+100）',
  res_line_fail: '{p}% の地点で振り落とされた。',
  res_waza: '技：{w} 点（神業 {k}・見事 {m}・耐えた {o}／最大 {c} 連続）',
  res_mie: '見栄：{m} 点　　仲間の乗り手：{a} / {n} 人が残った',

  // final
  final_h: '御柱祭　結果', fell_tag: '（落下）', total: '合計 {n} 点',
  new_best: '自己ベスト更新！', prev_best: '（これまで {n} 点）',
  rank: '称号「{r}」',
  r1: '天下の乗り手', m1: '諏訪の神々もご照覧。御柱とひとつになった！',
  r2: '名乗り手', m2: '振り落とされず、技も見栄も見事。',
  r3: '頼れる氏子', m3: '次の寅年・申年が待ち遠しい。',
  r4: '度胸ある乗り手', m4: 'まだまだ伸びしろあり。ヨイサ！',
  r5: '見習い乗り手', m5: 'まずはしっかりしがみつくところから。',
  share: '結果をシェア', post_x: '𝕏 でポスト', again: 'もう一度', to_title: 'タイトルへ', copied: 'コピーしました',
  share_text: '御柱祭3Dで{where}の御柱に乗り、{all}{n}点！称号「{r}」を授かった',
  share_all: '最後まで振り落とされずに',
  share_tags: '#御柱祭 #御柱祭3D #techgym',

  // app (pause, rewarded retry, legal)
  pause_h: '一時停止', resume: '再開',
  retry_q: '広告を見ると、この幕を最初から乗り直せます',
  retry_btn: '広告を見て乗り直す（あと{n}回）', give_up: 'あきらめる',
  retries_tag: '（乗り直し {n} 回）',
  loading_snd: '音を準備中…',
  privacy: 'プライバシーポリシー', ad_settings: '広告の設定',
  get_play: 'Google Play で手に入れよう',
};

let dict = JA;
export let LANG = 'ja';
const KEY = 'onbashira-lang';

export function detectLang() {
  const ok = (c) => LANGS.some(([k]) => k === c);
  const norm = (s) => {
    if (!s) return null; s = s.toLowerCase();
    if (s.startsWith('zh')) return 'zh-TW'; // the only Chinese offered
    if (s === 'in') return 'id';
    const b = s.split('-')[0]; return ok(b) ? b : null;
  };
  const q = new URLSearchParams(location.search).get('lang');
  if (q && (ok(q) || norm(q))) return ok(q) ? q : norm(q);
  try { const s = localStorage.getItem(KEY); if (s && ok(s)) return s; } catch (_) { /* private mode */ }
  for (const l of navigator.languages || [navigator.language]) { const n = norm(l); if (n) return n; }
  return 'en';
}

export async function setLang(code, remember = false) {
  let d = JA;
  if (code !== 'ja') {
    try { const r = await fetch(`lang/${code}.json`); if (!r.ok) throw new Error(r.status); d = { ...JA, ...(await r.json()) }; }
    catch (e) { console.warn('language load failed', code, e); code = 'ja'; d = JA; }
  }
  dict = d; LANG = code;
  if (remember) { try { localStorage.setItem(KEY, code); } catch (_) { /* private mode */ } }
  const h = document.documentElement; h.lang = code; h.dir = RTL.has(code) ? 'rtl' : 'ltr';
  document.title = t('doc_title');
  const md = document.querySelector('meta[name=description]'); if (md) md.content = t('doc_desc');
  return code;
}

export function t(key, p) {
  let s = dict[key] ?? JA[key] ?? key;
  if (p) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m));
  return s;
}
