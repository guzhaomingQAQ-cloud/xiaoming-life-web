/* 原创 Q 版蒙面骑士小伙伴：只在本机使用，不是官方角色 */
let seq = 0;
const TEAL = '#6FF0D4';

export function riderState({ hasData, health, danger, overBudget, studyCount, hour, hasExercise }) {
  if (overBudget) return { mood: 'worried', text: '钱包在报警，今天省着点。' };
  if (!hasData) return { mood: 'calm', text: '今天想怎么过？先记一笔吧。' };
  if (danger) return { mood: 'tired', text: '喂，先照顾好自己。' };
  if (health >= 85) return { mood: 'happy', text: '状态很能打，保持住！' };
  if (studyCount === 0 && hour >= 20) return { mood: 'tired', text: '今天还没学习哦。' };
  if (!hasExercise) return { mood: 'calm', text: '再动一动就更好啦。' };
  return { mood: 'calm', text: '还不错，今天稳住了。' };
}

export function riderSVG(mood = 'calm') {
  const id = `rider${++seq}`;
  const eye = `url(#${id}-eye)`;
  const silver = `url(#${id}-silver)`;
  const red = `url(#${id}-red)`;

  let eyes;
  if (mood === 'sleep') {
    eyes = `<path d="M50 80q14-11 28 0" stroke="${TEAL}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M82 80q14-11 28 0" stroke="${TEAL}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  } else {
    eyes = `<ellipse cx="64" cy="78" rx="13" ry="17" fill="${eye}" transform="rotate(-10 64 78)"/>
      <ellipse cx="96" cy="78" rx="13" ry="17" fill="${eye}" transform="rotate(10 96 78)"/>
      <ellipse cx="59" cy="71" rx="3.4" ry="5" fill="#FFFFFF" opacity=".85"/>
      <ellipse cx="91" cy="71" rx="3.4" ry="5" fill="#FFFFFF" opacity=".85"/>`;
    if (mood === 'tired') {
      eyes += `<path d="M49 70q15 8 30 0" stroke="#7E1B23" stroke-width="7" fill="none" stroke-linecap="round" transform="rotate(-10 64 78)"/>
        <path d="M81 70q15 8 30 0" stroke="#7E1B23" stroke-width="7" fill="none" stroke-linecap="round" transform="rotate(10 96 78)"/>`;
    }
  }

  let accessory = '';
  if (mood === 'happy') {
    accessory = `<path d="M128 55l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" fill="#FFE28A"/>
      <path d="M26 88l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#FFE28A" opacity=".8"/>`;
  } else if (mood === 'tired') {
    accessory = `<path d="M122 78c-5 7-5 12 0 12s5-5 0-12" fill="#9BE8FF" opacity=".9"/>`;
  } else if (mood === 'worried') {
    accessory = `<circle cx="128" cy="54" r="10" fill="#FFD27A"/>
      <path d="M128 47v8M128 60v1.5" stroke="#7A4A00" stroke-width="2.6" stroke-linecap="round"/>`;
  } else if (mood === 'sleep') {
    accessory = `<path d="M116 44h11l-11 12h11" stroke="#CFE0FF" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
      <path d="M134 28h7l-7 8h7" stroke="#CFE0FF" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>`;
  }

  return `<svg class="rider-svg" viewBox="0 0 160 180" role="img" aria-label="Q版蒙面骑士小伙伴">
    <defs>
      <linearGradient id="${id}-red" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#EE6A61"/><stop offset="1" stop-color="#9C1F2A"/>
      </linearGradient>
      <linearGradient id="${id}-silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#F8FBFE"/><stop offset="1" stop-color="#93A3B6"/>
      </linearGradient>
      <linearGradient id="${id}-eye" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#A8FFE9"/><stop offset="1" stop-color="#10A487"/>
      </linearGradient>
      <linearGradient id="${id}-scarf" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FF7E58"/><stop offset="1" stop-color="#B51F2A"/>
      </linearGradient>
    </defs>
    <ellipse cx="80" cy="169" rx="43" ry="8" fill="rgba(0,0,0,.22)"/>
    <g class="rider-body">
      <path class="scarf-tail" d="M60 120c-14 4-22 14-20 28 9-9 18-12 28-10z" fill="#8F1A24"/>
      <path d="M64 124h32l6 38H58z" fill="#161B26"/>
      <path d="M70 128h20v31H70z" fill="${red}"/>
      <path d="M71 128h18v9H71z" fill="${silver}" opacity=".72"/>
      <rect x="61" y="150" width="38" height="9" rx="4.5" fill="#2A3040"/>
      <circle cx="80" cy="154.5" r="6.5" fill="#F4C95D"/>
      <circle cx="80" cy="154.5" r="3" fill="${TEAL}"/>
      <rect x="46" y="126" width="12" height="30" rx="6" fill="#1A1F2B" transform="rotate(10 52 141)"/>
      <rect x="102" y="126" width="12" height="30" rx="6" fill="#1A1F2B" transform="rotate(-10 108 141)"/>
      <path d="M45 124c-6 3-9 8-9 14h14v-14z" fill="${red}"/>
      <path d="M115 124c6 3 9 8 9 14h-14v-14z" fill="${red}"/>
      <circle cx="53" cy="157" r="6.5" fill="${silver}"/>
      <circle cx="107" cy="157" r="6.5" fill="${silver}"/>
      <rect x="64" y="160" width="12" height="12" rx="5" fill="#161B26"/>
      <rect x="84" y="160" width="12" height="12" rx="5" fill="#161B26"/>
      <rect x="61" y="168" width="18" height="8" rx="4" fill="${silver}"/>
      <rect x="81" y="168" width="18" height="8" rx="4" fill="${silver}"/>
      <path d="M36 70c0-30 19-48 44-48s44 18 44 48c0 22-9 35-20 41l-24 11-24-11c-11-6-20-19-20-41Z" fill="${red}"/>
      <path d="M39 62c-8 4-11 14-7 24 2 5 7 8 12 8l5-14z" fill="#7E1B23"/>
      <path d="M121 62c8 4 11 14 7 24-2 5-7 8-12 8l-5-14z" fill="#7E1B23"/>
      <path d="M80 25v17" stroke="${silver}" stroke-width="6" stroke-linecap="round"/>
      <path d="M70 38l10-7 10 7" stroke="${silver}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="80" cy="34" r="4" fill="${TEAL}"/>
      <path d="M58 28c7-4 14-6 22-6s15 2 22 6" stroke="${silver}" stroke-width="7" stroke-linecap="round" fill="none"/>
      <path d="M52 34 38 13" stroke="${silver}" stroke-width="4" stroke-linecap="round"/>
      <path d="M108 34 122 13" stroke="${silver}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="36" cy="11" r="4" fill="${TEAL}"/>
      <circle cx="124" cy="11" r="4" fill="${TEAL}"/>
      <ellipse cx="63" cy="76" rx="17" ry="21" fill="#1B0D12" opacity=".55" transform="rotate(-10 63 76)"/>
      <ellipse cx="97" cy="76" rx="17" ry="21" fill="#1B0D12" opacity=".55" transform="rotate(10 97 76)"/>
      ${eyes}
      <path d="M63 89h34l-4 15c-8 6-18 6-26 0z" fill="${silver}"/>
      <path d="M71 93v9M80 93v10M89 93v9" stroke="#6B7786" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M63 89h34" stroke="#FFFFFF" stroke-width="1.5" opacity=".45"/>
      <rect x="71" y="106" width="18" height="12" rx="5" fill="#11151F"/>
      <path d="M54 112c8 7 18 10 26 10s18-3 26-10c-2 13-12 19-26 19s-24-6-26-19Z" fill="url(#${id}-scarf)"/>
      <path d="M74 112c4 4 8 6 12 6s8-2 12-6" stroke="#FF8A6A" stroke-width="2" fill="none" opacity=".6"/>
      ${accessory}
    </g>
  </svg>`;
}
